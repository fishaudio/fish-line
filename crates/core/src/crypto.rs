use crate::error::{AppError, AppResult};
use aes_gcm::{
    Aes256Gcm, Nonce,
    aead::{Aead, KeyInit},
};
use base64::{Engine, engine::general_purpose::STANDARD as BASE64};
use hmac::{Hmac, Mac};
use rand::RngCore;
use sha2::{Digest, Sha256};

type HmacSha256 = Hmac<Sha256>;

/// AES-256-GCM cipher for encrypting `user_profiles` payloads at rest.
#[derive(Clone)]
pub struct ProfileCipher {
    cipher: Aes256Gcm,
}

impl ProfileCipher {
    pub fn from_raw_key(key: [u8; 32]) -> Self {
        Self {
            cipher: Aes256Gcm::new(&key.into()),
        }
    }

    /// Accepts either a 32-byte base64 key, a 64-char hex key, or derives a 32-byte SHA-256 key
    /// from an arbitrary passphrase (handy for zero-friction self-host setups).
    pub fn from_env_str(input: &str) -> Self {
        if let Ok(decoded) = BASE64.decode(input.trim())
            && decoded.len() == 32
        {
            let mut key = [0u8; 32];
            key.copy_from_slice(&decoded);
            return Self::from_raw_key(key);
        }
        if let Ok(decoded) = hex::decode(input.trim())
            && decoded.len() == 32
        {
            let mut key = [0u8; 32];
            key.copy_from_slice(&decoded);
            return Self::from_raw_key(key);
        }
        let digest = Sha256::digest(input.as_bytes());
        let mut key = [0u8; 32];
        key.copy_from_slice(&digest);
        Self::from_raw_key(key)
    }

    pub fn encrypt(&self, plaintext: &[u8]) -> AppResult<(Vec<u8>, Vec<u8>)> {
        let mut nonce_bytes = [0u8; 12];
        rand::rng().fill_bytes(&mut nonce_bytes);
        let nonce = Nonce::from_slice(&nonce_bytes);
        let ciphertext = self
            .cipher
            .encrypt(nonce, plaintext)
            .map_err(|e| AppError::Internal(anyhow::anyhow!("profile encryption failed: {e}")))?;
        Ok((ciphertext, nonce_bytes.to_vec()))
    }

    pub fn decrypt(&self, ciphertext: &[u8], nonce_bytes: &[u8]) -> AppResult<Vec<u8>> {
        if nonce_bytes.len() != 12 {
            return Err(AppError::Internal(anyhow::anyhow!(
                "invalid profile nonce length"
            )));
        }
        let nonce = Nonce::from_slice(nonce_bytes);
        self.cipher
            .decrypt(nonce, ciphertext)
            .map_err(|e| AppError::Internal(anyhow::anyhow!("profile decryption failed: {e}")))
    }
}

pub fn hash_token(token: &str) -> String {
    hex::encode(Sha256::digest(token.as_bytes()))
}

pub const WEBHOOK_TIMESTAMP_TOLERANCE_SECS: i64 = 300;

/// Verifies Fish Agent Platform's `X-Fish-Webhook-Signature` header (`t=<ts>,v1=<hex>[,v1=<hex>]`).
/// Signature is HMAC-SHA256 over `{t}.{raw_body}` with a ±5 minute replay window.
pub fn verify_fish_webhook_signature(secret: &str, header: &str, raw_body: &[u8]) -> bool {
    verify_fish_webhook_signature_at(secret, header, raw_body, chrono::Utc::now().timestamp())
}

pub fn verify_fish_webhook_signature_at(
    secret: &str,
    header: &str,
    raw_body: &[u8],
    now_unix_secs: i64,
) -> bool {
    if secret.trim().is_empty() {
        return false;
    }

    let mut timestamp: Option<&str> = None;
    let mut signatures: Vec<&str> = Vec::new();

    for part in header.split(',') {
        let part = part.trim();
        if let Some(t) = part.strip_prefix("t=") {
            timestamp = Some(t.trim());
        } else if let Some(sig) = part.strip_prefix("v1=") {
            signatures.push(sig.trim());
        }
    }

    let Some(t) = timestamp else {
        return false;
    };
    let Ok(ts_secs) = t.parse::<i64>() else {
        return false;
    };
    if (now_unix_secs - ts_secs).abs() > WEBHOOK_TIMESTAMP_TOLERANCE_SECS {
        return false;
    }
    if signatures.is_empty() {
        return false;
    }

    let Ok(mut mac) = <HmacSha256 as Mac>::new_from_slice(secret.as_bytes()) else {
        return false;
    };
    mac.update(t.as_bytes());
    mac.update(b".");
    mac.update(raw_body);
    let expected = mac.finalize().into_bytes();

    signatures.into_iter().any(|hex_sig| {
        hex::decode(hex_sig)
            .map(|bytes| constant_time_eq(&bytes, &expected))
            .unwrap_or(false)
    })
}

pub fn verify_webhook_token(secret: &str, provided: &str) -> bool {
    if secret.trim().is_empty() || provided.trim().is_empty() {
        return false;
    }
    constant_time_eq(secret.as_bytes(), provided.trim().as_bytes())
}

pub fn generate_random_token(prefix: &str) -> String {
    let mut bytes = [0u8; 24];
    rand::rng().fill_bytes(&mut bytes);
    format!("{prefix}{}", hex::encode(bytes))
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn profile_cipher_roundtrip_and_tamper_detection() {
        let cipher = ProfileCipher::from_env_str("test-passphrase-key");
        let plaintext = br#"{"full_name":"Alex Chen","ssn_last4":"4829"}"#;
        let (mut ct, nonce) = cipher.encrypt(plaintext).unwrap();
        let pt = cipher.decrypt(&ct, &nonce).unwrap();
        assert_eq!(pt, plaintext);

        // Flip a byte and verify decryption fails.
        ct[0] ^= 0xFF;
        assert!(cipher.decrypt(&ct, &nonce).is_err());
    }

    #[test]
    fn fish_webhook_signature_verification() {
        let secret = "whsec_test_123";
        let ts = "1733290000";
        let body = br#"{"session_id":"sess_1","question":"Sunday free?"}"#;

        let mut mac = <HmacSha256 as Mac>::new_from_slice(secret.as_bytes()).unwrap();
        mac.update(ts.as_bytes());
        mac.update(b".");
        mac.update(body);
        let sig = hex::encode(mac.finalize().into_bytes());

        let header = format!("t={ts},v1={sig}");
        assert!(verify_fish_webhook_signature_at(
            secret, &header, body, 1733290010
        ));
        // Reject stale timestamps outside ±5 min tolerance window.
        assert!(!verify_fish_webhook_signature_at(
            secret, &header, body, 1733290600
        ));
        // Reject empty secret even if signed with empty string.
        assert!(!verify_fish_webhook_signature_at(
            "", &header, body, 1733290010
        ));
        assert!(!verify_fish_webhook_signature_at(
            "wrong", &header, body, 1733290010
        ));
        assert!(!verify_fish_webhook_signature_at(
            secret,
            &header,
            b"tampered",
            1733290010
        ));
    }
}

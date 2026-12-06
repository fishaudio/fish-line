use crate::{
    error::{AppError, AppResult},
    provisioner::sync_owner_transfer_destination,
    router::AppServices,
    routes::auth::require_user,
};
use axum::{Json, extract::State, http::HeaderMap};
use fish_line_protocol::{UserProfile, UserProfilePatch, is_valid_e164};
use sqlx::{Postgres, Transaction};
use std::sync::Arc;

pub async fn load_user_profile(svc: &AppServices, user_id: &str) -> AppResult<UserProfile> {
    let voice_clone_enabled: bool =
        sqlx::query_scalar("SELECT voice_clone_enabled FROM users WHERE id = $1")
            .bind(user_id)
            .fetch_one(svc.db.pool())
            .await?;

    let row: Option<(Vec<u8>, Vec<u8>)> =
        sqlx::query_as("SELECT encrypted_payload, nonce FROM user_profiles WHERE user_id = $1")
            .bind(user_id)
            .fetch_optional(svc.db.pool())
            .await?;

    let mut profile = match row {
        Some((ciphertext, nonce)) => {
            let plaintext = svc.cipher.decrypt(&ciphertext, &nonce)?;
            serde_json::from_slice(&plaintext)
                .map_err(|e| AppError::Internal(anyhow::anyhow!("corrupted profile JSON: {e}")))?
        }
        None => UserProfile::default(),
    };

    // `users.voice_clone_enabled` is the single source of truth for default voice preference.
    profile.use_cloned_voice_by_default = voice_clone_enabled;
    Ok(profile)
}

async fn load_profile_in_tx(
    tx: &mut Transaction<'_, Postgres>,
    svc: &AppServices,
    user_id: &str,
    voice_clone_enabled: bool,
) -> AppResult<UserProfile> {
    let row: Option<(Vec<u8>, Vec<u8>)> =
        sqlx::query_as("SELECT encrypted_payload, nonce FROM user_profiles WHERE user_id = $1")
            .bind(user_id)
            .fetch_optional(&mut **tx)
            .await?;

    let mut profile = match row {
        Some((ciphertext, nonce)) => {
            let plaintext = svc.cipher.decrypt(&ciphertext, &nonce)?;
            serde_json::from_slice(&plaintext)
                .map_err(|e| AppError::Internal(anyhow::anyhow!("corrupted profile JSON: {e}")))?
        }
        None => UserProfile::default(),
    };
    profile.use_cloned_voice_by_default = voice_clone_enabled;
    Ok(profile)
}

/// Atomically locks the user row, merges `patch` into the encrypted profile, updates `users`
/// metadata, and syncs Fish warm-transfer destinations when `personal_phone_e164` is populated.
pub async fn apply_profile_patch(
    svc: &AppServices,
    user_id: &str,
    patch: UserProfilePatch,
) -> AppResult<UserProfile> {
    if let Some(Some(ref phone)) = patch.callback_phone {
        let trimmed = phone.trim();
        if !trimmed.is_empty() && !is_valid_e164(trimmed) {
            return Err(AppError::BadRequest(
                "callback_phone must be valid E.164 format (e.g. +14155550199)".into(),
            ));
        }
    }

    let mut tx = svc.db.pool().begin().await?;

    // Row lock on `users` serializes concurrent PATCHes even before `user_profiles` exists.
    let (voice_clone_enabled, existing_phone): (bool, Option<String>) = sqlx::query_as(
        "SELECT voice_clone_enabled, personal_phone_e164 FROM users WHERE id = $1 FOR UPDATE",
    )
    .bind(user_id)
    .fetch_one(&mut *tx)
    .await?;

    let explicit_voice_toggle = patch.use_cloned_voice_by_default;
    let mut profile = load_profile_in_tx(&mut tx, svc, user_id, voice_clone_enabled).await?;
    profile.apply_patch(patch);

    let effective_voice_clone = explicit_voice_toggle.unwrap_or(voice_clone_enabled);
    profile.use_cloned_voice_by_default = effective_voice_clone;

    let plaintext = serde_json::to_vec(&profile)
        .map_err(|e| AppError::Internal(anyhow::anyhow!("serialize profile: {e}")))?;
    let (ciphertext, nonce) = svc.cipher.encrypt(&plaintext)?;

    sqlx::query(
        "INSERT INTO user_profiles (user_id, encrypted_payload, nonce, updated_at) \
         VALUES ($1, $2, $3, NOW()) \
         ON CONFLICT (user_id) DO UPDATE \
         SET encrypted_payload = EXCLUDED.encrypted_payload, \
             nonce = EXCLUDED.nonce, \
             updated_at = NOW()",
    )
    .bind(user_id)
    .bind(&ciphertext)
    .bind(&nonce)
    .execute(&mut *tx)
    .await?;

    let display_candidate = profile
        .preferred_name
        .as_deref()
        .or(profile.full_name.as_deref())
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let new_personal_phone = if existing_phone.is_none() {
        profile
            .callback_phone
            .as_deref()
            .map(str::trim)
            .filter(|s| is_valid_e164(s))
            .map(String::from)
    } else {
        None
    };

    sqlx::query(
        "UPDATE users SET \
         voice_clone_enabled = $1, \
         display_name = COALESCE(display_name, $2), \
         personal_phone_e164 = COALESCE(personal_phone_e164, $3), \
         updated_at = NOW() \
         WHERE id = $4",
    )
    .bind(effective_voice_clone)
    .bind(display_candidate)
    .bind(new_personal_phone.as_deref())
    .bind(user_id)
    .execute(&mut *tx)
    .await?;

    if let Some(ref phone) = new_personal_phone {
        // Sync Fish warm-transfer destination before committing so Fish and DB do not drift.
        sync_owner_transfer_destination(svc, user_id, Some(phone.as_str())).await?;
    }

    tx.commit().await?;
    Ok(profile)
}

pub async fn get_profile(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
) -> AppResult<Json<UserProfile>> {
    let authed = require_user(&svc, &headers).await?;
    let profile = load_user_profile(&svc, &authed.user_id).await?;
    Ok(Json(profile))
}

pub async fn patch_profile(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Json(patch): Json<UserProfilePatch>,
) -> AppResult<Json<UserProfile>> {
    let authed = require_user(&svc, &headers).await?;
    let profile = apply_profile_patch(&svc, &authed.user_id, patch).await?;
    Ok(Json(profile))
}

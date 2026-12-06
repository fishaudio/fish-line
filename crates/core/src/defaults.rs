use crate::{
    crypto::hash_token,
    db::Db,
    error::{AppError, AppResult},
    traits::{
        AuthProvider, AuthenticatedUser, ConsultBus, ConsultDelivery, FishCredentialProvider,
        FishCredentials, QuotaGuard, SampleStorage,
    },
};
use async_trait::async_trait;
use axum::http::HeaderMap;
use dashmap::DashMap;
use fish_line_protocol::{
    AuthMode, ConsultAction, PendingConsultPayload, WsClientMode, WsServerMsg,
};
use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    time::Duration,
};
use tokio::sync::{mpsc, oneshot};

/// Self-host AuthProvider: validates `Authorization: Bearer <token>` against `cli_tokens`,
/// `web_sessions`, or the configured single-owner `admin_token`.
pub struct LocalAuthProvider {
    db: Db,
    admin_token_hash: Option<String>,
    default_user_id: String,
    default_email: String,
}

impl LocalAuthProvider {
    pub fn new(
        db: Db,
        admin_token: Option<String>,
        default_user_id: String,
        default_email: String,
    ) -> Self {
        let admin_token_hash = admin_token
            .map(|t| t.trim().to_string())
            .filter(|t| !t.is_empty())
            .map(|t| hash_token(&t));
        Self {
            db,
            admin_token_hash,
            default_user_id,
            default_email,
        }
    }
}

#[async_trait]
impl AuthProvider for LocalAuthProvider {
    fn auth_mode(&self) -> AuthMode {
        AuthMode::LocalToken
    }

    async fn authenticate(&self, headers: &HeaderMap) -> AppResult<AuthenticatedUser> {
        let bearer = headers
            .get(axum::http::header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .map(str::trim)
            .filter(|s| !s.is_empty());

        let cookie_token = headers
            .get(axum::http::header::COOKIE)
            .and_then(|v| v.to_str().ok())
            .and_then(|cookies| {
                cookies.split(';').find_map(|kv| {
                    let (k, v) = kv.trim().split_once('=')?;
                    if k == "fish_line_session" {
                        Some(v.trim())
                    } else {
                        None
                    }
                })
            });

        let Some(raw_token) = bearer.or(cookie_token) else {
            return Err(AppError::Unauthorized("missing credentials".into()));
        };

        let token_hash = hash_token(raw_token);

        if let Some(expected) = &self.admin_token_hash
            && expected == &token_hash
        {
            return Ok(AuthenticatedUser {
                user_id: self.default_user_id.clone(),
                email: self.default_email.clone(),
            });
        }

        if let Some((user_id, email)) = sqlx::query_as::<_, (String, String)>(
            "SELECT u.id, u.email FROM cli_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = $1",
        )
        .bind(&token_hash)
        .fetch_optional(self.db.pool())
        .await?
        {
            return Ok(AuthenticatedUser { user_id, email });
        }

        if let Some((user_id, email)) = sqlx::query_as::<_, (String, String)>(
            "SELECT u.id, u.email FROM web_sessions s JOIN users u ON u.id = s.user_id \
             WHERE s.token_hash = $1 AND s.expires_at > NOW()",
        )
        .bind(&token_hash)
        .fetch_optional(self.db.pool())
        .await?
        {
            return Ok(AuthenticatedUser { user_id, email });
        }

        Err(AppError::Unauthorized("invalid or expired token".into()))
    }
}

/// Self-host FishCredentialProvider: uses a single `FISH_API_KEY` from the environment.
pub struct StaticApiKeyProvider {
    api_key: String,
    api_base_url: String,
}

impl StaticApiKeyProvider {
    pub fn new(api_key: String, api_base_url: String) -> Self {
        Self {
            api_key,
            api_base_url,
        }
    }
}

#[async_trait]
impl FishCredentialProvider for StaticApiKeyProvider {
    async fn credentials_for(&self, _user_id: &str) -> AppResult<FishCredentials> {
        if self.api_key.trim().is_empty() {
            return Err(AppError::Upstream(
                "FISH_API_KEY is not configured on this server".into(),
            ));
        }
        Ok(FishCredentials {
            api_key: self.api_key.clone(),
            api_base_url: self.api_base_url.clone(),
            team_id: None,
            workspace_id: None,
        })
    }
}

struct ConnectedClient {
    client_id: String,
    mode: WsClientMode,
    subscribed_calls: HashSet<String>,
    tx: mpsc::UnboundedSender<WsServerMsg>,
}

struct PendingConsultSlot {
    user_id: String,
    tx: oneshot::Sender<(ConsultAction, String)>,
}

const WEB_PRESENCE_TTL: Duration = Duration::from_secs(20);

struct PendingSlotGuard<'a> {
    map: &'a DashMap<String, PendingConsultSlot>,
    request_id: String,
}

impl Drop for PendingSlotGuard<'_> {
    fn drop(&mut self) {
        self.map.remove(&self.request_id);
    }
}

/// Self-host single-node ConsultBus backed by Tokio `oneshot` + `DashMap` (zero Redis needed).
pub struct InMemoryConsultBus {
    clients: DashMap<String, Vec<ConnectedClient>>,
    pending: DashMap<String, PendingConsultSlot>,
    web_presence: DashMap<String, tokio::time::Instant>,
    subscriber_notify: tokio::sync::Notify,
    offline_grace: Duration,
    web_presence_ttl: Duration,
}

impl Default for InMemoryConsultBus {
    fn default() -> Self {
        Self::new()
    }
}

impl InMemoryConsultBus {
    pub fn new() -> Self {
        Self::with_timeouts(Duration::from_secs(8), WEB_PRESENCE_TTL)
    }

    pub fn with_offline_grace(offline_grace: Duration) -> Self {
        Self::with_timeouts(offline_grace, WEB_PRESENCE_TTL)
    }

    pub fn with_timeouts(offline_grace: Duration, web_presence_ttl: Duration) -> Self {
        Self {
            clients: DashMap::new(),
            pending: DashMap::new(),
            web_presence: DashMap::new(),
            subscriber_notify: tokio::sync::Notify::new(),
            offline_grace,
            web_presence_ttl,
        }
    }

    fn web_presence_deadline(&self, user_id: &str) -> Option<tokio::time::Instant> {
        let now = tokio::time::Instant::now();
        self.web_presence.get(user_id).and_then(|ts| {
            let expires = *ts + self.web_presence_ttl;
            (expires > now).then_some(expires)
        })
    }

    /// Priority 1: newest interactive subscriber explicitly waiting on this `call_id`.
    /// Priority 2: newest online daemon client for this user (avoids half-open old sockets).
    fn find_target(
        &self,
        user_id: &str,
        call_id: &str,
    ) -> Option<(String, mpsc::UnboundedSender<WsServerMsg>)> {
        let mut clients = self.clients.get_mut(user_id)?;
        clients.retain(|c| !c.tx.is_closed());
        clients
            .iter()
            .rfind(|c| c.mode == WsClientMode::Interactive && c.subscribed_calls.contains(call_id))
            .map(|c| ("interactive_cli".to_string(), c.tx.clone()))
            .or_else(|| {
                clients
                    .iter()
                    .rfind(|c| c.mode == WsClientMode::Daemon)
                    .map(|c| ("daemon_cli".to_string(), c.tx.clone()))
            })
    }
}

#[async_trait]
impl ConsultBus for InMemoryConsultBus {
    async fn register_client(
        &self,
        user_id: &str,
        client_id: &str,
        mode: WsClientMode,
        tx: mpsc::UnboundedSender<WsServerMsg>,
    ) {
        {
            let mut entry = self.clients.entry(user_id.to_string()).or_default();
            entry.retain(|c| c.client_id != client_id);
            entry.push(ConnectedClient {
                client_id: client_id.to_string(),
                mode,
                subscribed_calls: HashSet::new(),
                tx,
            });
        }
        self.subscriber_notify.notify_waiters();
    }

    async fn unregister_client(&self, user_id: &str, client_id: &str) {
        if let Some(mut entry) = self.clients.get_mut(user_id) {
            entry.retain(|c| c.client_id != client_id);
        }
    }

    async fn subscribe_call(&self, user_id: &str, client_id: &str, call_id: &str) {
        {
            if let Some(mut entry) = self.clients.get_mut(user_id)
                && let Some(client) = entry.iter_mut().find(|c| c.client_id == client_id)
            {
                client.subscribed_calls.insert(call_id.to_string());
            }
        }
        self.subscriber_notify.notify_waiters();
    }

    async fn touch_web_presence(&self, user_id: &str) {
        self.web_presence
            .insert(user_id.to_string(), tokio::time::Instant::now());
        self.subscriber_notify.notify_waiters();
    }

    async fn request_consult(
        &self,
        user_id: &str,
        payload: PendingConsultPayload,
        timeout: Duration,
    ) -> AppResult<Option<ConsultDelivery>> {
        let request_id = payload.request_id.clone();
        let call_id = payload.call_id.clone();
        let started_at = tokio::time::Instant::now();
        let full_deadline = started_at + timeout;

        // Open the reply slot immediately so HTTP replies (`POST /api/v1/consults/{id}/reply`)
        // succeed while waiting for a CLI subscriber or when an active web session answers directly.
        let (reply_tx, mut reply_rx) = oneshot::channel();
        self.pending.insert(
            request_id.clone(),
            PendingConsultSlot {
                user_id: user_id.to_string(),
                tx: reply_tx,
            },
        );
        let _guard = PendingSlotGuard {
            map: &self.pending,
            request_id: request_id.clone(),
        };

        let mut target = self.find_target(user_id, &call_id);
        if target.is_none() {
            let grace_deadline = (started_at + self.offline_grace).min(full_deadline);
            loop {
                if let Ok((action, text)) = reply_rx.try_recv() {
                    return Ok(Some(ConsultDelivery {
                        routed_to: "web_ui".to_string(),
                        action,
                        text,
                    }));
                }

                let wait_deadline = match self.web_presence_deadline(user_id) {
                    Some(web_exp) => web_exp.max(grace_deadline).min(full_deadline),
                    None => grace_deadline,
                };
                if tokio::time::Instant::now() >= wait_deadline {
                    break;
                }

                let notified = self.subscriber_notify.notified();
                tokio::pin!(notified);
                notified.as_mut().enable();

                if let Some(t) = self.find_target(user_id, &call_id) {
                    target = Some(t);
                    break;
                }

                tokio::select! {
                    res = &mut reply_rx => {
                        return Ok(res.ok().map(|(action, text)| ConsultDelivery {
                            routed_to: "web_ui".to_string(),
                            action,
                            text,
                        }));
                    }
                    _ = tokio::time::sleep_until(wait_deadline) => {
                        if let Some(t) = self.find_target(user_id, &call_id) {
                            target = Some(t);
                            break;
                        }
                    }
                    _ = notified => {
                        if let Some(t) = self.find_target(user_id, &call_id) {
                            target = Some(t);
                            break;
                        }
                    }
                }
            }
        }

        let Some((routed_to, ws_tx)) = target else {
            return Ok(None);
        };

        if ws_tx.send(WsServerMsg::ConsultRequest(payload)).is_err() {
            return Ok(None);
        }

        match tokio::time::timeout_at(full_deadline, reply_rx).await {
            Ok(Ok((action, text))) => Ok(Some(ConsultDelivery {
                routed_to,
                action,
                text,
            })),
            _ => Ok(None),
        }
    }

    async fn submit_reply(
        &self,
        user_id: &str,
        request_id: &str,
        action: ConsultAction,
        text: String,
    ) -> AppResult<bool> {
        let belongs = self
            .pending
            .get(request_id)
            .map(|slot| slot.user_id == user_id)
            .unwrap_or(false);
        if !belongs {
            return Ok(false);
        }
        if let Some((_, slot)) = self.pending.remove(request_id) {
            let _ = slot.tx.send((action, text));
            return Ok(true);
        }
        Ok(false)
    }

    async fn publish_call_event(&self, user_id: &str, call_id: &str, msg: WsServerMsg) {
        if let Some(mut clients) = self.clients.get_mut(user_id) {
            clients.retain(|c| !c.tx.is_closed());
            for client in clients.iter() {
                if client.mode == WsClientMode::Daemon || client.subscribed_calls.contains(call_id)
                {
                    let _ = client.tx.send(msg.clone());
                }
            }
        }
    }
}

/// Self-host SampleStorage writing 30s preview files to local disk.
pub struct LocalFsStorage {
    dir: PathBuf,
}

impl LocalFsStorage {
    pub fn new(dir: impl AsRef<Path>) -> Self {
        Self {
            dir: dir.as_ref().to_path_buf(),
        }
    }

    fn safe_path(&self, key: &str) -> AppResult<PathBuf> {
        if key.is_empty()
            || key.contains("..")
            || key.contains('/')
            || key.contains('\\')
            || !key
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.')
        {
            return Err(AppError::BadRequest("invalid sample key".into()));
        }
        Ok(self.dir.join(key))
    }
}

#[async_trait]
impl SampleStorage for LocalFsStorage {
    async fn put_sample(
        &self,
        key: &str,
        bytes: Vec<u8>,
        _content_type: &str,
    ) -> AppResult<String> {
        let path = self.safe_path(key)?;
        tokio::fs::create_dir_all(&self.dir)
            .await
            .map_err(|e| anyhow::anyhow!("failed to create sample dir: {e}"))?;
        tokio::fs::write(&path, bytes)
            .await
            .map_err(|e| anyhow::anyhow!("failed to write sample file: {e}"))?;
        Ok(key.to_string())
    }

    async fn get_sample(&self, key: &str) -> AppResult<Option<(Vec<u8>, String)>> {
        let path = self.safe_path(key)?;
        match tokio::fs::read(&path).await {
            Ok(bytes) => {
                let content_type = if key.ends_with(".wav") {
                    "audio/wav"
                } else {
                    "audio/mpeg"
                };
                Ok(Some((bytes, content_type.to_string())))
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(AppError::Internal(anyhow::anyhow!(
                "failed to read sample file: {e}"
            ))),
        }
    }

    fn public_url(&self, public_base_url: &str, key: &str) -> String {
        let trimmed = public_base_url.trim().trim_end_matches('/');
        let has_api_path = url::Url::parse(trimmed)
            .ok()
            .is_some_and(|u| u.path().trim_end_matches('/').ends_with("/api"));
        if has_api_path {
            format!("{trimmed}/v1/samples/{key}")
        } else {
            format!("{trimmed}/api/v1/samples/{key}")
        }
    }
}

/// Self-host QuotaGuard: no multi-tenant billing or rate-limit enforcement.
#[derive(Default)]
pub struct NoopQuotaGuard;

#[async_trait]
impl QuotaGuard for NoopQuotaGuard {
    async fn check_outbound_call(&self, _user_id: &str, _to_e164: &str) -> AppResult<()> {
        Ok(())
    }

    async fn check_number_purchase(&self, _user_id: &str) -> AppResult<()> {
        Ok(())
    }

    async fn check_voice_clone(&self, _user_id: &str) -> AppResult<()> {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;

    #[tokio::test]
    async fn in_memory_consult_bus_routes_interactive_first_and_resolves_reply() {
        let bus = std::sync::Arc::new(InMemoryConsultBus::new());
        let (tx_daemon, mut rx_daemon) = mpsc::unbounded_channel();
        let (tx_inter, mut rx_inter) = mpsc::unbounded_channel();

        bus.register_client("u1", "c_daemon", WsClientMode::Daemon, tx_daemon)
            .await;
        bus.register_client("u1", "c_inter", WsClientMode::Interactive, tx_inter)
            .await;
        bus.subscribe_call("u1", "c_inter", "call_1").await;

        let bus_clone = bus.clone();
        let handle = tokio::spawn(async move {
            bus_clone
                .request_consult(
                    "u1",
                    PendingConsultPayload {
                        request_id: "req_1".into(),
                        call_id: "call_1".into(),
                        counterparty: Some("+18005550100".into()),
                        question: "Sunday free?".into(),
                        context: None,
                        transcript_tail: vec![],
                        expires_at: Utc::now(),
                    },
                    Duration::from_secs(5),
                )
                .await
        });

        let msg = rx_inter.recv().await.unwrap();
        assert!(matches!(msg, WsServerMsg::ConsultRequest(_)));
        assert!(rx_daemon.try_recv().is_err());

        let delivered = bus
            .submit_reply(
                "u1",
                "req_1",
                ConsultAction::Reply,
                "Yes, take Sunday.".into(),
            )
            .await
            .unwrap();
        assert!(delivered);

        let result = handle.await.unwrap().unwrap().unwrap();
        assert_eq!(result.routed_to, "interactive_cli");
        assert_eq!(result.action, ConsultAction::Reply);
        assert_eq!(result.text, "Yes, take Sunday.");
    }

    #[tokio::test]
    async fn in_memory_consult_bus_returns_none_when_offline() {
        let bus = InMemoryConsultBus::with_offline_grace(Duration::from_millis(30));
        let res = bus
            .request_consult(
                "offline_user",
                PendingConsultPayload {
                    request_id: "req_2".into(),
                    call_id: "call_2".into(),
                    counterparty: None,
                    question: "Hello?".into(),
                    context: None,
                    transcript_tail: vec![],
                    expires_at: Utc::now(),
                },
                Duration::from_secs(30),
            )
            .await
            .unwrap();
        assert!(res.is_none());
    }

    #[tokio::test]
    async fn in_memory_consult_bus_bridges_gap_between_wait_calls() {
        let bus = std::sync::Arc::new(InMemoryConsultBus::new());
        let bus_clone = bus.clone();
        let handle = tokio::spawn(async move {
            bus_clone
                .request_consult(
                    "u_gap",
                    PendingConsultPayload {
                        request_id: "req_gap".into(),
                        call_id: "call_gap".into(),
                        counterparty: None,
                        question: "Approve $20 fee?".into(),
                        context: None,
                        transcript_tail: vec![],
                        expires_at: Utc::now(),
                    },
                    Duration::from_secs(5),
                )
                .await
        });

        // Simulate `fish-line wait` reconnecting 40ms after the consult arrived.
        tokio::time::sleep(Duration::from_millis(40)).await;
        let (tx, mut rx) = mpsc::unbounded_channel();
        bus.register_client("u_gap", "conn_next", WsClientMode::Interactive, tx)
            .await;
        bus.subscribe_call("u_gap", "conn_next", "call_gap").await;

        let msg = rx.recv().await.unwrap();
        assert!(matches!(msg, WsServerMsg::ConsultRequest(_)));
        bus.submit_reply(
            "u_gap",
            "req_gap",
            ConsultAction::Reply,
            "Yes, approve.".into(),
        )
        .await
        .unwrap();

        let delivered = handle.await.unwrap().unwrap().unwrap();
        assert_eq!(delivered.text, "Yes, approve.");
    }

    #[tokio::test]
    async fn in_memory_consult_bus_allows_web_ui_reply_without_cli() {
        let bus = std::sync::Arc::new(InMemoryConsultBus::with_timeouts(
            Duration::from_millis(30),
            Duration::from_millis(250),
        ));
        bus.touch_web_presence("u_web").await;

        let bus_clone = bus.clone();
        let handle = tokio::spawn(async move {
            bus_clone
                .request_consult(
                    "u_web",
                    PendingConsultPayload {
                        request_id: "req_web".into(),
                        call_id: "call_web".into(),
                        counterparty: Some("+14155550199".into()),
                        question: "Confirm 3pm?".into(),
                        context: None,
                        transcript_tail: vec![],
                        expires_at: Utc::now(),
                    },
                    Duration::from_secs(5),
                )
                .await
        });

        // Reply arrives well after the 30ms CLI offline_grace, while web_presence is still active.
        tokio::time::sleep(Duration::from_millis(80)).await;
        let delivered = bus
            .submit_reply(
                "u_web",
                "req_web",
                ConsultAction::Reply,
                "Yes, 3pm works.".into(),
            )
            .await
            .unwrap();
        assert!(delivered);

        let result = handle.await.unwrap().unwrap().unwrap();
        assert_eq!(result.routed_to, "web_ui");
        assert_eq!(result.action, ConsultAction::Reply);
        assert_eq!(result.text, "Yes, 3pm works.");
    }

    #[tokio::test]
    async fn in_memory_consult_bus_drops_when_web_presence_expires() {
        let bus =
            InMemoryConsultBus::with_timeouts(Duration::from_millis(20), Duration::from_millis(60));
        bus.touch_web_presence("u_tab_closed").await;

        let started = tokio::time::Instant::now();
        let res = bus
            .request_consult(
                "u_tab_closed",
                PendingConsultPayload {
                    request_id: "req_expired".into(),
                    call_id: "call_expired".into(),
                    counterparty: None,
                    question: "Still there?".into(),
                    context: None,
                    transcript_tail: vec![],
                    expires_at: Utc::now(),
                },
                Duration::from_secs(30),
            )
            .await
            .unwrap();
        assert!(res.is_none());
        assert!(
            started.elapsed() < Duration::from_secs(2),
            "should exit shortly after web_presence expires, not wait full 30s timeout"
        );
    }

    #[test]
    fn local_fs_public_url_avoids_doubled_api_prefix() {
        let storage = LocalFsStorage::new(PathBuf::from("/tmp/unused"));
        assert_eq!(
            storage.public_url("https://example.com/", "en.mp3"),
            "https://example.com/api/v1/samples/en.mp3"
        );
        assert_eq!(
            storage.public_url("https://example.com/api/", "en.mp3"),
            "https://example.com/api/v1/samples/en.mp3"
        );
        assert_eq!(
            storage.public_url("https://example.com/sub/api", "es.mp3"),
            "https://example.com/sub/api/v1/samples/es.mp3"
        );
        // Host named "api" is a hostname, not an "/api" path segment.
        assert_eq!(
            storage.public_url("http://api", "en.mp3"),
            "http://api/api/v1/samples/en.mp3"
        );
    }
}

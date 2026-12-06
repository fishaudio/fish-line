use crate::error::AppResult;
use async_trait::async_trait;
use axum::http::HeaderMap;
use fish_line_protocol::{
    AuthMode, ConsultAction, PendingConsultPayload, WsClientMode, WsServerMsg,
};
use std::time::Duration;
use tokio::sync::mpsc;

#[derive(Debug, Clone)]
pub struct AuthenticatedUser {
    pub user_id: String,
    pub email: String,
}

/// Trait 1: Authenticates incoming HTTP / WebSocket requests.
/// Self-host default: `LocalAuthProvider`.
#[async_trait]
pub trait AuthProvider: Send + Sync {
    fn auth_mode(&self) -> AuthMode;

    async fn authenticate(&self, headers: &HeaderMap) -> AppResult<AuthenticatedUser>;
}

#[derive(Debug, Clone)]
pub struct FishCredentials {
    pub api_key: String,
    pub api_base_url: String,
    pub team_id: Option<String>,
    pub workspace_id: Option<String>,
}

/// Trait 2: Supplies Fish Audio / Fish Agent Platform credentials for a given user.
/// Self-host default: `StaticApiKeyProvider` (`FISH_API_KEY`).
#[async_trait]
pub trait FishCredentialProvider: Send + Sync {
    async fn credentials_for(&self, user_id: &str) -> AppResult<FishCredentials>;
}

#[derive(Debug, Clone)]
pub struct ConsultDelivery {
    pub routed_to: String,
    pub action: ConsultAction,
    pub text: String,
}

/// Trait 3: Routes mid-call `consult_personal_brain` requests between Fish webhooks and CLI WSS clients.
/// Self-host default: `InMemoryConsultBus` (`DashMap` + `oneshot`); swap for a distributed bus in multi-node setups.
#[async_trait]
pub trait ConsultBus: Send + Sync {
    async fn register_client(
        &self,
        user_id: &str,
        client_id: &str,
        mode: WsClientMode,
        tx: mpsc::UnboundedSender<WsServerMsg>,
    );

    async fn unregister_client(&self, user_id: &str, client_id: &str);

    async fn subscribe_call(&self, user_id: &str, client_id: &str, call_id: &str);

    async fn request_consult(
        &self,
        user_id: &str,
        payload: PendingConsultPayload,
        timeout: Duration,
    ) -> AppResult<Option<ConsultDelivery>>;

    async fn submit_reply(
        &self,
        user_id: &str,
        request_id: &str,
        action: ConsultAction,
        text: String,
    ) -> AppResult<bool>;

    async fn publish_call_event(&self, user_id: &str, call_id: &str, msg: WsServerMsg);

    /// Records that a signed-in web user is actively viewing live calls so incoming consults
    /// can be held open for HTTP replies (`POST /api/v1/consults/{id}/reply`) even without a CLI.
    async fn touch_web_presence(&self, _user_id: &str) {}
}

/// Trait 4: Stores generated 30s EN/ES mock call sample audio files.
/// Self-host default: `LocalFsStorage`; swap for S3 / GCS / R2 in object-storage setups.
#[async_trait]
pub trait SampleStorage: Send + Sync {
    async fn put_sample(&self, key: &str, bytes: Vec<u8>, content_type: &str) -> AppResult<String>;

    async fn get_sample(&self, key: &str) -> AppResult<Option<(Vec<u8>, String)>>;

    fn public_url(&self, public_base_url: &str, key: &str) -> String;
}

/// Trait 5: Enforces per-user quotas, rate limits, and anti-abuse caps.
/// Self-host default: `NoopQuotaGuard`.
#[async_trait]
pub trait QuotaGuard: Send + Sync {
    async fn check_outbound_call(&self, user_id: &str, to_e164: &str) -> AppResult<()>;

    async fn check_number_purchase(&self, user_id: &str) -> AppResult<()>;

    async fn check_voice_clone(&self, user_id: &str) -> AppResult<()>;
}

use crate::{
    config::CoreConfig,
    crypto::ProfileCipher,
    db::Db,
    fish::FishApi,
    routes::{self, onboarding::OnboardingEventHub},
    traits::{AuthProvider, ConsultBus, FishCredentialProvider, QuotaGuard, SampleStorage},
};
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, State},
    http::{HeaderValue, Method, header},
    routing::{delete, get, post},
};
use fish_line_protocol::{Capabilities, HealthResponse, Language};
use std::sync::Arc;
use tower_http::{
    cors::{AllowOrigin, CorsLayer},
    trace::TraceLayer,
};

#[derive(Clone)]
pub struct AppServices {
    pub config: CoreConfig,
    pub db: Db,
    pub cipher: ProfileCipher,
    pub fish: Arc<dyn FishApi>,
    pub auth: Arc<dyn AuthProvider>,
    pub fish_creds: Arc<dyn FishCredentialProvider>,
    pub consult_bus: Arc<dyn ConsultBus>,
    pub onboarding_events: Arc<OnboardingEventHub>,
    pub sample_storage: Arc<dyn SampleStorage>,
    pub quota: Arc<dyn QuotaGuard>,
}

pub fn build_router(services: Arc<AppServices>) -> Router {
    let cors = build_cors(&services.config.allowed_origins);

    Router::new()
        .route("/healthz", get(healthz))
        .route("/health", get(healthz))
        .route("/api/health", get(healthz))
        .route("/api/v1/capabilities", get(capabilities))
        // Auth & CLI device login
        .route("/api/v1/auth/local-login", post(routes::auth::local_login))
        .route("/api/v1/auth/logout", post(routes::auth::logout))
        .route(
            "/api/v1/auth/device/start",
            post(routes::auth::device_start),
        )
        .route(
            "/api/v1/auth/device/approve",
            post(routes::auth::device_approve),
        )
        .route("/api/v1/auth/device/poll", post(routes::auth::device_poll))
        .route(
            "/api/v1/me",
            get(routes::auth::get_me).patch(routes::auth::patch_me),
        )
        // Encrypted structured Profile (Phase 1 — no Memory)
        .route(
            "/api/v1/profile",
            get(routes::profile::get_profile).patch(routes::profile::patch_profile),
        )
        // US Phone Numbers
        .route(
            "/api/v1/numbers/available",
            get(routes::numbers::search_available),
        )
        .route(
            "/api/v1/numbers",
            get(routes::numbers::list_numbers).post(routes::numbers::purchase_number),
        )
        .route(
            "/api/v1/numbers/{id}",
            delete(routes::numbers::release_number),
        )
        // Calls, Inbound Context & Mid-Call Consults
        .route(
            "/api/v1/calls",
            get(routes::calls::list_calls).post(routes::calls::create_call),
        )
        .route("/api/v1/calls/{id}", get(routes::calls::get_call))
        .route(
            "/api/v1/calls/{id}/listen",
            post(routes::calls::listen_call),
        )
        .route(
            "/api/v1/calls/{id}/recording",
            get(routes::calls::get_recording),
        )
        .route(
            "/api/v1/calls/{id}/recording/tracks/{track_index}",
            get(routes::calls::get_recording_track),
        )
        .route("/api/v1/calls/{id}/end", post(routes::calls::end_call))
        .route(
            "/api/v1/consults/{request_id}/reply",
            post(routes::calls::reply_consult),
        )
        .route(
            "/api/v1/inbound-context",
            get(routes::calls::get_inbound_context).put(routes::calls::put_inbound_context),
        )
        // 4-mode Onboarding, Voice Clone, 30s EN/ES Samples & Live Phone/Web Self-Test
        .route(
            "/api/v1/onboarding/start",
            post(routes::onboarding::start_onboarding),
        )
        .route(
            "/api/v1/onboarding/latest",
            get(routes::onboarding::get_latest_onboarding),
        )
        .route(
            "/api/v1/onboarding/{id}",
            get(routes::onboarding::get_onboarding),
        )
        .route(
            "/api/v1/onboarding/{id}/events",
            get(routes::onboarding::onboarding_events),
        )
        .route(
            "/api/v1/onboarding/{id}/samples",
            get(routes::onboarding::get_onboarding_samples),
        )
        .route(
            "/api/v1/onboarding/voice/upload",
            post(routes::onboarding::upload_onboarding_voice)
                .layer(DefaultBodyLimit::max(25 * 1024 * 1024)),
        )
        .route(
            "/api/v1/onboarding/test-call/phone",
            post(routes::onboarding::test_call_phone),
        )
        .route(
            "/api/v1/onboarding/test-call/web",
            post(routes::onboarding::test_call_web),
        )
        .route(
            "/api/v1/samples/{key}",
            get(routes::onboarding::get_sample_audio),
        )
        // Bidirectional CLI WebSocket broker (also aliased under /api/ws/cli for subpath proxies)
        .route("/ws/cli", get(routes::ws::ws_cli))
        .route("/api/ws/cli", get(routes::ws::ws_cli))
        // Fish Agent Platform Webhooks (also aliased under /api/webhooks/fish/* for /api subpath endpoints)
        .route(
            "/webhooks/fish/init",
            post(routes::webhooks::conversation_init),
        )
        .route(
            "/api/webhooks/fish/init",
            post(routes::webhooks::conversation_init),
        )
        .route(
            "/webhooks/fish/consult",
            post(routes::webhooks::consult_brain),
        )
        .route(
            "/api/webhooks/fish/consult",
            post(routes::webhooks::consult_brain),
        )
        .route(
            "/webhooks/fish/onboarding-tool",
            post(routes::webhooks::onboarding_tool),
        )
        .route(
            "/api/webhooks/fish/onboarding-tool",
            post(routes::webhooks::onboarding_tool),
        )
        .route(
            "/webhooks/fish/onboarding-number-tool",
            post(routes::webhooks::onboarding_number_tool),
        )
        .route(
            "/api/webhooks/fish/onboarding-number-tool",
            post(routes::webhooks::onboarding_number_tool),
        )
        .route(
            "/webhooks/fish/post-call",
            post(routes::webhooks::post_call),
        )
        .route(
            "/api/webhooks/fish/post-call",
            post(routes::webhooks::post_call),
        )
        .with_state(services)
        .layer(cors)
        .layer(TraceLayer::new_for_http())
}

fn build_cors(allowed_origins: &[String]) -> CorsLayer {
    // AllowOrigin::list panics on "*", so drop wildcard entries cleanly when credentials are enabled.
    let parsed: Vec<HeaderValue> = allowed_origins
        .iter()
        .map(|s| s.trim())
        .filter(|o| !o.is_empty() && *o != "*")
        .filter_map(|o| HeaderValue::from_str(o).ok())
        .collect();

    CorsLayer::new()
        .allow_origin(AllowOrigin::list(parsed))
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            header::ACCEPT,
            header::RANGE,
        ])
        .expose_headers([
            header::CONTENT_RANGE,
            header::ACCEPT_RANGES,
            header::CONTENT_LENGTH,
        ])
        .allow_credentials(true)
}

async fn healthz() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok".into(),
        version: env!("CARGO_PKG_VERSION").into(),
    })
}

async fn capabilities(State(svc): State<Arc<AppServices>>) -> Json<Capabilities> {
    Json(Capabilities {
        deployment_mode: svc.config.deployment_mode,
        auth_mode: svc.auth.auth_mode(),
        has_onboarding_number: svc.config.onboarding_from_number_id.is_some(),
        onboarding_dial_in_e164: svc.config.onboarding_dial_in_e164.clone(),
        billing_enabled: svc.config.billing_enabled,
        supported_languages: vec![Language::En, Language::Es],
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        defaults::{
            InMemoryConsultBus, LocalAuthProvider, LocalFsStorage, NoopQuotaGuard,
            StaticApiKeyProvider,
        },
        fish::MockFishApi,
        provisioner::ensure_user_agents,
    };
    use axum::{body::Body, http::Request, http::StatusCode};
    use fish_line_protocol::{
        AuthMode, DeploymentMode, DevicePollResponse, DeviceStartResponse, MeResponse, UserProfile,
    };
    use tower::ServiceExt;

    struct TestHarness {
        app: Router,
        services: Arc<AppServices>,
        mock_fish: Arc<MockFishApi>,
        user_id: String,
    }

    async fn setup_harness() -> TestHarness {
        let db = crate::db::test_support::isolated_test_db().await;
        let user_id = "usr_test_owner".to_string();
        sqlx::query(
            "INSERT INTO users (id, fish_user_id, email, display_name) \
             VALUES ($1, 'self-host-owner', 'owner@local', 'Owner')",
        )
        .bind(&user_id)
        .execute(db.pool())
        .await
        .unwrap();

        let mut config = CoreConfig::self_host_default();
        config.fish_webhook_secret = "whsec_test".into();
        config.recording_poll_interval_ms = 10;
        config.allowed_origins.push("*".into()); // verify wildcard does not panic

        let mock_fish = Arc::new(MockFishApi::new());
        let sample_dir = std::env::temp_dir().join(format!("fl-test-{}", uuid::Uuid::now_v7()));
        let services = Arc::new(AppServices {
            fish: mock_fish.clone(),
            auth: Arc::new(LocalAuthProvider::new(
                db.clone(),
                Some("admin_secret_tok".into()),
                user_id.clone(),
                "owner@local".into(),
            )),
            fish_creds: Arc::new(StaticApiKeyProvider::new(
                "sk_test".into(),
                config.fish_api_base_url.clone(),
            )),
            consult_bus: Arc::new(InMemoryConsultBus::new()),
            onboarding_events: Arc::new(OnboardingEventHub::new()),
            sample_storage: Arc::new(LocalFsStorage::new(sample_dir)),
            quota: Arc::new(NoopQuotaGuard),
            cipher: ProfileCipher::from_env_str("test-key"),
            config,
            db,
        });
        let app = build_router(services.clone());
        TestHarness {
            app,
            services,
            mock_fish,
            user_id,
        }
    }

    #[tokio::test]
    async fn healthz_and_capabilities_respond_ok() {
        let h = setup_harness().await;

        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/healthz")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);

        let res = h
            .app
            .oneshot(
                Request::builder()
                    .uri("/api/v1/capabilities")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let bytes = axum::body::to_bytes(res.into_body(), 1024 * 64)
            .await
            .unwrap();
        let cap: Capabilities = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(cap.deployment_mode, DeploymentMode::SelfHost);
        assert_eq!(cap.auth_mode, AuthMode::LocalToken);
        assert_eq!(cap.supported_languages, vec![Language::En, Language::Es]);
    }

    #[tokio::test]
    async fn cli_device_flow_mints_hashed_token_once_and_authenticates_me() {
        let h = setup_harness().await;

        // 1. CLI starts device flow.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/auth/device/start")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let start: DeviceStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();

        // 2. Poll before approval -> pending.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/auth/device/poll")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        serde_json::json!({"device_code": start.device_code}).to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        let poll: DevicePollResponse = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(poll, DevicePollResponse::Pending);

        // 3. Authenticated user approves device code.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/auth/device/approve")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        serde_json::json!({"user_code": start.user_code}).to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::NO_CONTENT);

        // 4. First poll claims code and receives fresh CLI token.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/auth/device/poll")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        serde_json::json!({"device_code": start.device_code}).to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        let poll: DevicePollResponse = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        let cli_token = match poll {
            DevicePollResponse::Approved { token, user } => {
                assert_eq!(user.id, h.user_id);
                token
            }
            other => panic!("expected Approved, got {other:?}"),
        };

        // 5. Second poll on same device_code cannot mint a second token.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/auth/device/poll")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        serde_json::json!({"device_code": start.device_code}).to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        let poll2: DevicePollResponse = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(poll2, DevicePollResponse::Expired);

        // 6. Fresh CLI token authenticates GET /api/v1/me.
        let res = h
            .app
            .oneshot(
                Request::builder()
                    .uri("/api/v1/me")
                    .header("authorization", format!("Bearer {cli_token}"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let me: MeResponse = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(me.user.id, h.user_id);
        assert!(!me.has_profile);
    }

    #[tokio::test]
    async fn encrypted_profile_crud_and_null_clear_roundtrip() {
        let h = setup_harness().await;

        // PATCH profile fields + accounts.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("PATCH")
                    .uri("/api/v1/profile")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        serde_json::json!({
                            "full_name": "Alex Chen",
                            "dob": "1994-05-12",
                            "ssn_last4": "4829",
                            "zip_code": "94104",
                            "accounts": { "delta": "991234", "old": "000" }
                        })
                        .to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);

        // Verify stored DB row is encrypted (does not contain plaintext SSN4).
        let (ct,): (Vec<u8>,) =
            sqlx::query_as("SELECT encrypted_payload FROM user_profiles WHERE user_id = $1")
                .bind(&h.user_id)
                .fetch_one(h.services.db.pool())
                .await
                .unwrap();
        assert!(!String::from_utf8_lossy(&ct).contains("4829"));

        // Clear `dob` with explicit null and remove `old` account.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("PATCH")
                    .uri("/api/v1/profile")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"dob":null,"accounts":{"old":null}}"#.to_string(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);

        // GET /api/v1/profile returns decrypted state with dob cleared and full_name intact.
        let res = h
            .app
            .oneshot(
                Request::builder()
                    .uri("/api/v1/profile")
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let p: UserProfile = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(p.full_name.as_deref(), Some("Alex Chen"));
        assert_eq!(p.dob, None);
        assert_eq!(p.ssn_last4.as_deref(), Some("4829"));
        assert_eq!(p.accounts.get("delta").map(String::as_str), Some("991234"));
        assert!(!p.accounts.contains_key("old"));
    }

    #[tokio::test]
    async fn base_agent_provisioner_is_idempotent() {
        let h = setup_harness().await;

        let first = ensure_user_agents(&h.services, &h.user_id).await.unwrap();
        let second = ensure_user_agents(&h.services, &h.user_id).await.unwrap();
        assert_eq!(first.inbound_agent_id, second.inbound_agent_id);
        assert_eq!(first.outbound_agent_id, second.outbound_agent_id);
        assert_eq!(first.onboarding_agent_id, second.onboarding_agent_id);
        assert_eq!(h.mock_fish.created_agents.lock().unwrap().len(), 3);
        let inbound_patch = h
            .mock_fish
            .patched_configs
            .lock()
            .unwrap()
            .iter()
            .find(|(aid, _)| aid == &first.inbound_agent_id)
            .map(|(_, cfg)| cfg.to_string())
            .expect("inbound agent config patch");
        assert!(inbound_patch.contains("{{custom_greeting_note}}"));
        assert!(inbound_patch.contains("{{transfer_policy}}"));
        assert!(inbound_patch.contains("consult_personal_brain"));
    }

    #[tokio::test]
    async fn profile_patch_preserves_voice_clone_default_and_handles_concurrency() {
        let h = setup_harness().await;

        // 1. Fresh user starts with voice_clone_enabled = true; patching unrelated profile fields must keep it true.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("PATCH")
                    .uri("/api/v1/profile")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"full_name":"Alex Chen"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let p: UserProfile = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert!(p.use_cloned_voice_by_default);

        // Toggle off via /api/v1/me, then patch an unrelated field on /api/v1/profile -> stays false.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("PATCH")
                    .uri("/api/v1/me")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"voice_clone_enabled":false}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);

        // 2. Fire 8 concurrent single-field PATCHes; every single field must survive.
        let payloads = [
            r#"{"preferred_name":"Alex"}"#,
            r#"{"dob":"1994-05-12"}"#,
            r#"{"ssn_last4":"4829"}"#,
            r#"{"address":"548 Market St"}"#,
            r#"{"city":"San Francisco"}"#,
            r#"{"state":"CA"}"#,
            r#"{"zip_code":"94104"}"#,
            r#"{"email":"alex@example.com"}"#,
        ];
        let mut handles = Vec::new();
        for body in payloads {
            let app = h.app.clone();
            handles.push(tokio::spawn(async move {
                app.oneshot(
                    Request::builder()
                        .method("PATCH")
                        .uri("/api/v1/profile")
                        .header("authorization", "Bearer admin_secret_tok")
                        .header("content-type", "application/json")
                        .body(Body::from(body))
                        .unwrap(),
                )
                .await
                .unwrap()
                .status()
            }));
        }
        for handle in handles {
            assert_eq!(handle.await.unwrap(), StatusCode::OK);
        }

        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/profile")
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let final_p: UserProfile = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(final_p.preferred_name.as_deref(), Some("Alex"));
        assert_eq!(final_p.dob.as_deref(), Some("1994-05-12"));
        assert_eq!(final_p.ssn_last4.as_deref(), Some("4829"));
        assert_eq!(final_p.address.as_deref(), Some("548 Market St"));
        assert_eq!(final_p.city.as_deref(), Some("San Francisco"));
        assert_eq!(final_p.state.as_deref(), Some("CA"));
        assert_eq!(final_p.zip_code.as_deref(), Some("94104"));
        assert_eq!(final_p.email.as_deref(), Some("alex@example.com"));
        assert!(!final_p.use_cloned_voice_by_default);
    }

    #[tokio::test]
    async fn phone_validation_and_transfer_sync() {
        let h = setup_harness().await;
        ensure_user_agents(&h.services, &h.user_id).await.unwrap();
        h.mock_fish.patched_configs.lock().unwrap().clear();

        // Reject invalid E.164 on /api/v1/me.
        let bad = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("PATCH")
                    .uri("/api/v1/me")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"personal_phone_e164":"+not-a-number"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(bad.status(), StatusCode::BAD_REQUEST);

        // Setting callback_phone on /api/v1/profile populates personal_phone_e164 and syncs Fish agents.
        let ok = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("PATCH")
                    .uri("/api/v1/profile")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"callback_phone":"+14155550199"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(ok.status(), StatusCode::OK);

        let patches = h.mock_fish.patched_configs.lock().unwrap();
        assert_eq!(patches.len(), 2);
        assert!(patches[0].1.to_string().contains("+14155550199"));
    }

    #[tokio::test]
    async fn concurrent_agent_provisioning_creates_exactly_three_agents() {
        let h = setup_harness().await;
        let mut handles = Vec::new();
        for _ in 0..4 {
            let svc = h.services.clone();
            let uid = h.user_id.clone();
            handles.push(tokio::spawn(async move {
                ensure_user_agents(&svc, &uid).await.unwrap()
            }));
        }
        let mut results = Vec::new();
        for handle in handles {
            results.push(handle.await.unwrap());
        }
        for r in &results[1..] {
            assert_eq!(r.inbound_agent_id, results[0].inbound_agent_id);
            assert_eq!(r.outbound_agent_id, results[0].outbound_agent_id);
            assert_eq!(r.onboarding_agent_id, results[0].onboarding_agent_id);
        }
        assert_eq!(h.mock_fish.created_agents.lock().unwrap().len(), 3);
        let inbound_patch = h
            .mock_fish
            .patched_configs
            .lock()
            .unwrap()
            .iter()
            .find(|(aid, _)| aid == &results[0].inbound_agent_id)
            .map(|(_, cfg)| cfg.to_string())
            .expect("inbound agent config patch");
        assert!(inbound_patch.contains("{{custom_greeting_note}}"));
        assert!(inbound_patch.contains("{{transfer_policy}}"));
        assert!(inbound_patch.contains("consult_personal_brain"));
    }

    #[tokio::test]
    async fn numbers_calls_inbound_init_and_live_ws_consult_e2e() {
        use fish_line_protocol::{
            CallDetail, CallStatus, CallSummary, CreateCallResponse, PhoneNumber, WsClientMode,
            WsClientMsg, WsServerMsg,
        };
        use futures_util::{SinkExt, StreamExt};
        use hmac::{Hmac, Mac};
        use sha2::Sha256;

        let h = setup_harness().await;

        // Give user a cloned voice + encrypted profile.
        sqlx::query("UPDATE users SET default_voice_id = 'voice_clone_1' WHERE id = $1")
            .bind(&h.user_id)
            .execute(h.services.db.pool())
            .await
            .unwrap();

        let _ = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("PATCH")
                    .uri("/api/v1/profile")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"full_name":"Alex Chen","dob":"1994-05-12","ssn_last4":"4829"}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();

        // 1. Purchase US number.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/numbers")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"phone_number":"+14155550101","label":"Main US"}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::CREATED);
        let purchased: PhoneNumber = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(purchased.area_code.as_deref(), Some("415"));

        // 2. Place outbound call (verifies Profile injection + default cloned voice + Spanish).
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/calls")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"to_e164":"+18005550199","brief_markdown":"Rebook Friday flight to Sunday.","language":"es"}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::CREATED);
        let created: CreateCallResponse = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert!(created.used_cloned_voice);

        {
            let calls = h.mock_fish.phone_calls.lock().unwrap();
            assert_eq!(calls.len(), 1);
            let ov = calls[0].overrides.as_ref().unwrap();
            assert_eq!(ov.voice_id.as_deref(), Some("voice_clone_1"));
            assert_eq!(ov.language.as_deref(), Some("es"));
            assert_eq!(ov.first_message_start.as_deref(), Some("wait_for_caller"));
            let sp = ov.system_prompt.as_deref().unwrap();
            assert!(sp.contains("Alex Chen"));
            assert!(sp.contains("4829"));
            assert!(sp.contains("Rebook Friday flight to Sunday."));
        }

        // 3. Configure VIP inbound context & verify signed `conversation_init` callback matching.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("PUT")
                    .uri("/api/v1/inbound-context")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"dnd_enabled":false,"vip_contacts":[{"phone_e164":"+18005550199","name":"Delta Desk"}]}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);

        let sign = |raw: &[u8]| -> String {
            let ts = chrono::Utc::now().timestamp();
            let mut mac = <Hmac<Sha256> as Mac>::new_from_slice(b"whsec_test").unwrap();
            mac.update(ts.to_string().as_bytes());
            mac.update(b".");
            mac.update(raw);
            format!("t={ts},v1={}", hex::encode(mac.finalize().into_bytes()))
        };

        let init_body = serde_json::to_vec(&serde_json::json!({
            "event": "call.inbound",
            "call": {
                "caller_number": "+18005550199",
                "caller_id_withheld": false,
                "dialed_number": "+14155550101",
                "phone_number_id": purchased.fish_phone_number_id,
                "session_id": "fish_cb_sess_1"
            }
        }))
        .unwrap();
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/init")
                    .header("content-type", "application/json")
                    .header("x-fish-webhook-signature", sign(&init_body))
                    .body(Body::from(init_body))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let init_json: serde_json::Value = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert!(
            init_json["dynamic_variables"]["caller_label"]
                .as_str()
                .unwrap()
                .contains("Delta Desk")
        );
        assert!(
            init_json["dynamic_variables"]["recent_outbound_summary"]
                .as_str()
                .unwrap()
                .contains("Rebook Friday flight")
        );

        // 4. Live TCP server + WebSocket CLI + Fish `consult_brain` + `post_call` E2E!
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let app_srv = h.app.clone();
        let srv_handle = tokio::spawn(async move {
            let _ = axum::serve(listener, app_srv).await;
        });

        let ws_req = tokio_tungstenite::tungstenite::http::Request::builder()
            .uri(format!("ws://{addr}/ws/cli"))
            .header("host", addr.to_string())
            .header("connection", "Upgrade")
            .header("upgrade", "websocket")
            .header("sec-websocket-version", "13")
            .header(
                "sec-websocket-key",
                tokio_tungstenite::tungstenite::handshake::client::generate_key(),
            )
            .header("authorization", "Bearer admin_secret_tok")
            .body(())
            .unwrap();

        let (mut ws_stream, _) = tokio_tungstenite::connect_async(ws_req).await.unwrap();

        ws_stream
            .send(tokio_tungstenite::tungstenite::Message::Text(
                serde_json::to_string(&WsClientMsg::Hello {
                    mode: WsClientMode::Interactive,
                    cli_version: "0.1.0".into(),
                    client_id: "cli_test_1".into(),
                })
                .unwrap()
                .into(),
            ))
            .await
            .unwrap();

        let welcome_raw = ws_stream
            .next()
            .await
            .unwrap()
            .unwrap()
            .into_text()
            .unwrap();
        assert!(matches!(
            serde_json::from_str::<WsServerMsg>(&welcome_raw).unwrap(),
            WsServerMsg::Welcome { .. }
        ));

        ws_stream
            .send(tokio_tungstenite::tungstenite::Message::Text(
                serde_json::to_string(&WsClientMsg::SubscribeCall {
                    call_id: created.call_id.clone(),
                })
                .unwrap()
                .into(),
            ))
            .await
            .unwrap();
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;

        // Fire Fish mid-call consult webhook concurrently while CLI reads WS and replies!
        let http = reqwest::Client::new();
        let consult_url = format!("http://{addr}/webhooks/fish/consult");
        let fish_sid = created.fish_session_id.clone();
        let consult_task = tokio::spawn(async move {
            http.post(consult_url)
                .header("x-webhook-token", "whsec_test")
                .json(&serde_json::json!({
                    "session_id": fish_sid,
                    "question": "Saturday is $180, Sunday is free. Which?",
                    "context": "Delta agent"
                }))
                .send()
                .await
                .unwrap()
                .json::<serde_json::Value>()
                .await
                .unwrap()
        });

        let ws_msg_raw = ws_stream
            .next()
            .await
            .unwrap()
            .unwrap()
            .into_text()
            .unwrap();
        let req_id = match serde_json::from_str::<WsServerMsg>(&ws_msg_raw).unwrap() {
            WsServerMsg::ConsultRequest(p) => {
                assert_eq!(p.call_id, created.call_id);
                assert!(p.question.contains("Sunday is free"));
                p.request_id
            }
            other => panic!("expected ConsultRequest, got {other:?}"),
        };

        ws_stream
            .send(tokio_tungstenite::tungstenite::Message::Text(
                serde_json::to_string(&WsClientMsg::ConsultReply {
                    request_id: req_id,
                    action: fish_line_protocol::ConsultAction::Reply,
                    text: "Take Sunday at noon for free.".into(),
                })
                .unwrap()
                .into(),
            ))
            .await
            .unwrap();

        let consult_resp = consult_task.await.unwrap();
        assert_eq!(consult_resp["status"], "answered");
        assert_eq!(consult_resp["instruction"], "Take Sunday at noon for free.");

        // 5a. `phone_call.dial_finished` with `answered` moves the call to `active` without ending it.
        let dial_answered = serde_json::to_vec(&serde_json::json!({
            "event": "phone_call.dial_finished",
            "event_id": "evt_dial_1",
            "dial_status": "answered",
            "session": {
                "session_id": created.fish_session_id,
                "status": "active",
                "direction": "outbound",
                "metadata": { "call_id": created.call_id }
            }
        }))
        .unwrap();
        let dial_res = reqwest::Client::new()
            .post(format!("http://{addr}/webhooks/fish/post-call"))
            .header("content-type", "application/json")
            .header("x-fish-webhook-signature", sign(&dial_answered))
            .body(dial_answered)
            .send()
            .await
            .unwrap();
        assert_eq!(dial_res.status(), reqwest::StatusCode::OK);
        let active_detail: CallDetail = reqwest::Client::new()
            .get(format!("http://{addr}/api/v1/calls/{}", created.call_id))
            .bearer_auth("admin_secret_tok")
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(active_detail.summary.status, CallStatus::Active);

        // 5b. `call.ended` arrives first without transcript/summary; it must NOT emit an empty
        // CallEnded yet (neither live nor on a fresh SubscribeCall replay).
        let call_ended_body = serde_json::to_vec(&serde_json::json!({
            "event": "call.ended",
            "event_id": "evt_ended_1",
            "ended_reason": "completed",
            "session": {
                "session_id": created.fish_session_id,
                "status": "ended",
                "direction": "outbound",
                "duration_seconds": 95,
                "metadata": { "call_id": created.call_id }
            }
        }))
        .unwrap();
        assert_eq!(
            reqwest::Client::new()
                .post(format!("http://{addr}/webhooks/fish/post-call"))
                .header("content-type", "application/json")
                .header("x-fish-webhook-signature", sign(&call_ended_body))
                .body(call_ended_body)
                .send()
                .await
                .unwrap()
                .status(),
            reqwest::StatusCode::OK
        );
        assert!(
            tokio::time::timeout(std::time::Duration::from_millis(80), ws_stream.next())
                .await
                .is_err(),
            "call.ended must not emit a premature CallEnded before call.analyzed"
        );

        // Connect a second fresh subscriber between `call.ended` and `call.analyzed` and verify
        // SubscribeCall also waits for `call.analyzed` instead of replaying an empty transcript.
        let ws_req2 = tokio_tungstenite::tungstenite::http::Request::builder()
            .uri(format!("ws://{addr}/ws/cli"))
            .header("host", addr.to_string())
            .header("connection", "Upgrade")
            .header("upgrade", "websocket")
            .header("sec-websocket-version", "13")
            .header(
                "sec-websocket-key",
                tokio_tungstenite::tungstenite::handshake::client::generate_key(),
            )
            .header("authorization", "Bearer admin_secret_tok")
            .body(())
            .unwrap();
        let (mut ws_stream2, _) = tokio_tungstenite::connect_async(ws_req2).await.unwrap();
        ws_stream2
            .send(tokio_tungstenite::tungstenite::Message::Text(
                serde_json::to_string(&WsClientMsg::SubscribeCall {
                    call_id: created.call_id.clone(),
                })
                .unwrap()
                .into(),
            ))
            .await
            .unwrap();
        assert!(
            tokio::time::timeout(std::time::Duration::from_millis(80), ws_stream2.next())
                .await
                .is_err(),
            "SubscribeCall must wait for call.analyzed instead of replaying an empty CallEnded"
        );

        // 5c. Canonical `call.analyzed` webhook archives transcript and emits CallEnded on WS.
        let post_body = serde_json::to_vec(&serde_json::json!({
            "event": "call.analyzed",
            "event_id": "evt_analyzed_1",
            "session": {
                "session_id": created.fish_session_id,
                "status": "ended",
                "direction": "outbound",
                "duration_seconds": 95,
                "metadata": { "call_id": created.call_id }
            },
            "analysis": {
                "summary": "Rebooked to Sunday noon. Confirmation ABC123."
            },
            "items": [
                {"type": "message", "role": "assistant", "content": "Hi, I'd like to move my flight."},
                {"type": "tool_call", "name": "consult_personal_brain"},
                {"type": "message", "role": "user", "content": "Confirmed for Sunday noon, code ABC123."}
            ]
        }))
        .unwrap();

        let post_res = reqwest::Client::new()
            .post(format!("http://{addr}/webhooks/fish/post-call"))
            .header("content-type", "application/json")
            .header("x-fish-webhook-signature", sign(&post_body))
            .body(post_body)
            .send()
            .await
            .unwrap();
        assert_eq!(post_res.status(), reqwest::StatusCode::OK);

        for stream in [&mut ws_stream, &mut ws_stream2] {
            let ended_raw = stream.next().await.unwrap().unwrap().into_text().unwrap();
            match serde_json::from_str::<WsServerMsg>(&ended_raw).unwrap() {
                WsServerMsg::CallEnded {
                    call_id,
                    summary,
                    transcript,
                    duration_ms,
                    ..
                } => {
                    assert_eq!(call_id, created.call_id);
                    assert_eq!(duration_ms, Some(95_000));
                    assert!(summary.unwrap().contains("ABC123"));
                    assert_eq!(transcript.len(), 2);
                }
                other => panic!("expected CallEnded, got {other:?}"),
            }
        }

        // Verify GET /api/v1/calls (1 outbound + 1 inbound seeded by call.inbound) and GET /api/v1/calls/{id}.
        let list_res: Vec<CallSummary> = reqwest::Client::new()
            .get(format!("http://{addr}/api/v1/calls"))
            .bearer_auth("admin_secret_tok")
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(list_res.len(), 2);

        let detail: CallDetail = reqwest::Client::new()
            .get(format!("http://{addr}/api/v1/calls/{}", created.call_id))
            .bearer_auth("admin_secret_tok")
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(detail.transcript.len(), 2);
        assert_eq!(detail.consults.len(), 1);
        assert_eq!(detail.consults[0].status, "answered");

        // 6. Verify unanswered outbound call transitions to `failed` on `phone_call.dial_finished`.
        let missed: CreateCallResponse = reqwest::Client::new()
            .post(format!("http://{addr}/api/v1/calls"))
            .bearer_auth("admin_secret_tok")
            .json(&serde_json::json!({
                "to_e164": "+18005550177",
                "brief_markdown": "Confirm dentist appointment"
            }))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        let no_answer_body = serde_json::to_vec(&serde_json::json!({
            "event": "phone_call.dial_finished",
            "event_id": "evt_dial_no_answer",
            "dial_status": "no_answer",
            "session": {
                "session_id": missed.fish_session_id,
                "status": "ended",
                "direction": "outbound",
                "metadata": { "call_id": missed.call_id }
            }
        }))
        .unwrap();
        assert_eq!(
            reqwest::Client::new()
                .post(format!("http://{addr}/webhooks/fish/post-call"))
                .header("content-type", "application/json")
                .header("x-fish-webhook-signature", sign(&no_answer_body))
                .body(no_answer_body)
                .send()
                .await
                .unwrap()
                .status(),
            reqwest::StatusCode::OK
        );
        let missed_detail: CallDetail = reqwest::Client::new()
            .get(format!("http://{addr}/api/v1/calls/{}", missed.call_id))
            .bearer_auth("admin_secret_tok")
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(missed_detail.summary.status, CallStatus::Failed);

        srv_handle.abort();
    }

    #[tokio::test]
    async fn inbound_consult_daemon_reconnect_call_analyzed_and_ws_cookie_rejection() {
        use fish_line_protocol::{
            CallDetail, ConsultAction, WsClientMode, WsClientMsg, WsServerMsg,
        };
        use futures_util::{SinkExt, StreamExt};
        use hmac::{Hmac, Mac};
        use sha2::Sha256;

        let h = setup_harness().await;

        // Purchase a US number so inbound conversation_init can match it.
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/numbers")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"phone_number":"+14155550101"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::CREATED);

        // Create a valid web session cookie and verify /ws/cli REJECTS cookie-only auth (prevents CSWSH).
        let login_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/auth/local-login")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"token":"admin_secret_tok"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        let cookie_hdr = login_res
            .headers()
            .get(header::SET_COOKIE)
            .unwrap()
            .to_str()
            .unwrap()
            .split(';')
            .next()
            .unwrap()
            .to_string();

        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let app_srv = h.app.clone();
        let srv_handle = tokio::spawn(async move {
            let _ = axum::serve(listener, app_srv).await;
        });

        let ws_cookie_req = tokio_tungstenite::tungstenite::http::Request::builder()
            .uri(format!("ws://{addr}/ws/cli"))
            .header("host", addr.to_string())
            .header("connection", "Upgrade")
            .header("upgrade", "websocket")
            .header("sec-websocket-version", "13")
            .header(
                "sec-websocket-key",
                tokio_tungstenite::tungstenite::handshake::client::generate_key(),
            )
            .header("cookie", cookie_hdr)
            .header("origin", "https://evil.example")
            .body(())
            .unwrap();
        assert!(
            tokio_tungstenite::connect_async(ws_cookie_req)
                .await
                .is_err()
        );

        // Helper to connect a daemon WS reusing the exact same client_id.
        let connect_daemon = |addr: std::net::SocketAddr| async move {
            let req = tokio_tungstenite::tungstenite::http::Request::builder()
                .uri(format!("ws://{addr}/ws/cli"))
                .header("host", addr.to_string())
                .header("connection", "Upgrade")
                .header("upgrade", "websocket")
                .header("sec-websocket-version", "13")
                .header(
                    "sec-websocket-key",
                    tokio_tungstenite::tungstenite::handshake::client::generate_key(),
                )
                .header("authorization", "Bearer admin_secret_tok")
                .body(())
                .unwrap();
            let (mut ws, _) = tokio_tungstenite::connect_async(req).await.unwrap();
            ws.send(tokio_tungstenite::tungstenite::Message::Text(
                serde_json::to_string(&WsClientMsg::Hello {
                    mode: WsClientMode::Daemon,
                    cli_version: "0.1.0".into(),
                    client_id: "same_daemon_id".into(),
                })
                .unwrap()
                .into(),
            ))
            .await
            .unwrap();
            let _ = ws.next().await.unwrap().unwrap();
            ws
        };

        // Connect old daemon and leave it open (simulating a half-open dead socket), then connect
        // a new daemon with the SAME client_id. Consults must route to `new_ws` immediately (not
        // hang on `old_ws`), and closing `old_ws` afterwards must not unregister `new_ws`!
        let mut old_ws = connect_daemon(addr).await;
        let mut new_ws = connect_daemon(addr).await;
        tokio::time::sleep(std::time::Duration::from_millis(40)).await;

        let sign = |raw: &[u8]| -> String {
            let ts = chrono::Utc::now().timestamp();
            let mut mac = <Hmac<Sha256> as Mac>::new_from_slice(b"whsec_test").unwrap();
            mac.update(ts.to_string().as_bytes());
            mac.update(b".");
            mac.update(raw);
            format!("t={ts},v1={}", hex::encode(mac.finalize().into_bytes()))
        };

        // Real Fish `call.inbound` payload seeds the active inbound call row.
        let init_body = serde_json::to_vec(&serde_json::json!({
            "event": "call.inbound",
            "call": {
                "caller_number": "+14155550198",
                "dialed_number": "+14155550101",
                "session_id": "fish_inb_sess_1"
            }
        }))
        .unwrap();
        let http = reqwest::Client::new();
        let init_resp = http
            .post(format!("http://{addr}/webhooks/fish/init"))
            .header("content-type", "application/json")
            .header("x-fish-webhook-signature", sign(&init_body))
            .body(init_body)
            .send()
            .await
            .unwrap();
        assert_eq!(init_resp.status(), reqwest::StatusCode::OK);

        // Mid-call inbound consult matches `fish_inb_sess_1` and reaches `new_ws`!
        let consult_http = http.clone();
        let consult_task = tokio::spawn(async move {
            consult_http
                .post(format!("http://{addr}/webhooks/fish/consult"))
                .header("x-webhook-token", "whsec_test")
                .json(&serde_json::json!({
                    "session_id": "fish_inb_sess_1",
                    "question": "Delivery driver asks for gate code"
                }))
                .send()
                .await
                .unwrap()
                .json::<serde_json::Value>()
                .await
                .unwrap()
        });

        let msg_raw = new_ws.next().await.unwrap().unwrap().into_text().unwrap();
        let (req_id, inbound_call_id) = match serde_json::from_str::<WsServerMsg>(&msg_raw).unwrap()
        {
            WsServerMsg::ConsultRequest(p) => (p.request_id, p.call_id),
            other => panic!("expected ConsultRequest, got {other:?}"),
        };
        new_ws
            .send(tokio_tungstenite::tungstenite::Message::Text(
                serde_json::to_string(&WsClientMsg::ConsultReply {
                    request_id: req_id,
                    action: ConsultAction::Reply,
                    text: "Gate code is 4242#.".into(),
                })
                .unwrap()
                .into(),
            ))
            .await
            .unwrap();

        let consult_json = consult_task.await.unwrap();
        assert_eq!(consult_json["status"], "answered");
        assert_eq!(consult_json["instruction"], "Gate code is 4242#.");

        // Old half-open socket must NOT have received the consult, and closing it now must not
        // unregister `new_ws`.
        assert!(
            tokio::time::timeout(std::time::Duration::from_millis(50), old_ws.next())
                .await
                .is_err()
        );
        let _ = old_ws.close(None).await;
        drop(old_ws);
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;

        // Real Fish `call.analyzed` (with `items`) followed by a duplicate `call.ended` (no items)
        // must preserve the transcript and analysis summary!
        let analyzed_body = serde_json::to_vec(&serde_json::json!({
            "event": "call.analyzed",
            "session": {
                "id": "fish_inb_sess_1",
                "direction": "inbound",
                "status": "completed",
                "duration_seconds": 42,
                "caller_number": "+14155550198"
            },
            "analysis": { "summary": "Provided gate code to courier." },
            "items": [
                { "type": "message", "role": "user", "content": "What's the gate code?" },
                { "type": "tool_call", "name": "consult_personal_brain" },
                { "type": "message", "role": "assistant", "content": "It is 4242#." }
            ]
        }))
        .unwrap();
        assert_eq!(
            http.post(format!("http://{addr}/webhooks/fish/post-call"))
                .header("content-type", "application/json")
                .header("x-fish-webhook-signature", sign(&analyzed_body))
                .body(analyzed_body)
                .send()
                .await
                .unwrap()
                .status(),
            reqwest::StatusCode::OK
        );

        let ended_no_items = serde_json::to_vec(&serde_json::json!({
            "event": "call.ended",
            "session": {
                "id": "fish_inb_sess_1",
                "direction": "inbound",
                "status": "completed",
                "duration_seconds": 42
            }
        }))
        .unwrap();
        assert_eq!(
            http.post(format!("http://{addr}/webhooks/fish/post-call"))
                .header("content-type", "application/json")
                .header("x-fish-webhook-signature", sign(&ended_no_items))
                .body(ended_no_items)
                .send()
                .await
                .unwrap()
                .status(),
            reqwest::StatusCode::OK
        );

        let detail: CallDetail = http
            .get(format!("http://{addr}/api/v1/calls/{inbound_call_id}"))
            .bearer_auth("admin_secret_tok")
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(detail.transcript.len(), 2);
        assert_eq!(
            detail.summary.summary.as_deref(),
            Some("Provided gate code to courier.")
        );
        assert_eq!(detail.summary.duration_ms, Some(42_000));

        srv_handle.abort();
    }

    async fn setup_onboarding_harness() -> TestHarness {
        let db = crate::db::test_support::isolated_test_db().await;
        let user_id = "usr_onboard_owner".to_string();
        sqlx::query(
            "INSERT INTO users (id, fish_user_id, email, display_name) \
             VALUES ($1, 'self-host-owner', 'owner@local', NULL)",
        )
        .bind(&user_id)
        .execute(db.pool())
        .await
        .unwrap();

        let mut config = CoreConfig::self_host_default();
        config.fish_webhook_secret = "whsec_test".into();
        config.recording_poll_interval_ms = 10;
        config.onboarding_from_number_id = Some("pn_onboard_global".into());
        config.onboarding_dial_in_e164 = Some("+14155550100".into());

        let mock_fish = Arc::new(MockFishApi::new());
        let sample_dir = std::env::temp_dir().join(format!("fl-onboard-{}", uuid::Uuid::now_v7()));
        let services = Arc::new(AppServices {
            fish: mock_fish.clone(),
            auth: Arc::new(LocalAuthProvider::new(
                db.clone(),
                Some("admin_secret_tok".into()),
                user_id.clone(),
                "owner@local".into(),
            )),
            fish_creds: Arc::new(StaticApiKeyProvider::new(
                "sk_test".into(),
                config.fish_api_base_url.clone(),
            )),
            consult_bus: Arc::new(InMemoryConsultBus::new()),
            onboarding_events: Arc::new(OnboardingEventHub::new()),
            sample_storage: Arc::new(LocalFsStorage::new(sample_dir)),
            quota: Arc::new(NoopQuotaGuard),
            cipher: ProfileCipher::from_env_str("test-key"),
            config,
            db,
        });
        let app = build_router(services.clone());
        TestHarness {
            app,
            services,
            mock_fish,
            user_id,
        }
    }

    #[tokio::test]
    async fn onboarding_four_modes_tool_sse_idempotent_auto_clone_and_live_self_tests() {
        use fish_line_protocol::{
            OnboardingMode, OnboardingSamplesResponse, OnboardingSseEvent, OnboardingStartResponse,
            TestCallPhoneResponse, TestCallWebResponse, VoiceCloneStatus,
        };
        use hmac::{Hmac, Mac};
        use sha2::Sha256;
        use std::sync::atomic::Ordering;

        let h = setup_onboarding_harness().await;
        // Simulate Fish recording taking 2 processing polls before completing.
        h.mock_fish
            .recording_pending_polls
            .store(2, Ordering::SeqCst);

        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let app_srv = h.app.clone();
        let srv_handle = tokio::spawn(async move {
            let _ = axum::serve(listener, app_srv).await;
        });

        let http = reqwest::Client::new();
        let base = format!("http://{addr}");

        // Mode 1: manual
        let manual: OnboardingStartResponse = http
            .post(format!("{base}/api/v1/onboarding/start"))
            .bearer_auth("admin_secret_tok")
            .json(&serde_json::json!({ "mode": "manual" }))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(manual.mode, OnboardingMode::Manual);

        // Mode 2: ai_calls_user
        let ai_calls: OnboardingStartResponse = http
            .post(format!("{base}/api/v1/onboarding/start"))
            .bearer_auth("admin_secret_tok")
            .json(&serde_json::json!({
                "mode": "ai_calls_user",
                "phone_e164": "+14155550188",
                "language": "en"
            }))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(ai_calls.mode, OnboardingMode::AiCallsUser);
        assert!(ai_calls.fish_session_id.is_some());

        // Mode 3: web_dial_in (primary flow tested end-to-end through SSE + auto-cloning!)
        let web_onboard: OnboardingStartResponse = http
            .post(format!("{base}/api/v1/onboarding/start"))
            .bearer_auth("admin_secret_tok")
            .json(&serde_json::json!({
                "mode": "web_dial_in",
                "language": "en"
            }))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(web_onboard.mode, OnboardingMode::WebDialIn);
        let web_sid = web_onboard.fish_session_id.clone().unwrap();
        assert!(web_onboard.livekit_url.is_some());
        assert!(web_onboard.livekit_token.is_some());

        // Subscribe to SSE stream before webhooks fire.
        let mut sse_rx = h
            .services
            .onboarding_events
            .subscribe(&web_onboard.onboarding_id);
        let mut sse_resp = http
            .get(format!(
                "{base}/api/v1/onboarding/{}/events",
                web_onboard.onboarding_id
            ))
            .bearer_auth("admin_secret_tok")
            .send()
            .await
            .unwrap();
        assert_eq!(sse_resp.status(), reqwest::StatusCode::OK);
        let first_chunk = tokio::time::timeout(std::time::Duration::from_secs(2), sse_resp.chunk())
            .await
            .unwrap()
            .unwrap()
            .unwrap();
        let first_text = String::from_utf8_lossy(&first_chunk);
        assert!(first_text.contains("\"type\":\"snapshot\""));

        // Fire `save_onboarding_profile` tool webhook with quoted boolean string `"true"`
        // (exact shape emitted by provisioner.rs body_template).
        let tool_res = http
            .post(format!("{base}/webhooks/fish/onboarding-tool"))
            .header("x-webhook-token", "whsec_test")
            .json(&serde_json::json!({
                "session_id": web_sid,
                "pairing_code": "",
                "full_name": "Elena Vance",
                "preferred_name": "Elena",
                "zip_code": "94107",
                "email": "elena@example.com",
                "preferred_area_code": "415",
                "voice_clone_consent": "true"
            }))
            .send()
            .await
            .unwrap();
        assert_eq!(tool_res.status(), reqwest::StatusCode::OK);

        // Verify SSE ProfileUpdated event & encrypted UserProfile persisted.
        let ev1 = tokio::time::timeout(std::time::Duration::from_secs(2), sse_rx.recv())
            .await
            .unwrap()
            .unwrap();
        assert!(matches!(
            ev1,
            OnboardingSseEvent::ProfileUpdated {
                voice_clone_consent: true,
                ..
            }
        ));
        let prof: UserProfile = http
            .get(format!("{base}/api/v1/profile"))
            .bearer_auth("admin_secret_tok")
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(prof.preferred_name.as_deref(), Some("Elena"));
        assert_eq!(prof.zip_code.as_deref(), Some("94107"));

        let sign = |raw: &[u8]| -> String {
            let ts = chrono::Utc::now().timestamp();
            let mut mac = <Hmac<Sha256> as Mac>::new_from_slice(b"whsec_test").unwrap();
            mac.update(ts.to_string().as_bytes());
            mac.update(b".");
            mac.update(raw);
            format!("t={ts},v1={}", hex::encode(mac.finalize().into_bytes()))
        };

        // Fire `call.ended` followed by DUPLICATE `call.analyzed` deliveries to verify
        // cloning starts on `call.analyzed` (with transcript) and runs strictly ONCE!
        let ended_body = serde_json::to_vec(&serde_json::json!({
            "event": "call.ended",
            "session": {
                "session_id": web_sid,
                "status": "ended",
                "duration_seconds": 55,
                "metadata": { "onboarding_id": web_onboard.onboarding_id }
            }
        }))
        .unwrap();
        assert_eq!(
            http.post(format!("{base}/webhooks/fish/post-call"))
                .header("content-type", "application/json")
                .header("x-fish-webhook-signature", sign(&ended_body))
                .body(ended_body)
                .send()
                .await
                .unwrap()
                .status(),
            reqwest::StatusCode::OK
        );

        let analyzed_body = serde_json::to_vec(&serde_json::json!({
            "event": "call.analyzed",
            "session": {
                "session_id": web_sid,
                "status": "ended",
                "duration_seconds": 55,
                "metadata": { "onboarding_id": web_onboard.onboarding_id }
            },
            "analysis": { "summary": "Completed onboarding." },
            "items": [
                { "type": "message", "role": "user", "content": "Hi, my name is Elena." }
            ]
        }))
        .unwrap();
        for _ in 0..2 {
            assert_eq!(
                http.post(format!("{base}/webhooks/fish/post-call"))
                    .header("content-type", "application/json")
                    .header("x-fish-webhook-signature", sign(&analyzed_body))
                    .body(analyzed_body.clone())
                    .send()
                    .await
                    .unwrap()
                    .status(),
                reqwest::StatusCode::OK
            );
        }

        // Wait for background pipeline to finish via SSE: VoiceClonePending -> VoiceCloneReady -> SamplesReady.
        let mut saw_pending = false;
        let mut saw_ready = false;
        let mut saw_samples = false;
        let mut cloned_voice_id = String::new();
        for _ in 0..8 {
            let ev = tokio::time::timeout(std::time::Duration::from_secs(5), sse_rx.recv())
                .await
                .unwrap()
                .unwrap();
            match ev {
                OnboardingSseEvent::VoiceClonePending { .. } => saw_pending = true,
                OnboardingSseEvent::VoiceCloneReady { voice_id, .. } => {
                    saw_ready = true;
                    cloned_voice_id = voice_id;
                }
                OnboardingSseEvent::SamplesReady { .. } => {
                    saw_samples = true;
                    break;
                }
                other => panic!("unexpected SSE event: {other:?}"),
            }
        }
        assert!(saw_pending && saw_ready && saw_samples);
        assert_eq!(h.mock_fish.cloned_voices.lock().unwrap().len(), 1);
        let tts_calls = h.mock_fish.tts_requests.lock().unwrap().clone();
        assert_eq!(tts_calls.len(), 12); // 6 EN + 6 ES turns
        assert!(
            tts_calls
                .iter()
                .all(|(_, _, model)| model == crate::provisioner::AGENT_TTS_MODEL),
            "all 30s preview turns should use {}",
            crate::provisioner::AGENT_TTS_MODEL
        );
        let cloned_turns = tts_calls
            .iter()
            .filter(|(_, ref_id, _)| ref_id.as_deref() == Some(cloned_voice_id.as_str()))
            .count();
        let assistant_turns = tts_calls
            .iter()
            .filter(|(_, ref_id, _)| {
                ref_id.as_deref() == Some(crate::provisioner::DEFAULT_ASSISTANT_VOICE_ID)
            })
            .count();
        assert_eq!(cloned_turns, 6);
        assert_eq!(assistant_turns, 6);

        // Verify GET /api/v1/onboarding/{id}/samples and authenticated audio playback.
        let samples: OnboardingSamplesResponse = http
            .get(format!(
                "{base}/api/v1/onboarding/{}/samples",
                web_onboard.onboarding_id
            ))
            .bearer_auth("admin_secret_tok")
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(samples.voice_clone_status, VoiceCloneStatus::Ready);
        assert_eq!(samples.voice_id.as_deref(), Some(cloned_voice_id.as_str()));
        let en_key = samples
            .en_url
            .as_deref()
            .unwrap()
            .rsplit('/')
            .next()
            .unwrap();
        let es_key = samples
            .es_url
            .as_deref()
            .unwrap()
            .rsplit('/')
            .next()
            .unwrap();

        // Unauthenticated sample fetch must be rejected (401).
        assert_eq!(
            http.get(format!("{base}/api/v1/samples/{en_key}"))
                .send()
                .await
                .unwrap()
                .status(),
            reqwest::StatusCode::UNAUTHORIZED
        );
        // Authenticated owner fetch returns valid RIFF/WAVE bytes.
        for key in [en_key, es_key] {
            let resp = http
                .get(format!("{base}/api/v1/samples/{key}"))
                .bearer_auth("admin_secret_tok")
                .send()
                .await
                .unwrap();
            assert_eq!(resp.status(), reqwest::StatusCode::OK);
            assert_eq!(
                resp.headers()
                    .get(reqwest::header::CONTENT_TYPE)
                    .unwrap()
                    .to_str()
                    .unwrap(),
                "audio/wav"
            );
            let audio = resp.bytes().await.unwrap();
            assert_eq!(&audio[0..4], b"RIFF");
            assert!(audio.len() > 44);
        }

        // Live Self-Test 1: Call my phone with my cloned voice (Spanish).
        let phone_test: TestCallPhoneResponse = http
            .post(format!("{base}/api/v1/onboarding/test-call/phone"))
            .bearer_auth("admin_secret_tok")
            .json(&serde_json::json!({ "language": "es" }))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert!(phone_test.used_cloned_voice);
        assert_eq!(phone_test.to_e164, "+14155550188");

        // Live Self-Test 2: Web Dial-In with my cloned voice (English) + assistant override.
        let web_test: TestCallWebResponse = http
            .post(format!("{base}/api/v1/onboarding/test-call/web"))
            .bearer_auth("admin_secret_tok")
            .json(&serde_json::json!({ "language": "en" }))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert!(web_test.used_cloned_voice);
        assert!(!web_test.livekit_token.is_empty());

        let web_test_asst: TestCallWebResponse = http
            .post(format!("{base}/api/v1/onboarding/test-call/web"))
            .bearer_auth("admin_secret_tok")
            .json(&serde_json::json!({
                "language": "en",
                "voice_mode": "assistant"
            }))
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert!(!web_test_asst.used_cloned_voice);

        srv_handle.abort();
    }

    #[tokio::test]
    async fn onboarding_manual_multipart_voice_upload_generates_samples() {
        use crate::fish::minimal_silent_wav;
        use fish_line_protocol::{VoiceCloneStatus, VoiceUploadResponse};

        let h = setup_onboarding_harness().await;
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let app_srv = h.app.clone();
        let srv_handle = tokio::spawn(async move {
            let _ = axum::serve(listener, app_srv).await;
        });

        let wav = minimal_silent_wav(16_000, 16_000);
        let form = reqwest::multipart::Form::new()
            .text("transcript", "Hello, this is my sample voice clip.")
            .part(
                "audio",
                reqwest::multipart::Part::bytes(wav).file_name("sample.wav"),
            );

        let http = reqwest::Client::new();
        let resp = http
            .post(format!("http://{addr}/api/v1/onboarding/voice/upload"))
            .bearer_auth("admin_secret_tok")
            .multipart(form)
            .send()
            .await
            .unwrap();
        assert_eq!(resp.status(), reqwest::StatusCode::CREATED);
        let uploaded: VoiceUploadResponse = resp.json().await.unwrap();
        assert_eq!(uploaded.voice_clone_status, VoiceCloneStatus::Ready);
        assert!(uploaded.en_url.is_some());
        assert!(uploaded.es_url.is_some());
        assert_eq!(h.mock_fish.cloned_voices.lock().unwrap().len(), 1);

        let en_key = uploaded
            .en_url
            .unwrap()
            .rsplit('/')
            .next()
            .unwrap()
            .to_string();
        let audio = http
            .get(format!("http://{addr}/api/v1/samples/{en_key}"))
            .bearer_auth("admin_secret_tok")
            .send()
            .await
            .unwrap()
            .bytes()
            .await
            .unwrap();
        assert_eq!(&audio[0..4], b"RIFF");

        // Uploading a replacement voice deletes the previous Fish model so users don't hit model caps.
        let wav2 = minimal_silent_wav(16_000, 16_000);
        let form2 = reqwest::multipart::Form::new().part(
            "audio",
            reqwest::multipart::Part::bytes(wav2).file_name("sample2.wav"),
        );
        let resp2 = http
            .post(format!("http://{addr}/api/v1/onboarding/voice/upload"))
            .bearer_auth("admin_secret_tok")
            .multipart(form2)
            .send()
            .await
            .unwrap();
        assert_eq!(resp2.status(), reqwest::StatusCode::CREATED);
        assert_eq!(
            h.mock_fish.deleted_voices.lock().unwrap().as_slice(),
            &[uploaded.voice_id]
        );

        srv_handle.abort();
    }

    #[tokio::test]
    async fn onboarding_user_calls_ai_pairs_via_pairing_code_from_unknown_phone() {
        use fish_line_protocol::{OnboardingMode, OnboardingStartResponse};
        use hmac::{Hmac, Mac};
        use sha2::Sha256;

        let h = setup_onboarding_harness().await;

        // Start user_calls_ai session (gets dial-in hotline + 4-digit pairing code).
        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"mode":"user_calls_ai","language":"en"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::CREATED);
        let started: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(started.mode, OnboardingMode::UserCallsAi);
        assert_eq!(started.dial_in_number.as_deref(), Some("+14155550100"));
        let code = started.pairing_code.unwrap();
        assert_eq!(code.len(), 6);

        // Stranger session makes 3 wrong pairing attempts and gets locked out permanently —
        // even guessing the exact right code on attempt #4 must be rejected!
        for guess in ["000001", "000002", "000003"] {
            let bad_res = h
                .app
                .clone()
                .oneshot(
                    Request::builder()
                        .method("POST")
                        .uri("/webhooks/fish/onboarding-tool")
                        .header("content-type", "application/json")
                        .header("x-webhook-token", "whsec_test")
                        .body(Body::from(
                            serde_json::to_vec(&serde_json::json!({
                                "session_id": "fish_stranger_bruteforce",
                                "pairing_code": guess,
                                "full_name": "Attacker",
                                "voice_clone_consent": true
                            }))
                            .unwrap(),
                        ))
                        .unwrap(),
                )
                .await
                .unwrap();
            let bad_json: serde_json::Value = serde_json::from_slice(
                &axum::body::to_bytes(bad_res.into_body(), 64 * 1024)
                    .await
                    .unwrap(),
            )
            .unwrap();
            assert_eq!(bad_json["ok"], false);
        }
        let locked_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/onboarding-tool")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "session_id": "fish_stranger_bruteforce",
                            "pairing_code": code,
                            "full_name": "Attacker",
                            "voice_clone_consent": true
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        let locked_json: serde_json::Value = serde_json::from_slice(
            &axum::body::to_bytes(locked_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(locked_json["ok"], false);
        assert_eq!(locked_json["locked"], true);

        let sign = |raw: &[u8]| -> String {
            let ts = chrono::Utc::now().timestamp();
            let mut mac = <Hmac<Sha256> as Mac>::new_from_slice(b"whsec_test").unwrap();
            mac.update(ts.to_string().as_bytes());
            mac.update(b".");
            mac.update(raw);
            format!("t={ts},v1={}", hex::encode(mac.finalize().into_bytes()))
        };

        // Call arrives from an unrecognized phone number -> pairing_code_required: true.
        let init_body = serde_json::to_vec(&serde_json::json!({
            "event": "call.inbound",
            "call": {
                "caller_number": "+19175550123",
                "dialed_number": "+14155550100",
                "session_id": "fish_dialin_sess_99"
            }
        }))
        .unwrap();
        let init_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/init")
                    .header("content-type", "application/json")
                    .header("x-fish-webhook-signature", sign(&init_body))
                    .body(Body::from(init_body))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(init_res.status(), StatusCode::OK);
        let init_json: serde_json::Value = serde_json::from_slice(
            &axum::body::to_bytes(init_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(
            init_json["dynamic_variables"]["pairing_code_required"],
            true
        );

        // User speaks the 4-digit pairing code; onboarding-tool pairs & saves profile!
        let tool_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/onboarding-tool")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "session_id": "fish_dialin_sess_99",
                            "pairing_code": code,
                            "preferred_name": "Mateo",
                            "voice_clone_consent": true
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(tool_res.status(), StatusCode::OK);
        let tool_json: serde_json::Value = serde_json::from_slice(
            &axum::body::to_bytes(tool_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(tool_json["ok"], true);
        assert_eq!(tool_json["onboarding_id"], started.onboarding_id);
        assert_eq!(tool_json["voice_clone_consent"], true);
    }

    #[tokio::test]
    async fn onboarding_clone_retries_cleanly_after_recording_poll_timeout() {
        use fish_line_protocol::{OnboardingSseEvent, OnboardingStartResponse, VoiceCloneStatus};
        use hmac::{Hmac, Mac};
        use sha2::Sha256;
        use std::sync::atomic::Ordering;

        let h = setup_onboarding_harness().await;
        // Force first attempt to exhaust all 45 polls (~45 * 5ms = ~225ms) and time out.
        h.mock_fish
            .recording_pending_polls
            .store(100, Ordering::SeqCst);

        let started_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"mode":"web_dial_in","language":"en"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        let started: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(started_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        let sid = started.fish_session_id.unwrap();

        let _ = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/onboarding-tool")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "session_id": sid,
                            "preferred_name": "Sam",
                            "voice_clone_consent": true
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();

        let sign = |raw: &[u8]| -> String {
            let ts = chrono::Utc::now().timestamp();
            let mut mac = <Hmac<Sha256> as Mac>::new_from_slice(b"whsec_test").unwrap();
            mac.update(ts.to_string().as_bytes());
            mac.update(b".");
            mac.update(raw);
            format!("t={ts},v1={}", hex::encode(mac.finalize().into_bytes()))
        };

        let mut sse_rx = h
            .services
            .onboarding_events
            .subscribe(&started.onboarding_id);
        let analyzed = serde_json::to_vec(&serde_json::json!({
            "event": "call.analyzed",
            "session": {
                "session_id": sid,
                "status": "ended",
                "duration_seconds": 30,
                "metadata": { "onboarding_id": started.onboarding_id }
            },
            "items": [{ "type": "message", "role": "user", "content": "Hello from Sam." }]
        }))
        .unwrap();

        let _ = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/post-call")
                    .header("content-type", "application/json")
                    .header("x-fish-webhook-signature", sign(&analyzed))
                    .body(Body::from(analyzed.clone()))
                    .unwrap(),
            )
            .await
            .unwrap();

        // Wait until first attempt times out and emits Failed.
        loop {
            let ev = tokio::time::timeout(std::time::Duration::from_secs(5), sse_rx.recv())
                .await
                .unwrap()
                .unwrap();
            if matches!(ev, OnboardingSseEvent::Failed { .. }) {
                break;
            }
        }
        assert_eq!(h.mock_fish.cloned_voices.lock().unwrap().len(), 0);

        // Now recording becomes complete and a retry `call.analyzed` succeeds!
        h.mock_fish
            .recording_pending_polls
            .store(0, Ordering::SeqCst);
        let _ = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/post-call")
                    .header("content-type", "application/json")
                    .header("x-fish-webhook-signature", sign(&analyzed))
                    .body(Body::from(analyzed))
                    .unwrap(),
            )
            .await
            .unwrap();

        loop {
            let ev = tokio::time::timeout(std::time::Duration::from_secs(5), sse_rx.recv())
                .await
                .unwrap()
                .unwrap();
            if matches!(ev, OnboardingSseEvent::SamplesReady { .. }) {
                break;
            }
        }
        assert_eq!(h.mock_fish.cloned_voices.lock().unwrap().len(), 1);
        let status_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/v1/onboarding/{}", started.onboarding_id))
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let status: fish_line_protocol::OnboardingSessionStatus = serde_json::from_slice(
            &axum::body::to_bytes(status_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(status.voice_clone_status, VoiceCloneStatus::Ready);
    }

    #[tokio::test]
    async fn web_ui_cookie_session_can_answer_mid_call_consult_without_cli() {
        use fish_line_protocol::{CallDetail, CallSummary};
        use hmac::{Hmac, Mac};
        use sha2::Sha256;

        let h = setup_harness().await;

        // 1. Purchase a US number and sign in via web cookie (zero CLI WebSockets connected).
        let num_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/numbers")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"phone_number":"+14155550101"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(num_res.status(), StatusCode::CREATED);

        let login_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/auth/local-login")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"token":"admin_secret_tok"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(login_res.status(), StatusCode::OK);
        let cookie_hdr = login_res
            .headers()
            .get(header::SET_COOKIE)
            .unwrap()
            .to_str()
            .unwrap()
            .split(';')
            .next()
            .unwrap()
            .to_string();

        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let app_srv = h.app.clone();
        let srv_handle = tokio::spawn(async move {
            let _ = axum::serve(listener, app_srv).await;
        });

        let sign = |raw: &[u8]| -> String {
            let ts = chrono::Utc::now().timestamp();
            let mut mac = <Hmac<Sha256> as Mac>::new_from_slice(b"whsec_test").unwrap();
            mac.update(ts.to_string().as_bytes());
            mac.update(b".");
            mac.update(raw);
            format!("t={ts},v1={}", hex::encode(mac.finalize().into_bytes()))
        };

        let http = reqwest::Client::new();
        let base = format!("http://{addr}");

        // 2. Seed an inbound call via Fish webhook.
        let init_body = serde_json::to_vec(&serde_json::json!({
            "event": "call.inbound",
            "call": {
                "caller_number": "+14155550189",
                "dialed_number": "+14155550101",
                "session_id": "fish_web_consult_sess"
            }
        }))
        .unwrap();
        assert_eq!(
            http.post(format!("{base}/webhooks/fish/init"))
                .header("content-type", "application/json")
                .header("x-fish-webhook-signature", sign(&init_body))
                .body(init_body)
                .send()
                .await
                .unwrap()
                .status(),
            reqwest::StatusCode::OK
        );

        // 3. Browser polls GET /api/v1/calls with cookie (touches web presence).
        let calls: Vec<CallSummary> = http
            .get(format!("{base}/api/v1/calls"))
            .header("cookie", &cookie_hdr)
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(calls.len(), 1);
        let call_id = calls[0].id.clone();

        // 4. Mid-call consult webhook arrives with NO CLI connected.
        let consult_http = http.clone();
        let consult_base = base.clone();
        let consult_task = tokio::spawn(async move {
            consult_http
                .post(format!("{consult_base}/webhooks/fish/consult"))
                .header("x-webhook-token", "whsec_test")
                .json(&serde_json::json!({
                    "session_id": "fish_web_consult_sess",
                    "question": "Is Saturday 2pm okay?"
                }))
                .send()
                .await
                .unwrap()
                .json::<serde_json::Value>()
                .await
                .unwrap()
        });

        // 5. Browser polls GET /api/v1/calls/{id}, discovers pending consult, and replies via HTTP.
        let mut pending_id = None;
        for _ in 0..30 {
            let detail: CallDetail = http
                .get(format!("{base}/api/v1/calls/{call_id}"))
                .header("cookie", &cookie_hdr)
                .send()
                .await
                .unwrap()
                .json()
                .await
                .unwrap();
            if let Some(c) = detail.consults.iter().find(|c| c.status == "pending") {
                pending_id = Some(c.id.clone());
                break;
            }
            tokio::time::sleep(std::time::Duration::from_millis(25)).await;
        }
        let req_id = pending_id.expect("pending consult should appear in GET /api/v1/calls/{id}");

        let reply_resp = http
            .post(format!("{base}/api/v1/consults/{req_id}/reply"))
            .header("cookie", &cookie_hdr)
            .json(&serde_json::json!({
                "action": "reply",
                "text": "Yes, Saturday 2pm works!"
            }))
            .send()
            .await
            .unwrap();
        assert_eq!(reply_resp.status(), reqwest::StatusCode::NO_CONTENT);

        // 6. Consult webhook returns the web UI's answer and DB records routed_to = "web_ui".
        let consult_json = consult_task.await.unwrap();
        assert_eq!(consult_json["status"], "answered");
        assert_eq!(consult_json["instruction"], "Yes, Saturday 2pm works!");

        let detail_after: CallDetail = http
            .get(format!("{base}/api/v1/calls/{call_id}"))
            .header("cookie", &cookie_hdr)
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(detail_after.consults[0].status, "answered");
        assert_eq!(
            detail_after.consults[0].routed_to.as_deref(),
            Some("web_ui")
        );

        srv_handle.abort();
    }

    #[tokio::test]
    async fn live_transcript_overlays_active_call_and_falls_back_gracefully() {
        use crate::fish::FishSessionDetail;
        use fish_line_protocol::{CallDetail, CallStatus, CreateCallResponse, TranscriptTurn};
        use std::sync::atomic::Ordering;

        let h = setup_harness().await;

        // Purchase a US number and place a queued outbound call.
        let num_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/numbers")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"phone_number":"+14155550101"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(num_res.status(), StatusCode::CREATED);

        let create_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/calls")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"to_e164":"+18005550199","brief_markdown":"Confirm Friday reservation."}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(create_res.status(), StatusCode::CREATED);
        let created: CreateCallResponse = serde_json::from_slice(
            &axum::body::to_bytes(create_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();

        // Seed live Fish session detail with active status and 2 spoken turns.
        h.mock_fish.session_details.lock().unwrap().insert(
            created.fish_session_id.clone(),
            FishSessionDetail {
                session_id: created.fish_session_id.clone(),
                status: "active".into(),
                dial_status: Some("answered".into()),
                duration_ms: Some(12_000),
                summary: None,
                transcript: vec![
                    TranscriptTurn {
                        role: "user".into(),
                        text: "Hello, Pacific Roasters Coffee.".into(),
                        started_at: None,
                        ended_at: None,
                    },
                    TranscriptTurn {
                        role: "assistant".into(),
                        text: "Hi! Confirming Friday at 11 AM for Alice.".into(),
                        started_at: None,
                        ended_at: None,
                    },
                ],
            },
        );

        let detail_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/v1/calls/{}", created.call_id))
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(detail_res.status(), StatusCode::OK);
        let detail: CallDetail = serde_json::from_slice(
            &axum::body::to_bytes(detail_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(detail.summary.status, CallStatus::Active);
        assert_eq!(detail.summary.duration_ms, Some(12_000));
        assert_eq!(detail.transcript.len(), 2);
        assert_eq!(detail.transcript[0].text, "Hello, Pacific Roasters Coffee.");

        // Transient Fish API failure must NOT fail GET /api/v1/calls/{id}.
        h.mock_fish
            .fail_session_detail
            .store(true, Ordering::SeqCst);
        let fallback_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/v1/calls/{}", created.call_id))
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(fallback_res.status(), StatusCode::OK);
        let fallback: CallDetail = serde_json::from_slice(
            &axum::body::to_bytes(fallback_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(fallback.summary.status, CallStatus::Active);
    }

    #[tokio::test]
    async fn listen_call_returns_token_for_active_call_and_409_for_completed_call() {
        use fish_line_protocol::{CallListenResponse, CreateCallResponse};

        let h = setup_harness().await;

        let buy_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/numbers")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"phone_number":"+14155550177","label":"Listen Test"}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(buy_res.status(), StatusCode::CREATED);

        let create_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/calls")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"to_e164":"+14155550188","brief_markdown":"Confirm pickup time."}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(create_res.status(), StatusCode::CREATED);
        let created: CreateCallResponse = serde_json::from_slice(
            &axum::body::to_bytes(create_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();

        let listen_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri(format!("/api/v1/calls/{}/listen", created.call_id))
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(listen_res.status(), StatusCode::OK);
        let listen: CallListenResponse = serde_json::from_slice(
            &axum::body::to_bytes(listen_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(listen.call_id, created.call_id);
        assert_eq!(listen.session_id, created.fish_session_id);
        assert_eq!(listen.transport, "livekit");
        assert!(!listen.token.is_empty());
        assert!(listen.livekit_url.starts_with("wss://"));
        assert!(!listen.expires_at.is_empty());

        // Ending the call makes live listen return 409 Conflict.
        let end_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri(format!("/api/v1/calls/{}/end", created.call_id))
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(end_res.status(), StatusCode::NO_CONTENT);

        let ended_listen = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri(format!("/api/v1/calls/{}/listen", created.call_id))
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(ended_listen.status(), StatusCode::CONFLICT);
    }

    #[tokio::test]
    async fn ensure_user_agents_repatches_when_config_version_is_behind() {
        let h = setup_harness().await;
        let first = ensure_user_agents(&h.services, &h.user_id).await.unwrap();
        let initial_patches = h.mock_fish.patched_configs.lock().unwrap().len();
        assert_eq!(initial_patches, 3);

        // Simulate an older persisted config version; next ensure_user_agents must re-patch in place.
        sqlx::query("UPDATE users SET fish_agent_config_version = 1 WHERE id = $1")
            .bind(&h.user_id)
            .execute(h.services.db.pool())
            .await
            .unwrap();

        let upgraded = ensure_user_agents(&h.services, &h.user_id).await.unwrap();
        assert_eq!(upgraded.inbound_agent_id, first.inbound_agent_id);
        assert_eq!(upgraded.outbound_agent_id, first.outbound_agent_id);
        assert_eq!(upgraded.onboarding_agent_id, first.onboarding_agent_id);
        assert_eq!(h.mock_fish.created_agents.lock().unwrap().len(), 3);
        assert_eq!(h.mock_fish.patched_configs.lock().unwrap().len(), 6);

        // Subsequent call at current version does not re-patch again.
        ensure_user_agents(&h.services, &h.user_id).await.unwrap();
        assert_eq!(h.mock_fish.patched_configs.lock().unwrap().len(), 6);
    }

    #[tokio::test]
    async fn live_overlay_persists_dial_failed_status() {
        use crate::fish::FishSessionDetail;
        use fish_line_protocol::{CallDetail, CallStatus, CreateCallResponse};

        let h = setup_harness().await;
        let buy_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/numbers")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"phone_number":"+14155550166","label":"DialFail Test"}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(buy_res.status(), StatusCode::CREATED);

        let create_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/calls")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"to_e164":"+14155550155","brief_markdown":"Dial failure test."}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        let created: CreateCallResponse = serde_json::from_slice(
            &axum::body::to_bytes(create_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();

        h.mock_fish.session_details.lock().unwrap().insert(
            created.fish_session_id.clone(),
            FishSessionDetail {
                session_id: created.fish_session_id.clone(),
                status: "completed".into(),
                dial_status: Some("no_answer".into()),
                duration_ms: Some(0),
                summary: None,
                transcript: vec![],
            },
        );

        let detail_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/v1/calls/{}", created.call_id))
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let detail: CallDetail = serde_json::from_slice(
            &axum::body::to_bytes(detail_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(detail.summary.status, CallStatus::Failed);

        let stored_status: String = sqlx::query_scalar("SELECT status FROM calls WHERE id = $1")
            .bind(&created.call_id)
            .fetch_one(h.services.db.pool())
            .await
            .unwrap();
        assert_eq!(stored_status, "failed");
    }

    #[tokio::test]
    async fn recording_track_proxy_supports_full_and_range_requests() {
        use fish_line_protocol::{CallRecordingResponse, OnboardingStartResponse};

        let h = setup_harness().await;

        // Create a web_dial_in onboarding call so a call row with fish_session_id exists.
        let start_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"mode":"web_dial_in","language":"en"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(start_res.status(), StatusCode::CREATED);
        let started: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(start_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        let call_id: String = sqlx::query_scalar("SELECT id FROM calls WHERE fish_session_id = $1")
            .bind(started.fish_session_id.as_deref().unwrap())
            .fetch_one(h.services.db.pool())
            .await
            .unwrap();

        // Recording metadata rewrites upstream storage URLs to our authenticated track proxy.
        let rec_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/v1/calls/{call_id}/recording"))
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(rec_res.status(), StatusCode::OK);
        let rec: CallRecordingResponse = serde_json::from_slice(
            &axum::body::to_bytes(rec_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(rec.tracks.len(), 2);
        // Original signed download URL stays intact for CLI users.
        assert_eq!(
            rec.tracks[0].url.as_deref(),
            Some("https://mock.storage.local/agent.wav")
        );
        // Browser uses the authenticated CORS/Range proxy_url.
        let track0_proxy = rec.tracks[0].proxy_url.as_deref().unwrap();
        assert!(
            track0_proxy.ends_with(&format!("/api/v1/calls/{call_id}/recording/tracks/0")),
            "expected proxied track URL, got {track0_proxy}"
        );
        assert!(!track0_proxy.contains("/api/api/"));

        // Unauthenticated track fetch is rejected.
        let unauth_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/v1/calls/{call_id}/recording/tracks/0"))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(unauth_res.status(), StatusCode::UNAUTHORIZED);

        // Full authenticated track fetch returns audio/wav with Accept-Ranges: bytes.
        let full_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/v1/calls/{call_id}/recording/tracks/0"))
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(full_res.status(), StatusCode::OK);
        assert_eq!(
            full_res.headers().get(header::CONTENT_TYPE).unwrap(),
            "audio/wav"
        );
        assert_eq!(
            full_res.headers().get(header::ACCEPT_RANGES).unwrap(),
            "bytes"
        );
        let full_bytes = axum::body::to_bytes(full_res.into_body(), 1024 * 1024)
            .await
            .unwrap();
        assert!(full_bytes.starts_with(b"RIFF"));
        let total_len = full_bytes.len();

        // Single byte range returns 206 Partial Content with exact Content-Range.
        let range_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/v1/calls/{call_id}/recording/tracks/0"))
                    .header("authorization", "Bearer admin_secret_tok")
                    .header(header::RANGE, "bytes=0-43")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(range_res.status(), StatusCode::PARTIAL_CONTENT);
        assert_eq!(
            range_res.headers().get(header::CONTENT_RANGE).unwrap(),
            &format!("bytes 0-43/{total_len}")
        );
        let range_bytes = axum::body::to_bytes(range_res.into_body(), 64 * 1024)
            .await
            .unwrap();
        assert_eq!(range_bytes.len(), 44);
        assert_eq!(&range_bytes[..], &full_bytes[..44]);

        // Unsatisfiable range returns 416.
        let bad_range_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/v1/calls/{call_id}/recording/tracks/0"))
                    .header("authorization", "Bearer admin_secret_tok")
                    .header(header::RANGE, format!("bytes={}-", total_len + 100))
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(bad_range_res.status(), StatusCode::RANGE_NOT_SATISFIABLE);

        // Out-of-bounds track index returns 404.
        let missing_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri(format!("/api/v1/calls/{call_id}/recording/tracks/99"))
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(missing_res.status(), StatusCode::NOT_FOUND);
    }

    #[tokio::test]
    async fn onboarding_ai_calls_user_auto_provisions_us_number() {
        use fish_line_protocol::{OnboardingStartResponse, PhoneNumber};

        let h = setup_harness().await;

        // User starts with 0 numbers and no global ONBOARDING_FROM_NUMBER_ID.
        let before: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM phone_numbers WHERE user_id = $1")
                .bind(&h.user_id)
                .fetch_one(h.services.db.pool())
                .await
                .unwrap();
        assert_eq!(before, 0);

        let res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"mode":"ai_calls_user","phone_e164":"+14155550199","language":"en"}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::CREATED);
        let started: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert!(started.fish_session_id.is_some());
        let provisioned = started
            .provisioned_number_e164
            .as_deref()
            .expect("should report newly auto-provisioned US number");
        assert!(
            provisioned.starts_with("+1415"),
            "expected preferred area code 415, got {provisioned}"
        );

        // The provisioned number is persisted on the account and bound as active.
        let list_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri("/api/v1/numbers")
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let numbers: Vec<PhoneNumber> = serde_json::from_slice(
            &axum::body::to_bytes(list_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(numbers.len(), 1);
        assert_eq!(numbers[0].e164, provisioned);

        // A second ai_calls_user call reuses the existing number without buying a duplicate.
        let res2 = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"mode":"ai_calls_user","phone_e164":"+14155550199","language":"en"}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res2.status(), StatusCode::CREATED);
        let started2: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(res2.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(started2.provisioned_number_e164, None);
        let after: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM phone_numbers WHERE user_id = $1")
                .bind(&h.user_id)
                .fetch_one(h.services.db.pool())
                .await
                .unwrap();
        assert_eq!(after, 1);
    }

    #[tokio::test]
    async fn onboarding_auto_provision_stops_on_ambiguous_error_and_retries_conflict() {
        use fish_line_protocol::OnboardingStartResponse;
        use std::sync::atomic::Ordering;

        let h = setup_harness().await;

        // 1) Ambiguous upstream timeout must NOT retry candidate #2 (prevents buying multiple numbers).
        h.mock_fish.purchase_failure_mode.store(2, Ordering::SeqCst);
        let timeout_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"mode":"ai_calls_user","phone_e164":"+14155550199","language":"en"}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(timeout_res.status(), StatusCode::BAD_GATEWAY);
        assert_eq!(
            h.mock_fish.purchased_numbers.lock().unwrap().len(),
            1,
            "ambiguous upstream failure must not attempt a second purchase"
        );
        let count_after_timeout: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM phone_numbers WHERE user_id = $1")
                .bind(&h.user_id)
                .fetch_one(h.services.db.pool())
                .await
                .unwrap();
        assert_eq!(count_after_timeout, 0);

        // 2) Definite 409 Conflict on candidate #1 safely retries candidate #2 and succeeds.
        h.mock_fish.purchased_numbers.lock().unwrap().clear();
        h.mock_fish.purchase_failure_mode.store(1, Ordering::SeqCst);
        let ok_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"mode":"ai_calls_user","phone_e164":"+14155550199","language":"en"}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(ok_res.status(), StatusCode::CREATED);
        let started: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(ok_res.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(
            started.provisioned_number_e164.as_deref(),
            Some("+14155550102")
        );
        assert_eq!(
            h.mock_fish.purchased_numbers.lock().unwrap().as_slice(),
            &["+14155550101", "+14155550102"]
        );
    }

    #[tokio::test]
    async fn onboarding_auto_provision_releases_lock_when_request_is_dropped() {
        use std::sync::atomic::Ordering;

        let h = setup_harness().await;
        // Slow down purchase so we can drop the in-flight request while holding the advisory lock.
        h.mock_fish.purchase_delay_ms.store(600, Ordering::SeqCst);

        let app_clone = h.app.clone();
        let req_fut = app_clone.oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/onboarding/start")
                .header("authorization", "Bearer admin_secret_tok")
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"mode":"ai_calls_user","phone_e164":"+14155550199","language":"en"}"#,
                ))
                .unwrap(),
        );
        // Drop the handler future mid-purchase (simulates client disconnect / proxy timeout).
        let timed = tokio::time::timeout(std::time::Duration::from_millis(120), req_fut).await;
        assert!(
            timed.is_err(),
            "expected request to be dropped mid-purchase"
        );

        // Follow-up request waits for the detached purchase task to finish recording the number,
        // reuses that persisted number instead of buying a second one, and leaves zero locks held.
        let follow_up = tokio::time::timeout(
            std::time::Duration::from_secs(3),
            h.app.clone().oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"mode":"ai_calls_user","phone_e164":"+14155550199","language":"en"}"#,
                    ))
                    .unwrap(),
            ),
        )
        .await
        .expect("follow-up request must not hang on leaked advisory lock")
        .unwrap();
        assert_eq!(follow_up.status(), StatusCode::CREATED);

        let held_locks: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM pg_locks \
             WHERE locktype = 'advisory' \
               AND granted \
               AND database = (SELECT oid FROM pg_database WHERE datname = current_database())",
        )
        .fetch_one(h.services.db.pool())
        .await
        .unwrap();
        assert_eq!(held_locks, 0, "dropped request must not leak advisory lock");
        assert_eq!(
            h.mock_fish.purchased_numbers.lock().unwrap().len(),
            1,
            "dropped request's purchase must be recorded so retry never buys a second number"
        );
        let stored_numbers: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM phone_numbers WHERE user_id = $1 AND status = 'active'",
        )
        .bind(&h.user_id)
        .fetch_one(h.services.db.pool())
        .await
        .unwrap();
        assert_eq!(stored_numbers, 1);
    }

    #[tokio::test]
    async fn provisioner_enables_phone_line_noise_bed_and_roleplay_prompt_across_agents() {
        use crate::provisioner::{
            AGENT_TTS_MODEL, CURRENT_AGENT_CONFIG_VERSION, DEFAULT_ASSISTANT_VOICE_ID,
            ensure_user_agents,
        };

        let h = setup_harness().await;
        let agents = ensure_user_agents(&h.services, &h.user_id).await.unwrap();
        let patches = h.mock_fish.patched_configs.lock().unwrap().clone();
        assert_eq!(patches.len(), 3);

        for (agent_id, cfg) in &patches {
            assert_eq!(
                cfg["voice"]["background_sound"]["preset"], "phone_line",
                "agent {agent_id} should enable phone_line noise bed"
            );
            assert_eq!(
                cfg["voice"]["background_sound"]["volume"], 0.12,
                "agent {agent_id} should set subtle 0.12 noise bed volume"
            );
        }

        for agent_id in [&agents.inbound_agent_id, &agents.outbound_agent_id] {
            let cfg = patches
                .iter()
                .find(|(id, _)| id == agent_id)
                .map(|(_, cfg)| cfg)
                .expect("inbound/outbound agent patch");
            assert_eq!(cfg["voice"]["engine"], "fish_tts");
            assert_eq!(cfg["voice"]["tts_model"], AGENT_TTS_MODEL);
            assert_eq!(cfg["voice"]["voice_id"], DEFAULT_ASSISTANT_VOICE_ID);
            assert_eq!(cfg["voice"]["expressive"], true);
        }

        let onboarding_patch = patches
            .iter()
            .find(|(id, _)| id == &agents.onboarding_agent_id)
            .map(|(_, cfg)| cfg)
            .expect("onboarding agent patch");
        assert_eq!(onboarding_patch["voice"]["engine"], "live3");
        let prompt = onboarding_patch["prompt"]["system_prompt"]
            .as_str()
            .expect("onboarding system prompt");
        assert!(prompt.contains("Mock Food Ordering"));
        assert!(prompt.contains("Mock Flight Booking"));
        assert!(prompt.contains("20+ seconds"));
        assert!(prompt.contains("has_phone_number"));
        assert!(prompt.contains("claim_phone_number"));
        assert!(prompt.contains("Is there anything else I can help you with"));

        let tool_ids = onboarding_patch["tools"]["tool_ids"]
            .as_array()
            .expect("onboarding tool_ids array");
        assert_eq!(
            tool_ids.len(),
            2,
            "onboarding agent should attach both save_onboarding_profile and claim_phone_number tools"
        );

        let stored_ver: i32 =
            sqlx::query_scalar("SELECT fish_agent_config_version FROM users WHERE id = $1")
                .bind(&h.user_id)
                .fetch_one(h.services.db.pool())
                .await
                .unwrap();
        assert_eq!(stored_ver, CURRENT_AGENT_CONFIG_VERSION);
        const { assert!(CURRENT_AGENT_CONFIG_VERSION >= 5) };
    }

    #[tokio::test]
    async fn onboarding_ai_calls_user_waits_for_caller_while_web_dial_in_greets_immediately() {
        let h = setup_harness().await;

        let phone_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"mode":"ai_calls_user","phone_e164":"+14155550199","language":"en"}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(phone_res.status(), StatusCode::CREATED);

        let web_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"mode":"web_dial_in","language":"en"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(web_res.status(), StatusCode::CREATED);

        let phone_calls = h.mock_fish.phone_calls.lock().unwrap().clone();
        assert_eq!(phone_calls.len(), 1);
        assert_eq!(
            phone_calls[0]
                .overrides
                .as_ref()
                .and_then(|o| o.first_message_start.as_deref()),
            Some("wait_for_caller")
        );

        let web_sessions = h.mock_fish.web_sessions.lock().unwrap().clone();
        assert_eq!(web_sessions.len(), 1);
        assert_eq!(
            web_sessions[0]
                .overrides
                .as_ref()
                .and_then(|o| o.first_message_start.as_deref()),
            None
        );
    }

    #[tokio::test]
    async fn abandoned_onboarding_call_does_not_complete_user_while_explicit_opt_out_does() {
        use fish_line_protocol::OnboardingStartResponse;

        let h = setup_harness().await;

        // 1) Abandoned onboarding call (save_onboarding_profile never called):
        //    users.onboarding_status must NOT become `completed`, and session records failure.
        let start1 = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"mode":"web_dial_in","language":"en"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(start1.status(), StatusCode::CREATED);
        let s1: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(start1.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();

        let post1 = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/post-call")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "event": "call.analyzed",
                            "session": {
                                "session_id": s1.fish_session_id.as_deref().unwrap(),
                                "status": "completed",
                                "metadata": { "onboarding_id": s1.onboarding_id }
                            }
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(post1.status(), StatusCode::OK);

        let user_status_after_abandon: String =
            sqlx::query_scalar("SELECT onboarding_status FROM users WHERE id = $1")
                .bind(&h.user_id)
                .fetch_one(h.services.db.pool())
                .await
                .unwrap();
        assert_ne!(
            user_status_after_abandon, "completed",
            "abandoned call without consent answer must not mark onboarding completed"
        );
        let (clone_status, err_msg): (String, Option<String>) = sqlx::query_as(
            "SELECT voice_clone_status, error_message FROM onboarding_sessions WHERE id = $1",
        )
        .bind(&s1.onboarding_id)
        .fetch_one(h.services.db.pool())
        .await
        .unwrap();
        assert_eq!(clone_status, "failed");
        assert!(err_msg.is_some());

        // 2) Explicit opt-out (`save_onboarding_profile` called with `voice_clone_consent: false`):
        //    `call.analyzed` DOES mark `users.onboarding_status = 'completed'`.
        let start2 = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"mode":"web_dial_in","language":"en"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(start2.status(), StatusCode::CREATED);
        let s2: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(start2.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();

        let tool_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/onboarding-tool")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "session_id": s2.fish_session_id.as_deref().unwrap(),
                            "preferred_name": "Jordan",
                            "voice_clone_consent": false
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(tool_res.status(), StatusCode::OK);

        let post2 = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/post-call")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "event": "call.analyzed",
                            "session": {
                                "session_id": s2.fish_session_id.as_deref().unwrap(),
                                "status": "completed",
                                "metadata": { "onboarding_id": s2.onboarding_id }
                            }
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(post2.status(), StatusCode::OK);

        let user_status_after_opt_out: String =
            sqlx::query_scalar("SELECT onboarding_status FROM users WHERE id = $1")
                .bind(&h.user_id)
                .fetch_one(h.services.db.pool())
                .await
                .unwrap();
        assert_eq!(user_status_after_opt_out, "completed");
    }

    #[tokio::test]
    async fn post_call_onboarding_rejects_short_voiced_clip_and_preserves_existing_voice() {
        use crate::fish::minimal_voiced_wav;
        use fish_line_protocol::OnboardingStartResponse;

        let h = setup_harness().await;

        // Seed an existing cloned voice to confirm a dropped short call cannot overwrite/delete it.
        sqlx::query("UPDATE users SET default_voice_id = 'voice_existing_good' WHERE id = $1")
            .bind(&h.user_id)
            .execute(h.services.db.pool())
            .await
            .unwrap();

        // Simulate a caller who gave consent and hung up after only 1.5s of speech.
        *h.mock_fish.mock_recording_bytes.lock().unwrap() = Some(minimal_voiced_wav(24_000, 1_500));

        let start = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"mode":"web_dial_in","language":"en"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(start.status(), StatusCode::CREATED);
        let started: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(start.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();

        let tool_res = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/onboarding-tool")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "session_id": started.fish_session_id.as_deref().unwrap(),
                            "preferred_name": "Alex",
                            "voice_clone_consent": true
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(tool_res.status(), StatusCode::OK);

        let post = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/post-call")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "event": "call.analyzed",
                            "session": {
                                "session_id": started.fish_session_id.as_deref().unwrap(),
                                "status": "completed",
                                "metadata": { "onboarding_id": started.onboarding_id }
                            }
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(post.status(), StatusCode::OK);

        // Wait briefly for the spawned post-call task to evaluate voiced duration and mark failed.
        let mut status = String::new();
        let mut err_msg: Option<String> = None;
        for _ in 0..40 {
            let row: (String, Option<String>) = sqlx::query_as(
                "SELECT voice_clone_status, error_message FROM onboarding_sessions WHERE id = $1",
            )
            .bind(&started.onboarding_id)
            .fetch_one(h.services.db.pool())
            .await
            .unwrap();
            status = row.0;
            err_msg = row.1;
            if status == "failed" {
                break;
            }
            tokio::time::sleep(std::time::Duration::from_millis(25)).await;
        }
        assert_eq!(status, "failed");
        assert!(
            err_msg
                .as_deref()
                .is_some_and(|m| m.contains("Not enough speech") && !m.starts_with("bad request:")),
            "expected clean insufficient speech message, got {err_msg:?}"
        );

        // No voice clone was created, and the existing voice was neither replaced nor deleted.
        assert!(h.mock_fish.cloned_voices.lock().unwrap().is_empty());
        assert!(h.mock_fish.deleted_voices.lock().unwrap().is_empty());
        let (stored_voice, stored_onboarding): (Option<String>, String) =
            sqlx::query_as("SELECT default_voice_id, onboarding_status FROM users WHERE id = $1")
                .bind(&h.user_id)
                .fetch_one(h.services.db.pool())
                .await
                .unwrap();
        assert_eq!(stored_voice.as_deref(), Some("voice_existing_good"));
        assert_ne!(stored_onboarding, "completed");
    }

    #[tokio::test]
    async fn onboarding_dynamic_variables_reflect_shared_line_existing_number_and_caller_area() {
        let mut h = setup_harness().await;
        // Enable a shared setup line so `ai_calls_user` dials from it without pre-buying a user number.
        let mut cfg = h.services.config.clone();
        cfg.onboarding_from_number_id = Some("pn_shared_setup".into());
        let services = Arc::new(AppServices {
            config: cfg,
            ..(*h.services).clone()
        });
        h.app = build_router(services.clone());
        h.services = services;

        // 1) User owns no phone number yet: ai_calls_user dials from shared line and passes
        //    has_phone_number=false + caller_area_code="240".
        let res1 = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(
                        r#"{"mode":"ai_calls_user","phone_e164":"+12405550193","language":"en"}"#,
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res1.status(), StatusCode::CREATED);
        assert!(
            h.mock_fish.purchased_numbers.lock().unwrap().is_empty(),
            "shared onboarding line must not auto-purchase a number before the call"
        );

        let calls = h.mock_fish.phone_calls.lock().unwrap().clone();
        assert_eq!(calls.len(), 1);
        assert_eq!(calls[0].phone_number_id, "pn_shared_setup");
        let vars1 = calls[0].dynamic_variables.as_ref().unwrap();
        assert_eq!(vars1["has_phone_number"], serde_json::json!(false));
        assert_eq!(vars1["existing_phone_number"], serde_json::json!(""));
        assert_eq!(vars1["caller_area_code"], serde_json::json!("240"));

        // 2) Once the user owns an active number, web_dial_in passes has_phone_number=true
        //    so the agent skips area-code selection.
        sqlx::query(
            "INSERT INTO phone_numbers (id, user_id, fish_phone_number_id, e164, country_code, area_code, status) \
             VALUES ('num_existing_1', $1, 'pn_fish_650', '+16505550162', 'US', '650', 'active')",
        )
        .bind(&h.user_id)
        .execute(h.services.db.pool())
        .await
        .unwrap();

        let res2 = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"mode":"web_dial_in","language":"en"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res2.status(), StatusCode::CREATED);

        let web_sessions = h.mock_fish.web_sessions.lock().unwrap().clone();
        assert_eq!(web_sessions.len(), 1);
        let vars2 = web_sessions[0].dynamic_variables.as_ref().unwrap();
        assert_eq!(vars2["has_phone_number"], serde_json::json!(true));
        assert_eq!(
            vars2["existing_phone_number"],
            serde_json::json!("650-555-0162")
        );
        assert_eq!(vars2["caller_area_code"], serde_json::json!("240"));
    }

    #[tokio::test]
    async fn onboarding_number_tool_claims_area_code_is_idempotent_and_handles_unavailable_area() {
        use fish_line_protocol::{OnboardingSseEvent, OnboardingStartResponse};

        let h = setup_harness().await;
        h.mock_fish
            .unavailable_area_codes
            .lock()
            .unwrap()
            .push("999".into());

        let start = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"mode":"web_dial_in","language":"en"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(start.status(), StatusCode::CREATED);
        let started: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(start.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        let fish_sid = started.fish_session_id.as_deref().unwrap();
        let mut rx = h
            .services
            .onboarding_events
            .subscribe(&started.onboarding_id);

        // 1) Unavailable area code returns area_unavailable without buying anything.
        let unavail = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/onboarding-number-tool")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "session_id": fish_sid,
                            "area_code": "999",
                            "allow_fallback_area": false
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(unavail.status(), StatusCode::OK);
        let unavail_body: serde_json::Value = serde_json::from_slice(
            &axum::body::to_bytes(unavail.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(unavail_body["ok"], false);
        assert_eq!(unavail_body["status"], "area_unavailable");
        assert!(h.mock_fish.purchased_numbers.lock().unwrap().is_empty());

        // 2) Non-digit city name returns invalid_area_code with guidance.
        let invalid = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/onboarding-number-tool")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "session_id": fish_sid,
                            "area_code": "San Francisco"
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(invalid.status(), StatusCode::OK);
        let invalid_body: serde_json::Value = serde_json::from_slice(
            &axum::body::to_bytes(invalid.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(invalid_body["ok"], false);
        assert_eq!(invalid_body["status"], "invalid_area_code");

        // 3) Valid 240 area code provisions +12405550101 and broadcasts SSE ProfileUpdated.
        let claimed = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/onboarding-number-tool")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "session_id": fish_sid,
                            "area_code": "240",
                            "allow_fallback_area": "{{allow_fallback_area}}"
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(claimed.status(), StatusCode::OK);
        let claimed_body: serde_json::Value = serde_json::from_slice(
            &axum::body::to_bytes(claimed.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(claimed_body["ok"], true);
        assert_eq!(claimed_body["status"], "provisioned");
        assert_eq!(claimed_body["phone_number"], "+12405550101");
        assert_eq!(claimed_body["spoken_number"], "240-555-0101");
        assert_eq!(h.mock_fish.purchased_numbers.lock().unwrap().len(), 1);

        let ev = rx.try_recv().expect("expected SSE ProfileUpdated event");
        match ev {
            OnboardingSseEvent::ProfileUpdated { fields, .. } => {
                assert_eq!(fields, vec!["phone_number".to_string()]);
            }
            other => panic!("expected ProfileUpdated, got {other:?}"),
        }

        // 4) Second call is idempotent: returns already_owned without purchasing a second number.
        let second = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/onboarding-number-tool")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "session_id": fish_sid,
                            "area_code": "415"
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(second.status(), StatusCode::OK);
        let second_body: serde_json::Value = serde_json::from_slice(
            &axum::body::to_bytes(second.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(second_body["ok"], true);
        assert_eq!(second_body["already_owned"], true);
        assert_eq!(second_body["phone_number"], "+12405550101");
        assert_eq!(h.mock_fish.purchased_numbers.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn onboarding_number_tool_persists_number_when_request_is_dropped_mid_purchase() {
        use fish_line_protocol::OnboardingStartResponse;
        use std::sync::atomic::Ordering;

        let h = setup_harness().await;
        let start = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"mode":"web_dial_in","language":"en"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(start.status(), StatusCode::CREATED);
        let started: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(start.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        let fish_sid = started.fish_session_id.as_deref().unwrap();

        // Slow down upstream purchase so we can drop the first webhook call mid-flight.
        h.mock_fish.purchase_delay_ms.store(500, Ordering::SeqCst);

        let dropped_fut = h.app.clone().oneshot(
            Request::builder()
                .method("POST")
                .uri("/webhooks/fish/onboarding-number-tool")
                .header("content-type", "application/json")
                .header("x-webhook-token", "whsec_test")
                .body(Body::from(
                    serde_json::to_vec(&serde_json::json!({
                        "session_id": fish_sid,
                        "area_code": "240",
                        "allow_fallback_area": false
                    }))
                    .unwrap(),
                ))
                .unwrap(),
        );
        let timed = tokio::time::timeout(std::time::Duration::from_millis(120), dropped_fut).await;
        assert!(
            timed.is_err(),
            "expected tool call to be dropped mid-purchase"
        );

        // Retry after timeout: waits on the advisory lock until the detached purchase task inserts
        // the row, then returns already_owned without purchasing a second number.
        let retry = tokio::time::timeout(
            std::time::Duration::from_secs(3),
            h.app.clone().oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/webhooks/fish/onboarding-number-tool")
                    .header("content-type", "application/json")
                    .header("x-webhook-token", "whsec_test")
                    .body(Body::from(
                        serde_json::to_vec(&serde_json::json!({
                            "session_id": fish_sid,
                            "area_code": "240",
                            "allow_fallback_area": false
                        }))
                        .unwrap(),
                    ))
                    .unwrap(),
            ),
        )
        .await
        .expect("retry must not hang")
        .unwrap();
        assert_eq!(retry.status(), StatusCode::OK);
        let retry_body: serde_json::Value = serde_json::from_slice(
            &axum::body::to_bytes(retry.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(retry_body["ok"], true);
        assert_eq!(retry_body["already_owned"], true);
        assert_eq!(retry_body["phone_number"], "+12405550101");

        // Exactly 1 upstream purchase, 1 stored DB row, and 0 lingering advisory locks.
        assert_eq!(h.mock_fish.purchased_numbers.lock().unwrap().len(), 1);
        let stored_numbers: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM phone_numbers WHERE user_id = $1 AND status = 'active'",
        )
        .bind(&h.user_id)
        .fetch_one(h.services.db.pool())
        .await
        .unwrap();
        assert_eq!(stored_numbers, 1);

        let held_locks: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM pg_locks \
             WHERE locktype = 'advisory' \
               AND granted \
               AND database = (SELECT oid FROM pg_database WHERE datname = current_database())",
        )
        .fetch_one(h.services.db.pool())
        .await
        .unwrap();
        assert_eq!(held_locks, 0);
    }

    #[tokio::test]
    async fn onboarding_latest_resumes_active_pending_or_failed_and_hides_finished_sessions() {
        use fish_line_protocol::{
            OnboardingSessionStatus, OnboardingStartResponse, VoiceCloneStatus,
        };

        let h = setup_harness().await;

        // 1) No onboarding session yet -> 404.
        let empty = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri("/api/v1/onboarding/latest")
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(empty.status(), StatusCode::NOT_FOUND);

        // 2) Fresh session (`none`) -> 200.
        let start = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/onboarding/start")
                    .header("authorization", "Bearer admin_secret_tok")
                    .header("content-type", "application/json")
                    .body(Body::from(r#"{"mode":"web_dial_in","language":"en"}"#))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(start.status(), StatusCode::CREATED);
        let started: OnboardingStartResponse = serde_json::from_slice(
            &axum::body::to_bytes(start.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();

        let active = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri("/api/v1/onboarding/latest")
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(active.status(), StatusCode::OK);
        let active_body: OnboardingSessionStatus = serde_json::from_slice(
            &axum::body::to_bytes(active.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(active_body.onboarding_id, started.onboarding_id);
        assert_eq!(active_body.voice_clone_status, VoiceCloneStatus::None);

        // 3) Failed session -> 200 with error_message so the UI displays the failure alert.
        sqlx::query(
            "UPDATE onboarding_sessions \
             SET voice_clone_status = 'failed', error_message = 'Not enough speech' \
             WHERE id = $1",
        )
        .bind(&started.onboarding_id)
        .execute(h.services.db.pool())
        .await
        .unwrap();

        let failed = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri("/api/v1/onboarding/latest")
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(failed.status(), StatusCode::OK);
        let failed_body: OnboardingSessionStatus = serde_json::from_slice(
            &axum::body::to_bytes(failed.into_body(), 64 * 1024)
                .await
                .unwrap(),
        )
        .unwrap();
        assert_eq!(failed_body.voice_clone_status, VoiceCloneStatus::Failed);
        assert_eq!(
            failed_body.error_message.as_deref(),
            Some("Not enough speech")
        );

        // 4) Ready with samples -> 404 (setup is completely done).
        sqlx::query(
            "UPDATE onboarding_sessions \
             SET voice_clone_status = 'ready', sample_en_key = 'en.mp3', error_message = NULL \
             WHERE id = $1",
        )
        .bind(&started.onboarding_id)
        .execute(h.services.db.pool())
        .await
        .unwrap();

        let done = h
            .app
            .clone()
            .oneshot(
                Request::builder()
                    .method("GET")
                    .uri("/api/v1/onboarding/latest")
                    .header("authorization", "Bearer admin_secret_tok")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(done.status(), StatusCode::NOT_FOUND);
    }
}

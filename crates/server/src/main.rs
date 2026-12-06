mod web_host;

use anyhow::Context;
use chrono::Utc;
use fish_line_core::{
    AppServices, CoreConfig, Db, HttpFishApi, OnboardingEventHub, ProfileCipher, build_router,
    defaults::{
        InMemoryConsultBus, LocalAuthProvider, LocalFsStorage, NoopQuotaGuard, StaticApiKeyProvider,
    },
};
use std::{net::SocketAddr, path::PathBuf, sync::Arc};
use tracing_subscriber::{EnvFilter, fmt};
use uuid::Uuid;
use web_host::{WebHostMode, attach_web_host, derive_endpoint_bases};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("info,fish_line_core=debug,fish_line_server=debug"));
    fmt().with_env_filter(filter).init();

    let bind_addr: SocketAddr = std::env::var("BIND_ADDR")
        .unwrap_or_else(|_| "0.0.0.0:8787".into())
        .parse()
        .context("invalid BIND_ADDR")?;

    let data_dir = PathBuf::from(std::env::var("DATA_DIR").unwrap_or_else(|_| "./data".into()));
    tokio::fs::create_dir_all(&data_dir).await?;

    let database_url = std::env::var("DATABASE_URL")
        .unwrap_or_else(|_| "postgres://postgres:postgres@127.0.0.1:5432/fish_line".into());
    let db = Db::connect(&database_url)
        .await
        .context("failed to initialize postgres database")?;

    let owner_email =
        std::env::var("FISH_LINE_OWNER_EMAIL").unwrap_or_else(|_| "owner@fish-line.local".into());
    let owner_user_id = ensure_default_owner(&db, &owner_email).await?;

    let mut config = CoreConfig::self_host_default();
    if let Ok(v) = std::env::var("FISH_LINE_ENDPOINT_URL")
        && !v.trim().is_empty()
    {
        let (public_base, web_base) = derive_endpoint_bases(&v);
        config.public_base_url = public_base;
        config.web_base_url = web_base.clone();
        if !config.allowed_origins.contains(&web_base) {
            config.allowed_origins.push(web_base);
        }
    }
    if let Ok(v) = std::env::var("PUBLIC_BASE_URL")
        && !v.trim().is_empty()
    {
        config.public_base_url = v;
    }
    if let Ok(v) = std::env::var("WEB_BASE_URL")
        && !v.trim().is_empty()
    {
        config.web_base_url = v;
    }
    if let Ok(v) = std::env::var("ALLOWED_ORIGINS")
        && !v.trim().is_empty()
    {
        config.allowed_origins = v
            .split(',')
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from)
            .collect();
    }
    if let Ok(v) = std::env::var("FISH_API_BASE_URL")
        && !v.trim().is_empty()
    {
        config.fish_api_base_url = v;
    }
    let allow_insecure_dev = std::env::var("FISH_LINE_ALLOW_INSECURE_DEV")
        .map(|v| matches!(v.trim(), "1" | "true" | "TRUE" | "yes"))
        .unwrap_or(false);

    config.fish_webhook_secret = require_secret(
        "FISH_WEBHOOK_SECRET",
        allow_insecure_dev,
        "dev-insecure-webhook-secret",
    )?;
    let profile_key = require_secret(
        "FISH_LINE_PROFILE_KEY",
        allow_insecure_dev,
        "dev-insecure-profile-key",
    )?;
    let admin_token = require_secret(
        "FISH_LINE_ADMIN_TOKEN",
        allow_insecure_dev,
        "dev-insecure-admin-token",
    )?;

    config.onboarding_from_number_id = std::env::var("ONBOARDING_FROM_NUMBER_ID")
        .ok()
        .filter(|s| !s.trim().is_empty());
    config.onboarding_dial_in_e164 = std::env::var("ONBOARDING_DIAL_IN_E164")
        .ok()
        .filter(|s| !s.trim().is_empty());

    let fish_api_key = std::env::var("FISH_API_KEY").unwrap_or_default();

    let services = Arc::new(AppServices {
        fish: Arc::new(HttpFishApi::new()),
        auth: Arc::new(LocalAuthProvider::new(
            db.clone(),
            Some(admin_token),
            owner_user_id,
            owner_email,
        )),
        fish_creds: Arc::new(StaticApiKeyProvider::new(
            fish_api_key,
            config.fish_api_base_url.clone(),
        )),
        consult_bus: Arc::new(InMemoryConsultBus::new()),
        onboarding_events: Arc::new(OnboardingEventHub::new()),
        sample_storage: Arc::new(LocalFsStorage::new(data_dir.join("samples"))),
        quota: Arc::new(NoopQuotaGuard),
        cipher: ProfileCipher::from_env_str(&profile_key),
        config,
        db,
    });

    let web_mode = WebHostMode::from_env()?;
    let app = attach_web_host(build_router(services), web_mode);
    let listener = tokio::net::TcpListener::bind(bind_addr).await?;
    tracing::info!(%bind_addr, "fish-line-server (self-host) listening");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    Ok(())
}

fn require_secret(
    name: &str,
    allow_insecure_dev: bool,
    dev_fallback: &str,
) -> anyhow::Result<String> {
    if let Ok(v) = std::env::var(name)
        && !v.trim().is_empty()
    {
        return Ok(v);
    }
    if allow_insecure_dev {
        tracing::warn!(env = name, "using insecure dev fallback secret");
        return Ok(dev_fallback.to_string());
    }
    anyhow::bail!(
        "{name} must be set (or set FISH_LINE_ALLOW_INSECURE_DEV=1 for local development only)"
    )
}

async fn ensure_default_owner(db: &Db, email: &str) -> anyhow::Result<String> {
    if let Some((id,)) = sqlx::query_as::<_, (String,)>(
        "SELECT id FROM users WHERE fish_user_id = 'self-host-owner'",
    )
    .fetch_optional(db.pool())
    .await?
    {
        return Ok(id);
    }

    let id = Uuid::now_v7().to_string();
    let now = Utc::now();
    sqlx::query(
        "INSERT INTO users (id, fish_user_id, email, display_name, created_at, updated_at) \
         VALUES ($1, 'self-host-owner', $2, 'Owner', $3, $4)",
    )
    .bind(&id)
    .bind(email)
    .bind(now)
    .bind(now)
    .execute(db.pool())
    .await?;
    Ok(id)
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut sig) =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            sig.recv().await;
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("shutdown signal received");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn require_secret_fails_when_unset_without_dev_flag() {
        let missing_key = "FISH_LINE_NONEXISTENT_SECRET_TEST_12345";
        assert!(require_secret(missing_key, false, "dev-fallback").is_err());
        assert_eq!(
            require_secret(missing_key, true, "dev-fallback").unwrap(),
            "dev-fallback"
        );
    }
}

use crate::{
    crypto::{generate_random_token, hash_token},
    error::{AppError, AppResult},
    provisioner::sync_owner_transfer_destination,
    router::AppServices,
    traits::AuthenticatedUser,
};
use axum::{
    Json,
    extract::State,
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use chrono::{DateTime, Duration, Utc};
use fish_line_protocol::{
    DeviceApproveRequest, DevicePollRequest, DevicePollResponse, DeviceStartResponse,
    LocalLoginRequest, MeResponse, OnboardingStatus, PhoneNumber, UpdateMeRequest, UserSummary,
    is_valid_e164,
};
use rand::Rng;
use std::sync::Arc;
use uuid::Uuid;

pub async fn require_user(svc: &AppServices, headers: &HeaderMap) -> AppResult<AuthenticatedUser> {
    svc.auth.authenticate(headers).await
}

#[derive(sqlx::FromRow)]
struct UserRow {
    id: String,
    email: String,
    display_name: Option<String>,
    personal_phone_e164: Option<String>,
    default_voice_id: Option<String>,
    voice_clone_enabled: bool,
    onboarding_status: String,
    created_at: DateTime<Utc>,
}

#[derive(sqlx::FromRow)]
struct PhoneNumberRow {
    id: String,
    fish_phone_number_id: String,
    e164: String,
    country_code: String,
    area_code: Option<String>,
    label: Option<String>,
    status: String,
    created_at: DateTime<Utc>,
}

pub async fn load_user_summary(svc: &AppServices, user_id: &str) -> AppResult<UserSummary> {
    let row: UserRow = sqlx::query_as(
        "SELECT id, email, display_name, personal_phone_e164, default_voice_id, \
         voice_clone_enabled, onboarding_status, created_at \
         FROM users WHERE id = $1",
    )
    .bind(user_id)
    .fetch_one(svc.db.pool())
    .await?;

    let onboarding_status = match row.onboarding_status.as_str() {
        "in_progress" => OnboardingStatus::InProgress,
        "completed" => OnboardingStatus::Completed,
        _ => OnboardingStatus::Pending,
    };

    Ok(UserSummary {
        id: row.id,
        email: row.email,
        display_name: row.display_name,
        personal_phone_e164: row.personal_phone_e164,
        default_voice_id: row.default_voice_id,
        voice_clone_enabled: row.voice_clone_enabled,
        onboarding_status,
        created_at: row.created_at,
    })
}

pub async fn load_user_numbers(svc: &AppServices, user_id: &str) -> AppResult<Vec<PhoneNumber>> {
    let rows: Vec<PhoneNumberRow> = sqlx::query_as(
        "SELECT id, fish_phone_number_id, e164, country_code, area_code, label, status, created_at \
         FROM phone_numbers WHERE user_id = $1 AND status = 'active' ORDER BY created_at DESC",
    )
    .bind(user_id)
    .fetch_all(svc.db.pool())
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| PhoneNumber {
            id: r.id,
            fish_phone_number_id: r.fish_phone_number_id,
            e164: r.e164,
            country_code: r.country_code,
            area_code: r.area_code,
            label: r.label,
            status: r.status,
            created_at: r.created_at,
        })
        .collect())
}

/// Self-host local token login for `apps/web`: exchanges admin/CLI bearer token for an HttpOnly session cookie.
pub async fn local_login(
    State(svc): State<Arc<AppServices>>,
    Json(body): Json<LocalLoginRequest>,
) -> AppResult<Response> {
    let mut synthetic_headers = HeaderMap::new();
    let auth_val = HeaderValue::from_str(&format!("Bearer {}", body.token.trim()))
        .map_err(|_| AppError::BadRequest("invalid token header characters".into()))?;
    synthetic_headers.insert(header::AUTHORIZATION, auth_val);

    let authed = svc.auth.authenticate(&synthetic_headers).await?;
    let raw_session = generate_random_token("fls_");
    let token_hash = hash_token(&raw_session);
    let session_id = Uuid::now_v7().to_string();
    let expires_at = Utc::now() + Duration::days(7);

    sqlx::query(
        "INSERT INTO web_sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)",
    )
    .bind(&session_id)
    .bind(&authed.user_id)
    .bind(&token_hash)
    .bind(expires_at)
    .execute(svc.db.pool())
    .await?;

    let user = load_user_summary(&svc, &authed.user_id).await?;
    let cookie = build_session_cookie(&svc, &raw_session, 7 * 86400);

    let mut resp = (StatusCode::OK, Json(user)).into_response();
    resp.headers_mut().insert(
        header::SET_COOKIE,
        HeaderValue::from_str(&cookie)
            .map_err(|e| AppError::Internal(anyhow::anyhow!("invalid cookie header: {e}")))?,
    );
    Ok(resp)
}

pub async fn logout(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
) -> AppResult<Response> {
    if let Some(raw_cookie) = extract_session_cookie(&headers) {
        let token_hash = hash_token(raw_cookie);
        sqlx::query("DELETE FROM web_sessions WHERE token_hash = $1")
            .bind(&token_hash)
            .execute(svc.db.pool())
            .await?;
    }
    let cookie = build_session_cookie(&svc, "", 0);
    let mut resp = StatusCode::NO_CONTENT.into_response();
    resp.headers_mut().insert(
        header::SET_COOKIE,
        HeaderValue::from_str(&cookie)
            .map_err(|e| AppError::Internal(anyhow::anyhow!("invalid cookie header: {e}")))?,
    );
    Ok(resp)
}

pub async fn device_start(
    State(svc): State<Arc<AppServices>>,
) -> AppResult<Json<DeviceStartResponse>> {
    let device_code = generate_random_token("fld_");
    let user_code = generate_user_code();
    let expires_in_seconds = 600u64;
    let expires_at = Utc::now() + Duration::seconds(expires_in_seconds as i64);

    sqlx::query(
        "INSERT INTO device_codes (device_code, user_code, status, expires_at) \
         VALUES ($1, $2, 'pending', $3)",
    )
    .bind(&device_code)
    .bind(&user_code)
    .bind(expires_at)
    .execute(svc.db.pool())
    .await?;

    let verification_url = format!(
        "{}/device?code={}",
        svc.config.web_base_url.trim_end_matches('/'),
        user_code
    );

    Ok(Json(DeviceStartResponse {
        device_code,
        user_code,
        verification_url,
        expires_in_seconds,
        interval_seconds: 2,
    }))
}

pub async fn device_approve(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Json(body): Json<DeviceApproveRequest>,
) -> AppResult<StatusCode> {
    let authed = require_user(&svc, &headers).await?;
    let code = body.user_code.trim().to_uppercase();
    if code.is_empty() {
        return Err(AppError::BadRequest("user_code is required".into()));
    }

    let result = sqlx::query(
        "UPDATE device_codes \
         SET status = 'approved', approved_user_id = $1 \
         WHERE user_code = $2 AND status = 'pending' AND expires_at > NOW()",
    )
    .bind(&authed.user_id)
    .bind(&code)
    .execute(svc.db.pool())
    .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound(
            "device code not found, already used, or expired".into(),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

pub async fn device_poll(
    State(svc): State<Arc<AppServices>>,
    Json(body): Json<DevicePollRequest>,
) -> AppResult<Json<DevicePollResponse>> {
    // Atomically claim an approved, unexpired device code and mint the CLI bearer token ONCE.
    // Only the SHA-256 hash is stored in `cli_tokens`; plaintext is never persisted.
    let claimed: Option<(String,)> = sqlx::query_as(
        "UPDATE device_codes \
         SET status = 'claimed' \
         WHERE device_code = $1 AND status = 'approved' AND expires_at > NOW() \
         RETURNING approved_user_id",
    )
    .bind(body.device_code.trim())
    .fetch_optional(svc.db.pool())
    .await?;

    if let Some((user_id,)) = claimed {
        let raw_token = generate_random_token("fl_");
        let token_hash = hash_token(&raw_token);
        let token_id = Uuid::now_v7().to_string();

        sqlx::query(
            "INSERT INTO cli_tokens (id, user_id, token_hash, label) VALUES ($1, $2, $3, 'cli')",
        )
        .bind(&token_id)
        .bind(&user_id)
        .bind(&token_hash)
        .execute(svc.db.pool())
        .await?;

        let user = load_user_summary(&svc, &user_id).await?;
        return Ok(Json(DevicePollResponse::Approved {
            token: raw_token,
            user,
        }));
    }

    let row: Option<(String, DateTime<Utc>)> =
        sqlx::query_as("SELECT status, expires_at FROM device_codes WHERE device_code = $1")
            .bind(body.device_code.trim())
            .fetch_optional(svc.db.pool())
            .await?;

    match row {
        Some((status, expires_at)) if status == "pending" && expires_at > Utc::now() => {
            Ok(Json(DevicePollResponse::Pending))
        }
        _ => Ok(Json(DevicePollResponse::Expired)),
    }
}

pub async fn get_me(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
) -> AppResult<Json<MeResponse>> {
    let authed = require_user(&svc, &headers).await?;
    let user = load_user_summary(&svc, &authed.user_id).await?;
    let numbers = load_user_numbers(&svc, &authed.user_id).await?;
    let (has_profile,): (bool,) =
        sqlx::query_as("SELECT EXISTS(SELECT 1 FROM user_profiles WHERE user_id = $1)")
            .bind(&authed.user_id)
            .fetch_one(svc.db.pool())
            .await?;

    Ok(Json(MeResponse {
        user,
        numbers,
        has_profile,
    }))
}

pub async fn patch_me(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Json(body): Json<UpdateMeRequest>,
) -> AppResult<Json<UserSummary>> {
    let authed = require_user(&svc, &headers).await?;
    let mut current = load_user_summary(&svc, &authed.user_id).await?;
    let mut phone_changed = false;

    if let Some(name) = body.display_name {
        current.display_name = name;
    }
    if let Some(phone) = body.personal_phone_e164 {
        let normalized = phone
            .map(|p| p.trim().to_string())
            .filter(|p| !p.is_empty());
        if let Some(ref p) = normalized
            && !is_valid_e164(p)
        {
            return Err(AppError::BadRequest(
                "personal_phone_e164 must be valid E.164 format (e.g. +14155550199)".into(),
            ));
        }
        phone_changed = current.personal_phone_e164 != normalized;
        current.personal_phone_e164 = normalized;
    }
    if let Some(enabled) = body.voice_clone_enabled {
        current.voice_clone_enabled = enabled;
    }

    if phone_changed {
        sync_owner_transfer_destination(
            &svc,
            &authed.user_id,
            current.personal_phone_e164.as_deref(),
        )
        .await?;
    }

    sqlx::query(
        "UPDATE users \
         SET display_name = $1, personal_phone_e164 = $2, voice_clone_enabled = $3, updated_at = NOW() \
         WHERE id = $4",
    )
    .bind(&current.display_name)
    .bind(&current.personal_phone_e164)
    .bind(current.voice_clone_enabled)
    .bind(&authed.user_id)
    .execute(svc.db.pool())
    .await?;

    Ok(Json(current))
}

fn extract_session_cookie(headers: &HeaderMap) -> Option<&str> {
    headers
        .get(header::COOKIE)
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
        })
}

fn build_session_cookie(svc: &AppServices, value: &str, max_age: i64) -> String {
    let secure = svc.config.public_base_url.starts_with("https://");
    let mut parts = vec![
        format!("fish_line_session={value}"),
        "Path=/".into(),
        "HttpOnly".into(),
        "SameSite=Lax".into(),
        format!("Max-Age={max_age}"),
    ];
    if secure {
        parts.push("Secure".into());
    }
    if svc.config.web_base_url.contains("line.fish.audio")
        && svc.config.public_base_url.contains("line.fish.audio")
    {
        parts.push("Domain=.line.fish.audio".into());
    }
    parts.join("; ")
}

fn generate_user_code() -> String {
    const ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut rng = rand::rng();
    let mut code = String::with_capacity(9);
    for i in 0..8 {
        if i == 4 {
            code.push('-');
        }
        let idx = rng.random_range(0..ALPHABET.len());
        code.push(ALPHABET[idx] as char);
    }
    code
}

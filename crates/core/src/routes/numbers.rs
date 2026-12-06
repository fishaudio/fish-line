use crate::{
    error::{AppError, AppResult},
    provisioner::ensure_user_agents,
    router::AppServices,
    routes::auth::{load_user_numbers, require_user},
};
use axum::{
    Json,
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
};
use chrono::Utc;
use fish_line_protocol::{AvailablePhoneNumber, PhoneNumber, PurchaseNumberRequest, is_valid_e164};
use serde::Deserialize;
use std::sync::Arc;
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct SearchNumbersQuery {
    #[serde(default = "default_us")]
    pub country: String,
    pub area_code: Option<String>,
}

fn default_us() -> String {
    "US".into()
}

pub async fn search_available(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Query(query): Query<SearchNumbersQuery>,
) -> AppResult<Json<Vec<AvailablePhoneNumber>>> {
    let authed = require_user(&svc, &headers).await?;
    let creds = svc.fish_creds.credentials_for(&authed.user_id).await?;
    let country = query.country.trim().to_uppercase();
    if country != "US" && country != "CA" {
        return Err(AppError::BadRequest(
            "managed number inventory currently supports US and CA".into(),
        ));
    }
    let items = svc
        .fish
        .search_available_numbers(&creds, &country, query.area_code.as_deref())
        .await?;
    Ok(Json(items))
}

pub async fn purchase_number(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Json(body): Json<PurchaseNumberRequest>,
) -> AppResult<(StatusCode, Json<PhoneNumber>)> {
    let authed = require_user(&svc, &headers).await?;
    let e164 = body.phone_number.trim().to_string();
    if !is_valid_e164(&e164) {
        return Err(AppError::BadRequest(
            "phone_number must be valid E.164 format (e.g. +14155550123)".into(),
        ));
    }

    let number =
        purchase_and_persist_number(&svc, &authed.user_id, &e164, body.label.as_deref()).await?;

    Ok((StatusCode::CREATED, Json(number)))
}

async fn persist_purchased_number(
    svc: &AppServices,
    creds: &crate::traits::FishCredentials,
    user_id: &str,
    purchased: crate::fish::FishPhoneNumber,
    label: Option<&str>,
) -> AppResult<PhoneNumber> {
    let area_code = extract_nanp_area_code(&purchased.phone_number);
    let id = Uuid::now_v7().to_string();
    let now = Utc::now();
    let label_owned = label.map(String::from);

    if let Err(db_err) = sqlx::query(
        "INSERT INTO phone_numbers \
         (id, user_id, fish_phone_number_id, e164, country_code, area_code, label, status, created_at) \
         VALUES ($1, $2, $3, $4, 'US', $5, $6, 'active', $7)",
    )
    .bind(&id)
    .bind(user_id)
    .bind(&purchased.id)
    .bind(&purchased.phone_number)
    .bind(&area_code)
    .bind(&label_owned)
    .bind(now)
    .execute(svc.db.pool())
    .await
    {
        // Compensate so a DB error never leaves an untracked paid number on Fish.
        let _ = svc.fish.release_phone_number(creds, &purchased.id).await;
        return Err(db_err.into());
    }

    Ok(PhoneNumber {
        id,
        fish_phone_number_id: purchased.id,
        e164: purchased.phone_number,
        country_code: "US".into(),
        area_code,
        label: label_owned,
        status: "active".into(),
        created_at: now,
    })
}

async fn purchase_and_persist_number(
    svc: &AppServices,
    user_id: &str,
    e164: &str,
    label: Option<&str>,
) -> AppResult<PhoneNumber> {
    svc.quota.check_number_purchase(user_id).await?;
    let agents = ensure_user_agents(svc, user_id).await?;
    let creds = svc.fish_creds.credentials_for(user_id).await?;

    let purchased = svc
        .fish
        .purchase_phone_number(&creds, e164, label, Some(&agents.inbound_agent_id))
        .await?;

    persist_purchased_number(svc, &creds, user_id, purchased, label).await
}

/// Outcome of searching and provisioning a US phone number for a specific area code.
pub(crate) enum ProvisionAreaOutcome {
    Provisioned(PhoneNumber),
    AreaUnavailable(String),
}

/// Automatically searches for and provisions a US phone number for `user_id`, preferring
/// `preferred_area_code` when available and falling back to any available US number.
pub(crate) async fn auto_provision_user_number(
    svc: &AppServices,
    user_id: &str,
    preferred_area_code: Option<&str>,
) -> AppResult<PhoneNumber> {
    match provision_number_for_area(svc, user_id, preferred_area_code, true).await? {
        ProvisionAreaOutcome::Provisioned(num) => Ok(num),
        ProvisionAreaOutcome::AreaUnavailable(_) => Err(AppError::Upstream(
            "no US phone numbers are currently available for automatic setup; try again or use Talk in the browser"
                .into(),
        )),
    }
}

/// Searches for and provisions a US phone number for `user_id`.
///
/// When `allow_fallback` is `false` and `preferred_area_code` is provided, returns
/// `Ok(ProvisionAreaOutcome::AreaUnavailable(area))` if Fish reports no available inventory in
/// that area code rather than silently substituting another area or conflating inventory gaps
/// with database `NotFound` errors.
///
/// Only retries the next candidate when Fish explicitly rejects a number as unavailable
/// (`409 Conflict`). Any ambiguous failure (timeout, 5xx, decode error, quota, DB error)
/// aborts immediately so one request can never buy multiple numbers.
pub(crate) async fn provision_number_for_area(
    svc: &AppServices,
    user_id: &str,
    preferred_area_code: Option<&str>,
    allow_fallback: bool,
) -> AppResult<ProvisionAreaOutcome> {
    svc.quota.check_number_purchase(user_id).await?;
    let agents = ensure_user_agents(svc, user_id).await?;
    let creds = svc.fish_creds.credentials_for(user_id).await?;

    let requested_area = preferred_area_code
        .map(str::trim)
        .filter(|a| a.len() == 3 && a.bytes().all(|b| b.is_ascii_digit()));

    let mut candidates = Vec::new();
    if let Some(area) = requested_area {
        match svc
            .fish
            .search_available_numbers(&creds, "US", Some(area))
            .await
        {
            Ok(local) => candidates = local,
            Err(err) if !allow_fallback => return Err(err),
            Err(_) => {}
        }
        if candidates.is_empty() && !allow_fallback {
            return Ok(ProvisionAreaOutcome::AreaUnavailable(area.to_string()));
        }
    }
    if candidates.is_empty() {
        candidates = svc
            .fish
            .search_available_numbers(&creds, "US", None)
            .await?;
    }
    if candidates.is_empty() {
        return Err(AppError::Upstream(
            "no US phone numbers are currently available right now; try again later".into(),
        ));
    }

    let mut purchased = None;
    let mut last_conflict: Option<AppError> = None;
    for candidate in candidates.iter().take(3) {
        match svc
            .fish
            .purchase_phone_number(
                &creds,
                &candidate.e164,
                Some("Primary line"),
                Some(&agents.inbound_agent_id),
            )
            .await
        {
            Ok(num) => {
                purchased = Some(num);
                break;
            }
            // Retry next candidate ONLY on a definite 409 "number already taken/unavailable".
            Err(err @ AppError::Conflict(_)) => {
                last_conflict = Some(err);
            }
            // Stop immediately on any ambiguous or non-retriable error (timeouts, 5xx, quota, etc.).
            Err(err) => return Err(err),
        }
    }

    let purchased = purchased.ok_or_else(|| {
        last_conflict.unwrap_or_else(|| {
            AppError::Upstream("no available US phone number could be provisioned".into())
        })
    })?;

    let saved =
        persist_purchased_number(svc, &creds, user_id, purchased, Some("Primary line")).await?;
    Ok(ProvisionAreaOutcome::Provisioned(saved))
}

pub async fn list_numbers(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
) -> AppResult<Json<Vec<PhoneNumber>>> {
    let authed = require_user(&svc, &headers).await?;
    let numbers = load_user_numbers(&svc, &authed.user_id).await?;
    Ok(Json(numbers))
}

pub async fn release_number(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> AppResult<StatusCode> {
    let authed = require_user(&svc, &headers).await?;
    let row: Option<(String,)> = sqlx::query_as(
        "SELECT fish_phone_number_id FROM phone_numbers \
         WHERE id = $1 AND user_id = $2 AND status = 'active'",
    )
    .bind(&id)
    .bind(&authed.user_id)
    .fetch_optional(svc.db.pool())
    .await?;

    let Some((fish_number_id,)) = row else {
        return Err(AppError::NotFound("phone number not found".into()));
    };

    let creds = svc.fish_creds.credentials_for(&authed.user_id).await?;
    svc.fish
        .release_phone_number(&creds, &fish_number_id)
        .await?;

    sqlx::query("UPDATE phone_numbers SET status = 'released' WHERE id = $1")
        .bind(&id)
        .execute(svc.db.pool())
        .await?;

    Ok(StatusCode::NO_CONTENT)
}

pub(crate) fn extract_nanp_area_code(e164: &str) -> Option<String> {
    let rest = e164.strip_prefix("+1")?;
    if rest.len() >= 3 && rest.as_bytes()[..3].iter().all(u8::is_ascii_digit) {
        Some(rest[..3].to_string())
    } else {
        None
    }
}

/// Formats a US/CA E.164 number like `+12405550142` as `240-555-0142` for clear spoken playback.
pub(crate) fn format_us_spoken_number(e164: &str) -> String {
    if let Some(rest) = e164.strip_prefix("+1")
        && rest.len() == 10
        && rest.bytes().all(|b| b.is_ascii_digit())
    {
        return format!("{}-{}-{}", &rest[..3], &rest[3..6], &rest[6..]);
    }
    e164.to_string()
}

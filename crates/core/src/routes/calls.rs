use crate::{
    error::{AppError, AppResult},
    fish::{FishCreatePhoneCallRequest, FishSessionOverrides},
    provisioner::ensure_user_agents,
    router::AppServices,
    routes::{
        auth::{load_user_summary, require_user},
        profile::load_user_profile,
    },
};
use axum::{
    Json,
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode, header},
    response::Response,
};
use chrono::{DateTime, Utc};
use fish_line_protocol::{
    CallDetail, CallDirection, CallListenResponse, CallPurpose, CallRecordingResponse, CallStatus,
    CallSummary, ConsultAction, ConsultReplyRequest, ConsultRequestRecord, CreateCallRequest,
    CreateCallResponse, InboundContext, Language, TranscriptTurn, VipContact, VoiceMode,
    compose_outbound_system_prompt, is_valid_e164,
};
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct ListCallsQuery {
    #[serde(default = "default_limit")]
    pub limit: i64,
}

fn default_limit() -> i64 {
    25
}

#[derive(sqlx::FromRow)]
struct CallRow {
    id: String,
    phone_number_id: Option<String>,
    fish_session_id: Option<String>,
    direction: String,
    purpose: String,
    counterparty_e164: Option<String>,
    language: String,
    used_cloned_voice: bool,
    brief_markdown: Option<String>,
    status: String,
    summary: Option<String>,
    transcript_json: Option<serde_json::Value>,
    analysis_json: Option<serde_json::Value>,
    duration_ms: Option<i64>,
    created_at: DateTime<Utc>,
    ended_at: Option<DateTime<Utc>>,
}

#[derive(sqlx::FromRow)]
struct ConsultRow {
    id: String,
    call_id: String,
    question: String,
    routed_to: Option<String>,
    reply_action: Option<String>,
    reply_text: Option<String>,
    status: String,
    created_at: DateTime<Utc>,
    answered_at: Option<DateTime<Utc>>,
}

fn parse_direction(s: &str) -> CallDirection {
    match s {
        "inbound" => CallDirection::Inbound,
        "web_dial_in" => CallDirection::WebDialIn,
        _ => CallDirection::Outbound,
    }
}

fn parse_purpose(s: &str) -> CallPurpose {
    match s {
        "reception" => CallPurpose::Reception,
        "onboarding" => CallPurpose::Onboarding,
        "self_test" => CallPurpose::SelfTest,
        _ => CallPurpose::Mission,
    }
}

pub(crate) fn parse_status(s: &str) -> CallStatus {
    match s {
        "active" => CallStatus::Active,
        "completed" => CallStatus::Completed,
        "failed" => CallStatus::Failed,
        _ => CallStatus::Queued,
    }
}

fn parse_language(s: &str) -> Language {
    match s {
        "es" => Language::Es,
        _ => Language::En,
    }
}

fn parse_consult_action(s: &str) -> ConsultAction {
    match s {
        "transfer_to_owner" => ConsultAction::TransferToOwner,
        "hangup" => ConsultAction::Hangup,
        _ => ConsultAction::Reply,
    }
}

pub(crate) fn consult_action_str(action: ConsultAction) -> &'static str {
    match action {
        ConsultAction::Reply => "reply",
        ConsultAction::TransferToOwner => "transfer_to_owner",
        ConsultAction::Hangup => "hangup",
    }
}

impl CallRow {
    fn into_summary(self) -> CallSummary {
        CallSummary {
            id: self.id,
            phone_number_id: self.phone_number_id,
            fish_session_id: self.fish_session_id,
            direction: parse_direction(&self.direction),
            purpose: parse_purpose(&self.purpose),
            counterparty_e164: self.counterparty_e164,
            language: parse_language(&self.language),
            used_cloned_voice: self.used_cloned_voice,
            status: parse_status(&self.status),
            summary: self.summary,
            duration_ms: self.duration_ms,
            created_at: self.created_at,
            ended_at: self.ended_at,
        }
    }
}

fn is_web_session_request(headers: &HeaderMap) -> bool {
    headers.get(axum::http::header::AUTHORIZATION).is_none()
        && headers.get(axum::http::header::COOKIE).is_some()
}

pub async fn create_call(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Json(body): Json<CreateCallRequest>,
) -> AppResult<(StatusCode, Json<CreateCallResponse>)> {
    let authed = require_user(&svc, &headers).await?;
    if is_web_session_request(&headers) {
        svc.consult_bus.touch_web_presence(&authed.user_id).await;
    }
    let to_e164 = body.to_e164.trim().to_string();
    if !is_valid_e164(&to_e164) {
        return Err(AppError::BadRequest(
            "to_e164 must be valid E.164 format (e.g. +14155550123)".into(),
        ));
    }
    if body.brief_markdown.trim().is_empty() {
        return Err(AppError::BadRequest(
            "brief_markdown cannot be empty".into(),
        ));
    }

    svc.quota
        .check_outbound_call(&authed.user_id, &to_e164)
        .await?;

    // Resolve outbound number (explicit or user's first active US number).
    let (local_number_id, fish_phone_number_id): (String, String) = if let Some(ref requested_id) =
        body.from_number_id
    {
        sqlx::query_as(
            "SELECT id, fish_phone_number_id FROM phone_numbers \
                 WHERE id = $1 AND user_id = $2 AND status = 'active'",
        )
        .bind(requested_id)
        .bind(&authed.user_id)
        .fetch_optional(svc.db.pool())
        .await?
        .ok_or_else(|| AppError::NotFound("from_number_id not found or inactive".into()))?
    } else {
        sqlx::query_as(
            "SELECT id, fish_phone_number_id FROM phone_numbers \
                 WHERE user_id = $1 AND status = 'active' ORDER BY created_at ASC LIMIT 1",
        )
        .bind(&authed.user_id)
        .fetch_optional(svc.db.pool())
        .await?
        .ok_or_else(|| {
            AppError::BadRequest(
                "no active phone number found; buy a US number first via /api/v1/numbers".into(),
            )
        })?
    };

    let user = load_user_summary(&svc, &authed.user_id).await?;
    let agents = ensure_user_agents(&svc, &authed.user_id).await?;
    let creds = svc.fish_creds.credentials_for(&authed.user_id).await?;

    let profile = if body.include_profile {
        Some(load_user_profile(&svc, &authed.user_id).await?)
    } else {
        None
    };

    let system_prompt = compose_outbound_system_prompt(profile.as_ref(), &body.brief_markdown);

    let (voice_id, used_cloned_voice) = match body.voice_mode {
        VoiceMode::Assistant => (None, false),
        VoiceMode::Clone => match user.default_voice_id {
            Some(v) => (Some(v), true),
            None => {
                return Err(AppError::BadRequest(
                    "voice_mode=clone requested, but no cloned voice exists yet; complete onboarding first"
                        .into(),
                ));
            }
        },
        VoiceMode::Default => {
            if user.voice_clone_enabled {
                match user.default_voice_id {
                    Some(v) => (Some(v), true),
                    None => (None, false),
                }
            } else {
                (None, false)
            }
        }
    };

    let call_id = Uuid::now_v7().to_string();
    // Persist the call record first so a DB write failure never strands an untracked live call.
    sqlx::query(
        "INSERT INTO calls \
         (id, user_id, phone_number_id, direction, purpose, counterparty_e164, \
          language, used_cloned_voice, brief_markdown, status) \
         VALUES ($1, $2, $3, 'outbound', 'mission', $4, $5, $6, $7, 'queued')",
    )
    .bind(&call_id)
    .bind(&authed.user_id)
    .bind(&local_number_id)
    .bind(&to_e164)
    .bind(body.language.as_str())
    .bind(used_cloned_voice)
    .bind(&body.brief_markdown)
    .execute(svc.db.pool())
    .await?;

    let fish_req = FishCreatePhoneCallRequest {
        agent_id: agents.outbound_agent_id,
        phone_number_id: fish_phone_number_id,
        to_number: to_e164.clone(),
        dynamic_variables: None,
        overrides: Some(FishSessionOverrides {
            first_message: body.first_message.clone(),
            first_message_start: Some("wait_for_caller".into()),
            system_prompt: Some(system_prompt),
            voice_id,
            language: Some(body.language.as_str().to_string()),
        }),
        metadata: Some(json!({
            "call_id": call_id,
            "user_id": authed.user_id,
            "purpose": "mission",
        })),
    };

    let created = match svc
        .fish
        .create_phone_call(&creds, &fish_req, &call_id)
        .await
    {
        Ok(c) => c,
        Err(err) => {
            let _ =
                sqlx::query("UPDATE calls SET status = 'failed', ended_at = NOW() WHERE id = $1")
                    .bind(&call_id)
                    .execute(svc.db.pool())
                    .await;
            return Err(err);
        }
    };

    if let Err(db_err) = sqlx::query("UPDATE calls SET fish_session_id = $1 WHERE id = $2")
        .bind(&created.session_id)
        .bind(&call_id)
        .execute(svc.db.pool())
        .await
    {
        let _ = svc.fish.end_session(&creds, &created.session_id).await;
        return Err(db_err.into());
    }

    Ok((
        StatusCode::CREATED,
        Json(CreateCallResponse {
            call_id,
            fish_session_id: created.session_id,
            status: CallStatus::Queued,
            used_cloned_voice,
        }),
    ))
}

pub async fn list_calls(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Query(query): Query<ListCallsQuery>,
) -> AppResult<Json<Vec<CallSummary>>> {
    let authed = require_user(&svc, &headers).await?;
    if is_web_session_request(&headers) {
        svc.consult_bus.touch_web_presence(&authed.user_id).await;
    }
    let limit = query.limit.clamp(1, 100);
    let rows: Vec<CallRow> = sqlx::query_as(
        "SELECT id, phone_number_id, fish_session_id, direction, purpose, counterparty_e164, \
         language, used_cloned_voice, brief_markdown, status, summary, transcript_json, \
         analysis_json, duration_ms, created_at, ended_at \
         FROM calls WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2",
    )
    .bind(&authed.user_id)
    .bind(limit)
    .fetch_all(svc.db.pool())
    .await?;

    Ok(Json(rows.into_iter().map(CallRow::into_summary).collect()))
}

pub async fn get_call(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Path(call_id): Path<String>,
) -> AppResult<Json<CallDetail>> {
    let authed = require_user(&svc, &headers).await?;
    if is_web_session_request(&headers) {
        svc.consult_bus.touch_web_presence(&authed.user_id).await;
    }
    let row: CallRow = sqlx::query_as(
        "SELECT id, phone_number_id, fish_session_id, direction, purpose, counterparty_e164, \
         language, used_cloned_voice, brief_markdown, status, summary, transcript_json, \
         analysis_json, duration_ms, created_at, ended_at \
         FROM calls WHERE id = $1 AND user_id = $2",
    )
    .bind(&call_id)
    .bind(&authed.user_id)
    .fetch_one(svc.db.pool())
    .await?;

    let consult_rows: Vec<ConsultRow> = sqlx::query_as(
        "SELECT id, call_id, question, routed_to, reply_action, reply_text, status, created_at, answered_at \
         FROM consult_requests WHERE call_id = $1 ORDER BY created_at ASC",
    )
    .bind(&call_id)
    .fetch_all(svc.db.pool())
    .await?;

    let mut transcript: Vec<TranscriptTurn> = row
        .transcript_json
        .clone()
        .and_then(|v| serde_json::from_value(v).ok())
        .unwrap_or_default();
    let brief_markdown = row.brief_markdown.clone();
    let analysis = row.analysis_json.clone();
    let mut summary = row.into_summary();

    // For live calls (or recently completed calls before `call.analyzed` arrives), overlay
    // real-time status & transcript turns from Fish `GET /v1/agent/sessions/{session_id}`.
    let recently_ended =
        summary.ended_at.unwrap_or(summary.created_at) > Utc::now() - chrono::Duration::minutes(15);
    let should_poll_live = matches!(summary.status, CallStatus::Queued | CallStatus::Active)
        || (summary.status == CallStatus::Completed
            && recently_ended
            && (transcript.is_empty() || summary.summary.is_none()));
    if should_poll_live && let Some(ref fish_sid) = summary.fish_session_id {
        match svc.fish_creds.credentials_for(&authed.user_id).await {
            Ok(creds) => match svc.fish.get_session_detail(&creds, fish_sid).await {
                Ok(live) => {
                    if live.transcript.len() > transcript.len() {
                        transcript = live.transcript;
                    }
                    if summary.duration_ms.is_none() && live.duration_ms.is_some() {
                        summary.duration_ms = live.duration_ms;
                    }
                    if summary.summary.is_none() && live.summary.is_some() {
                        summary.summary = live.summary;
                    }
                    if matches!(summary.status, CallStatus::Queued | CallStatus::Active) {
                        let dial_failed = matches!(
                            live.dial_status.as_deref(),
                            Some("busy" | "no_answer" | "failed")
                        );
                        if dial_failed || live.status == "failed" {
                            summary.status = CallStatus::Failed;
                            let _ = sqlx::query(
                                "UPDATE calls SET status = 'failed', ended_at = COALESCE(ended_at, NOW()) \
                                 WHERE id = $1 AND status IN ('queued', 'active')",
                            )
                            .bind(&call_id)
                            .execute(svc.db.pool())
                            .await;
                        } else if live.status == "completed" {
                            summary.status = CallStatus::Completed;
                        } else if live.status == "active" && summary.status == CallStatus::Queued {
                            summary.status = CallStatus::Active;
                            let _ = sqlx::query(
                                "UPDATE calls SET status = 'active' WHERE id = $1 AND status = 'queued'",
                            )
                            .bind(&call_id)
                            .execute(svc.db.pool())
                            .await;
                        }
                    }
                }
                Err(err) => {
                    tracing::debug!(
                        call_id = %call_id,
                        fish_session_id = %fish_sid,
                        error = %err,
                        "live session detail overlay unavailable; returning stored call state"
                    );
                }
            },
            Err(err) => {
                tracing::debug!(
                    call_id = %call_id,
                    error = %err,
                    "skipping live session detail overlay; credentials unavailable"
                );
            }
        }
    }

    let consults = consult_rows
        .into_iter()
        .map(|c| ConsultRequestRecord {
            id: c.id,
            call_id: c.call_id,
            question: c.question,
            routed_to: c.routed_to,
            reply_action: c.reply_action.as_deref().map(parse_consult_action),
            reply_text: c.reply_text,
            status: c.status,
            created_at: c.created_at,
            answered_at: c.answered_at,
        })
        .collect();

    Ok(Json(CallDetail {
        summary,
        brief_markdown,
        transcript,
        analysis,
        consults,
    }))
}

pub async fn listen_call(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Path(call_id): Path<String>,
) -> AppResult<Json<CallListenResponse>> {
    let authed = require_user(&svc, &headers).await?;
    if is_web_session_request(&headers) {
        svc.consult_bus.touch_web_presence(&authed.user_id).await;
    }

    let (fish_session_id, status): (Option<String>, String) =
        sqlx::query_as("SELECT fish_session_id, status FROM calls WHERE id = $1 AND user_id = $2")
            .bind(&call_id)
            .bind(&authed.user_id)
            .fetch_one(svc.db.pool())
            .await?;

    if matches!(status.as_str(), "completed" | "failed") {
        return Err(AppError::Conflict(
            "call has already ended and cannot be monitored live".into(),
        ));
    }

    let Some(sid) = fish_session_id else {
        return Err(AppError::Conflict(
            "call does not have an active Fish session yet".into(),
        ));
    };

    let creds = svc.fish_creds.credentials_for(&authed.user_id).await?;
    let listen = svc.fish.create_session_listen_token(&creds, &sid).await?;

    Ok(Json(CallListenResponse {
        call_id,
        session_id: listen.session_id,
        transport: listen.transport,
        livekit_url: listen.livekit_url,
        token: listen.token,
        expires_at: listen.expires_at,
    }))
}

fn build_public_api_url(public_base_url: &str, api_path: &str) -> String {
    let trimmed = public_base_url.trim().trim_end_matches('/');
    let has_api_path = url::Url::parse(trimmed)
        .ok()
        .is_some_and(|u| u.path().trim_end_matches('/').ends_with("/api"));
    if has_api_path {
        let suffix = api_path.strip_prefix("/api").unwrap_or(api_path);
        format!("{trimmed}{suffix}")
    } else {
        format!("{trimmed}{api_path}")
    }
}

pub async fn get_recording(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Path(call_id): Path<String>,
) -> AppResult<Json<CallRecordingResponse>> {
    let authed = require_user(&svc, &headers).await?;
    let fish_session_id: Option<String> =
        sqlx::query_scalar("SELECT fish_session_id FROM calls WHERE id = $1 AND user_id = $2")
            .bind(&call_id)
            .bind(&authed.user_id)
            .fetch_one(svc.db.pool())
            .await?;

    let Some(sid) = fish_session_id else {
        return Err(AppError::NotFound("no Fish session for this call".into()));
    };

    let creds = svc.fish_creds.credentials_for(&authed.user_id).await?;
    let rec = svc.fish.get_session_recording(&creds, &sid).await?;
    // Keep `url` as the original signed storage URL (for direct CLI downloads) and attach
    // `proxy_url` pointing to our CORS- and Range-enabled track proxy for browser playback
    // and waveform decoding.
    let tracks = rec
        .tracks
        .into_iter()
        .enumerate()
        .map(|(idx, mut track)| {
            if track.url.is_some() {
                track.proxy_url = Some(build_public_api_url(
                    &svc.config.public_base_url,
                    &format!("/api/v1/calls/{call_id}/recording/tracks/{idx}"),
                ));
            }
            track
        })
        .collect();
    Ok(Json(CallRecordingResponse {
        call_id,
        status: rec.status,
        tracks,
    }))
}

/// Authenticated, CORS- and Range-enabled streaming proxy for a single call recording track.
/// Forwards HTTP `Range` directly upstream and streams bytes without buffering the full track.
pub async fn get_recording_track(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Path((call_id, track_index)): Path<(String, usize)>,
) -> AppResult<Response> {
    let authed = require_user(&svc, &headers).await?;
    let fish_session_id: Option<String> =
        sqlx::query_scalar("SELECT fish_session_id FROM calls WHERE id = $1 AND user_id = $2")
            .bind(&call_id)
            .bind(&authed.user_id)
            .fetch_one(svc.db.pool())
            .await?;

    let Some(sid) = fish_session_id else {
        return Err(AppError::NotFound("no Fish session for this call".into()));
    };

    let creds = svc.fish_creds.credentials_for(&authed.user_id).await?;
    let rec = svc.fish.get_session_recording(&creds, &sid).await?;
    let upstream_url = rec
        .tracks
        .get(track_index)
        .and_then(|t| t.url.as_deref())
        .ok_or_else(|| AppError::NotFound("recording track not found".into()))?;

    let range_hdr = headers.get(header::RANGE).and_then(|v| v.to_str().ok());
    let stream = svc
        .fish
        .fetch_recording_stream(upstream_url, range_hdr)
        .await?;

    let mut resp_builder = Response::builder()
        .status(stream.status)
        .header(header::CONTENT_TYPE, stream.content_type)
        .header(
            header::ACCEPT_RANGES,
            stream.accept_ranges.unwrap_or_else(|| "bytes".to_string()),
        )
        .header(header::CACHE_CONTROL, "private, max-age=300");

    if let Some(len) = stream.content_length {
        resp_builder = resp_builder.header(header::CONTENT_LENGTH, len.to_string());
    }
    if let Some(cr) = stream.content_range {
        resp_builder = resp_builder.header(header::CONTENT_RANGE, cr);
    }

    resp_builder
        .body(stream.body)
        .map_err(|e| AppError::Internal(anyhow::anyhow!("failed to build recording response: {e}")))
}

pub async fn end_call(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Path(call_id): Path<String>,
) -> AppResult<StatusCode> {
    let authed = require_user(&svc, &headers).await?;
    let fish_session_id: Option<String> =
        sqlx::query_scalar("SELECT fish_session_id FROM calls WHERE id = $1 AND user_id = $2")
            .bind(&call_id)
            .bind(&authed.user_id)
            .fetch_one(svc.db.pool())
            .await?;

    if let Some(sid) = fish_session_id {
        let creds = svc.fish_creds.credentials_for(&authed.user_id).await?;
        svc.fish.end_session(&creds, &sid).await?;
    }

    sqlx::query(
        "UPDATE calls SET status = 'completed', ended_at = COALESCE(ended_at, NOW()) \
         WHERE id = $1 AND user_id = $2",
    )
    .bind(&call_id)
    .bind(&authed.user_id)
    .execute(svc.db.pool())
    .await?;

    Ok(StatusCode::NO_CONTENT)
}

pub async fn reply_consult(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Path(request_id): Path<String>,
    Json(body): Json<ConsultReplyRequest>,
) -> AppResult<StatusCode> {
    let authed = require_user(&svc, &headers).await?;
    let delivered = svc
        .consult_bus
        .submit_reply(&authed.user_id, &request_id, body.action, body.text.clone())
        .await?;

    if !delivered {
        return Err(AppError::NotFound(
            "consult request not found, already answered, or expired".into(),
        ));
    }

    sqlx::query(
        "UPDATE consult_requests \
         SET status = 'answered', reply_action = $1, reply_text = $2, answered_at = NOW() \
         WHERE id = $3",
    )
    .bind(consult_action_str(body.action))
    .bind(&body.text)
    .bind(&request_id)
    .execute(svc.db.pool())
    .await?;

    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_inbound_context(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
) -> AppResult<Json<InboundContext>> {
    let authed = require_user(&svc, &headers).await?;
    let ctx = load_inbound_context(&svc, &authed.user_id).await?;
    Ok(Json(ctx))
}

pub async fn put_inbound_context(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Json(body): Json<InboundContext>,
) -> AppResult<Json<InboundContext>> {
    let authed = require_user(&svc, &headers).await?;
    for vip in &body.vip_contacts {
        if !is_valid_e164(vip.phone_e164.trim()) {
            return Err(AppError::BadRequest(format!(
                "invalid VIP phone_e164: {}",
                vip.phone_e164
            )));
        }
    }

    let vip_json = serde_json::to_value(&body.vip_contacts)
        .map_err(|e| AppError::Internal(anyhow::anyhow!("serialize vip_contacts: {e}")))?;

    sqlx::query(
        "INSERT INTO inbound_context (user_id, dnd_enabled, vip_contacts_json, custom_greeting_note, updated_at) \
         VALUES ($1, $2, $3, $4, NOW()) \
         ON CONFLICT (user_id) DO UPDATE \
         SET dnd_enabled = EXCLUDED.dnd_enabled, \
             vip_contacts_json = EXCLUDED.vip_contacts_json, \
             custom_greeting_note = EXCLUDED.custom_greeting_note, \
             updated_at = NOW()",
    )
    .bind(&authed.user_id)
    .bind(body.dnd_enabled)
    .bind(&vip_json)
    .bind(&body.custom_greeting_note)
    .execute(svc.db.pool())
    .await?;

    Ok(Json(body))
}

pub async fn load_inbound_context(svc: &AppServices, user_id: &str) -> AppResult<InboundContext> {
    let row: Option<(bool, serde_json::Value, Option<String>)> = sqlx::query_as(
        "SELECT dnd_enabled, vip_contacts_json, custom_greeting_note \
         FROM inbound_context WHERE user_id = $1",
    )
    .bind(user_id)
    .fetch_optional(svc.db.pool())
    .await?;

    let Some((dnd_enabled, vip_val, custom_greeting_note)) = row else {
        return Ok(InboundContext::default());
    };
    let vip_contacts: Vec<VipContact> = serde_json::from_value(vip_val).unwrap_or_default();
    Ok(InboundContext {
        dnd_enabled,
        vip_contacts,
        custom_greeting_note,
    })
}

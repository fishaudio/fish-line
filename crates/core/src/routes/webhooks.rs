use crate::{
    crypto::{verify_fish_webhook_signature, verify_webhook_token},
    error::{AppError, AppResult},
    router::AppServices,
    routes::{
        calls::{consult_action_str, load_inbound_context},
        numbers::{ProvisionAreaOutcome, format_us_spoken_number, provision_number_for_area},
        onboarding::{build_onboarding_dynamic_vars, maybe_trigger_post_call_onboarding},
        profile::apply_profile_patch,
    },
};
use axum::{Json, body::Bytes, extract::State, http::HeaderMap};
use chrono::{DateTime, Duration as ChronoDuration, Utc};
use dashmap::DashMap;
use fish_line_protocol::{
    CallStatus, ConsultAction, OnboardingSseEvent, PendingConsultPayload, TranscriptTurn,
    UserProfilePatch, WsServerMsg,
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    sync::{Arc, OnceLock},
    time::Duration,
};
use uuid::Uuid;

const MAX_PAIRING_ATTEMPTS_PER_SESSION: u8 = 3;
static PAIRING_FAILED_ATTEMPTS: OnceLock<DashMap<String, u8>> = OnceLock::new();

fn pairing_attempts_map() -> &'static DashMap<String, u8> {
    PAIRING_FAILED_ATTEMPTS.get_or_init(DashMap::new)
}

/// Verifies either Fish HMAC (`X-Fish-Webhook-Signature`) or custom tool header (`X-Webhook-Token`).
fn verify_webhook_auth(svc: &AppServices, headers: &HeaderMap, raw_body: &[u8]) -> AppResult<()> {
    let secret = &svc.config.fish_webhook_secret;
    if let Some(sig) = headers
        .get("x-fish-webhook-signature")
        .and_then(|v| v.to_str().ok())
        && verify_fish_webhook_signature(secret, sig, raw_body)
    {
        return Ok(());
    }
    if let Some(tok) = headers.get("x-webhook-token").and_then(|v| v.to_str().ok())
        && verify_webhook_token(secret, tok)
    {
        return Ok(());
    }
    Err(AppError::Unauthorized("invalid webhook signature".into()))
}

#[derive(Debug, Default, Deserialize)]
struct ConversationInitCallFields {
    #[serde(default)]
    caller_number: Option<String>,
    #[serde(default)]
    dialed_number: Option<String>,
    #[serde(default)]
    called_number: Option<String>,
    #[serde(default)]
    to_number: Option<String>,
    #[serde(default)]
    agent_id: Option<String>,
    #[serde(default)]
    phone_number_id: Option<String>,
    #[serde(default)]
    session_id: Option<String>,
}

/// Supports Fish's canonical `{ event: "call.inbound", call: { ... } }` shape as well as flat payloads.
#[derive(Debug, Deserialize)]
struct ConversationInitPayload {
    #[serde(default)]
    call: Option<ConversationInitCallFields>,
    #[serde(flatten)]
    flat: ConversationInitCallFields,
}

fn non_empty(v: Option<String>) -> Option<String> {
    v.map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
}

/// Fast (<5ms) pre-call webhook for Fish inbound phone calls.
/// Creates/records the active inbound `calls` row when `session_id` is present so mid-call
/// `consult_personal_brain` tool calls match immediately, and returns scalar `dynamic_variables`.
pub async fn conversation_init(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    body: Bytes,
) -> AppResult<Json<Value>> {
    verify_webhook_auth(&svc, &headers, &body)?;
    let payload: ConversationInitPayload = serde_json::from_slice(&body)
        .map_err(|e| AppError::BadRequest(format!("bad json: {e}")))?;

    let fields = payload.call.unwrap_or(payload.flat);
    let caller_number = non_empty(fields.caller_number);
    let dialed = non_empty(fields.dialed_number)
        .or_else(|| non_empty(fields.called_number))
        .or_else(|| non_empty(fields.to_number));
    let phone_number_id = non_empty(fields.phone_number_id);
    let agent_id = non_empty(fields.agent_id);
    let session_id = non_empty(fields.session_id);

    // Check if the caller dialed the onboarding hotline (`user_calls_ai` mode).
    let is_onboarding_hotline = dialed.is_some()
        && svc
            .config
            .onboarding_dial_in_e164
            .as_deref()
            .is_some_and(|e164| Some(e164) == dialed.as_deref());
    let onboard_agent_user: Option<(String,)> = if let Some(ref aid) = agent_id {
        sqlx::query_as("SELECT id FROM users WHERE fish_onboard_agent_id = $1")
            .bind(aid)
            .fetch_optional(svc.db.pool())
            .await?
    } else {
        None
    };

    if is_onboarding_hotline || onboard_agent_user.is_some() {
        let matched: Option<(String, String)> = if let Some(ref caller) = caller_number {
            sqlx::query_as(
                "SELECT o.id, o.user_id \
                 FROM onboarding_sessions o \
                 JOIN users u ON u.id = o.user_id \
                 WHERE o.mode = 'user_calls_ai' \
                   AND o.fish_session_id IS NULL \
                   AND o.created_at > NOW() - INTERVAL '30 minutes' \
                   AND (o.caller_phone_e164 = $1 OR u.personal_phone_e164 = $1) \
                 ORDER BY o.created_at DESC LIMIT 1",
            )
            .bind(caller)
            .fetch_optional(svc.db.pool())
            .await?
        } else {
            None
        };

        if let Some((oid, uid)) = matched {
            if let Some(ref sid) = session_id {
                let _ = sqlx::query(
                    "UPDATE onboarding_sessions SET fish_session_id = $1, updated_at = NOW() \
                     WHERE id = $2 AND fish_session_id IS NULL",
                )
                .bind(sid)
                .bind(&oid)
                .execute(svc.db.pool())
                .await;

                let cid = Uuid::now_v7().to_string();
                let _ = sqlx::query(
                    "INSERT INTO calls \
                     (id, user_id, fish_session_id, direction, purpose, counterparty_e164, status) \
                     VALUES ($1, $2, $3, 'inbound', 'onboarding', $4, 'active') \
                     ON CONFLICT (fish_session_id) DO NOTHING",
                )
                .bind(&cid)
                .bind(&uid)
                .bind(sid)
                .bind(&caller_number)
                .execute(svc.db.pool())
                .await;
            }
            let mut vars =
                build_onboarding_dynamic_vars(&svc, Some(&uid), false, caller_number.as_deref())
                    .await?;
            vars.insert("onboarding_paired".into(), json!(true));
            return Ok(Json(json!({ "dynamic_variables": vars })));
        }

        let mut vars =
            build_onboarding_dynamic_vars(&svc, None, true, caller_number.as_deref()).await?;
        vars.insert("onboarding_paired".into(), json!(false));
        return Ok(Json(json!({ "dynamic_variables": vars })));
    }

    // Resolve owner & local phone number by fish_phone_number_id -> dialed_number -> agent_id.
    let mut resolved: Option<(String, Option<String>, Option<String>)> = None;

    if let Some(ref pn_id) = phone_number_id {
        resolved = sqlx::query_as(
            "SELECT u.id, u.display_name, p.id \
             FROM phone_numbers p JOIN users u ON u.id = p.user_id \
             WHERE p.fish_phone_number_id = $1 AND p.status = 'active'",
        )
        .bind(pn_id)
        .fetch_optional(svc.db.pool())
        .await?;
    }
    if resolved.is_none()
        && let Some(ref e164) = dialed
    {
        resolved = sqlx::query_as(
            "SELECT u.id, u.display_name, p.id \
             FROM phone_numbers p JOIN users u ON u.id = p.user_id \
             WHERE p.e164 = $1 AND p.status = 'active'",
        )
        .bind(e164)
        .fetch_optional(svc.db.pool())
        .await?;
    }
    if resolved.is_none()
        && let Some(ref aid) = agent_id
    {
        resolved = sqlx::query_as(
            "SELECT id, display_name, NULL::text FROM users WHERE fish_inbound_agent_id = $1",
        )
        .bind(aid)
        .fetch_optional(svc.db.pool())
        .await?;
    }

    let Some((user_id, display_name, local_phone_id)) = resolved else {
        return Ok(Json(json!({ "dynamic_variables": {} })));
    };

    // Seed the active inbound call row immediately so mid-call consults match `fish_session_id`.
    if let Some(ref sid) = session_id {
        let cid = Uuid::now_v7().to_string();
        let _ = sqlx::query(
            "INSERT INTO calls \
             (id, user_id, phone_number_id, fish_session_id, direction, purpose, counterparty_e164, status) \
             VALUES ($1, $2, $3, $4, 'inbound', 'reception', $5, 'active') \
             ON CONFLICT (fish_session_id) DO NOTHING",
        )
        .bind(&cid)
        .bind(&user_id)
        .bind(&local_phone_id)
        .bind(sid)
        .bind(&caller_number)
        .execute(svc.db.pool())
        .await;
    }

    let owner_name = display_name.unwrap_or_else(|| "the owner".into());
    let ctx = load_inbound_context(&svc, &user_id).await?;

    let caller_label = caller_number
        .as_deref()
        .and_then(|num| {
            ctx.vip_contacts
                .iter()
                .find(|v| v.phone_e164 == num)
                .map(|v| match &v.notes {
                    Some(n) if !n.is_empty() => format!("VIP contact: {} ({})", v.name, n),
                    _ => format!("VIP contact: {}", v.name),
                })
        })
        .unwrap_or_else(|| "Unknown caller".into());

    // Match recent outbound missions to the same number within 72h so callbacks have full context.
    let recent_outbound: Option<(Option<String>, Option<String>)> =
        if let Some(ref caller_num) = caller_number {
            sqlx::query_as(
                "SELECT summary, brief_markdown FROM calls \
                 WHERE user_id = $1 AND direction = 'outbound' AND counterparty_e164 = $2 \
                 AND created_at > NOW() - INTERVAL '72 hours' \
                 ORDER BY created_at DESC LIMIT 1",
            )
            .bind(&user_id)
            .bind(caller_num)
            .fetch_optional(svc.db.pool())
            .await?
        } else {
            None
        };

    let recent_outbound_summary = recent_outbound
        .and_then(|(summary, brief)| {
            summary.or_else(|| brief.map(|b| b.chars().take(240).collect()))
        })
        .unwrap_or_else(|| "None".into());

    let transfer_policy = if ctx.dnd_enabled {
        "Owner is currently in Do Not Disturb mode. Do not transfer; take a concise message."
    } else {
        "Screen spam politely; warm-transfer important or VIP callers with a short briefing."
    };

    Ok(Json(json!({
        "dynamic_variables": {
            "owner_name": owner_name,
            "owner_dnd": ctx.dnd_enabled,
            "caller_label": caller_label,
            "recent_outbound_summary": recent_outbound_summary,
            "transfer_policy": transfer_policy,
            "custom_greeting_note": ctx.custom_greeting_note.unwrap_or_default(),
        }
    })))
}

#[derive(Debug, Deserialize)]
struct ConsultWebhookPayload {
    session_id: String,
    question: String,
    #[serde(default)]
    context: Option<String>,
    #[serde(default)]
    dialed_number: Option<String>,
    #[serde(default)]
    caller_number: Option<String>,
}

/// Mid-call `consult_personal_brain` webhook (`execution_mode: "background"`, up to 240s).
/// Bridges directly to the user's connected `fish-line` CLI over WSS.
pub async fn consult_brain(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    body: Bytes,
) -> AppResult<Json<Value>> {
    verify_webhook_auth(&svc, &headers, &body)?;
    let payload: ConsultWebhookPayload = serde_json::from_slice(&body)
        .map_err(|e| AppError::BadRequest(format!("bad json: {e}")))?;

    let mut call_row: Option<(String, String, Option<String>, Option<Value>)> = sqlx::query_as(
        "SELECT id, user_id, counterparty_e164, transcript_json \
         FROM calls WHERE fish_session_id = $1",
    )
    .bind(&payload.session_id)
    .fetch_optional(svc.db.pool())
    .await?;

    // Fallback for inbound calls whose `conversation_init` timed out: resolve via dialed_number.
    if call_row.is_none()
        && let Some(ref dialed) = non_empty(payload.dialed_number)
        && let Some((uid, local_pn_id)) = sqlx::query_as::<_, (String, String)>(
            "SELECT user_id, id FROM phone_numbers WHERE e164 = $1 AND status = 'active'",
        )
        .bind(dialed)
        .fetch_optional(svc.db.pool())
        .await?
    {
        let cid = Uuid::now_v7().to_string();
        let caller = non_empty(payload.caller_number);
        let inserted: (String,) = sqlx::query_as(
            "INSERT INTO calls \
             (id, user_id, phone_number_id, fish_session_id, direction, purpose, counterparty_e164, status) \
             VALUES ($1, $2, $3, $4, 'inbound', 'reception', $5, 'active') \
             ON CONFLICT (fish_session_id) DO UPDATE SET status = calls.status \
             RETURNING id",
        )
        .bind(&cid)
        .bind(&uid)
        .bind(&local_pn_id)
        .bind(&payload.session_id)
        .bind(&caller)
        .fetch_one(svc.db.pool())
        .await?;
        call_row = Some((inserted.0, uid, caller, None));
    }

    let Some((call_id, user_id, counterparty, transcript_json)) = call_row else {
        return Ok(Json(json!({
            "status": "owner_unavailable",
            "action": "reply",
            "instruction": "Could not match this call session. Politely tell the other party you will confirm and follow up shortly."
        })));
    };

    let transcript_tail: Vec<TranscriptTurn> = transcript_json
        .and_then(|v| serde_json::from_value::<Vec<TranscriptTurn>>(v).ok())
        .map(|mut turns| {
            let start = turns.len().saturating_sub(6);
            turns.drain(start..).collect()
        })
        .unwrap_or_default();

    let request_id = Uuid::now_v7().to_string();
    let timeout_secs = 180u64;
    let expires_at = Utc::now() + ChronoDuration::seconds(timeout_secs as i64);
    let tail_json = serde_json::to_value(&transcript_tail).unwrap_or_else(|_| json!([]));

    sqlx::query(
        "INSERT INTO consult_requests \
         (id, call_id, question, context, transcript_tail_json, status) \
         VALUES ($1, $2, $3, $4, $5, 'pending')",
    )
    .bind(&request_id)
    .bind(&call_id)
    .bind(&payload.question)
    .bind(&payload.context)
    .bind(&tail_json)
    .execute(svc.db.pool())
    .await?;

    let ws_payload = PendingConsultPayload {
        request_id: request_id.clone(),
        call_id: call_id.clone(),
        counterparty,
        question: payload.question,
        context: payload.context,
        transcript_tail,
        expires_at,
    };

    let delivery = svc
        .consult_bus
        .request_consult(&user_id, ws_payload, Duration::from_secs(timeout_secs))
        .await?;

    match delivery {
        Some(res) => {
            sqlx::query(
                "UPDATE consult_requests \
                 SET routed_to = $1, reply_action = $2, reply_text = $3, status = 'answered', answered_at = NOW() \
                 WHERE id = $4",
            )
            .bind(&res.routed_to)
            .bind(consult_action_str(res.action))
            .bind(&res.text)
            .bind(&request_id)
            .execute(svc.db.pool())
            .await?;

            let instruction = match res.action {
                ConsultAction::Reply => res.text,
                ConsultAction::TransferToOwner => format!(
                    "Immediately invoke `_transfer_call` to warm-transfer to Owner Mobile. Briefing: {}",
                    res.text
                ),
                ConsultAction::Hangup => {
                    format!("Politely conclude and end the call now. Note: {}", res.text)
                }
            };

            Ok(Json(json!({
                "status": "answered",
                "action": consult_action_str(res.action),
                "instruction": instruction
            })))
        }
        None => {
            sqlx::query(
                "UPDATE consult_requests SET routed_to = 'offline_fallback', status = 'timed_out' WHERE id = $1",
            )
            .bind(&request_id)
            .execute(svc.db.pool())
            .await?;

            Ok(Json(json!({
                "status": "owner_unavailable",
                "action": "reply",
                "instruction": "Your owner's terminal is currently offline or did not respond in time. Politely tell the other party you need to confirm and will call them back shortly, or warm-transfer if urgent."
            })))
        }
    }
}

#[derive(Debug, Deserialize)]
struct FishWebhookSessionNode {
    #[serde(default)]
    id: Option<String>,
    #[serde(default, rename = "_id")]
    mongo_id: Option<String>,
    #[serde(default)]
    session_id: Option<String>,
    #[serde(default)]
    agent_id: Option<String>,
    #[serde(default)]
    direction: Option<String>,
    #[serde(default)]
    status: Option<String>,
    #[serde(default)]
    caller_number: Option<String>,
    #[serde(default)]
    duration_seconds: Option<i64>,
    #[serde(default)]
    metadata: Option<Value>,
}

#[derive(Debug, Deserialize)]
struct FishConversationItem {
    #[serde(rename = "type", default)]
    item_type: Option<String>,
    #[serde(default)]
    role: Option<String>,
    #[serde(default)]
    content: Option<String>,
    #[serde(default)]
    text: Option<String>,
    #[serde(default)]
    started_at: Option<DateTime<Utc>>,
    #[serde(default)]
    ended_at: Option<DateTime<Utc>>,
}

/// Handles all 3 Fish post-call webhook event kinds:
/// - `phone_call.dial_finished`
/// - `call.ended`
/// - `call.analyzed` (carries `analysis.summary` and `items[]`)
///
/// Also accepts simplified flat payloads for internal tests.
#[derive(Debug, Deserialize)]
struct PostCallPayload {
    #[serde(default)]
    event: Option<String>,
    #[serde(default)]
    session: Option<FishWebhookSessionNode>,
    #[serde(default)]
    session_id: Option<String>,
    #[serde(default)]
    agent_id: Option<String>,
    #[serde(default)]
    direction: Option<String>,
    #[serde(default)]
    caller: Option<String>,
    #[serde(default)]
    status: Option<String>,
    #[serde(default)]
    dial_status: Option<String>,
    #[serde(default)]
    duration_ms: Option<i64>,
    #[serde(default)]
    summary: Option<String>,
    #[serde(default)]
    items: Option<Vec<FishConversationItem>>,
    #[serde(default)]
    transcript: Vec<TranscriptTurn>,
    #[serde(default)]
    analysis: Option<Value>,
}

/// Post-call archival webhook from Fish Agent Platform.
pub async fn post_call(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    body: Bytes,
) -> AppResult<Json<Value>> {
    verify_webhook_auth(&svc, &headers, &body)?;
    let payload: PostCallPayload = serde_json::from_slice(&body)
        .map_err(|e| AppError::BadRequest(format!("bad json: {e}")))?;

    let session_id = payload
        .session
        .as_ref()
        .and_then(|s| {
            non_empty(s.session_id.clone())
                .or_else(|| non_empty(s.id.clone()))
                .or_else(|| non_empty(s.mongo_id.clone()))
        })
        .or_else(|| non_empty(payload.session_id))
        .ok_or_else(|| AppError::BadRequest("post_call missing session.session_id".into()))?;

    let meta_call_id = payload
        .session
        .as_ref()
        .and_then(|s| s.metadata.as_ref())
        .and_then(|m| m.get("call_id"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);

    let meta_onboarding_id = payload
        .session
        .as_ref()
        .and_then(|s| s.metadata.as_ref())
        .and_then(|m| m.get("onboarding_id"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);

    let agent_id = payload
        .session
        .as_ref()
        .and_then(|s| s.agent_id.clone())
        .or(payload.agent_id);
    let direction = payload
        .session
        .as_ref()
        .and_then(|s| s.direction.clone())
        .or(payload.direction);
    let caller = non_empty(
        payload
            .session
            .as_ref()
            .and_then(|s| s.caller_number.clone())
            .or(payload.caller),
    );
    let duration_ms = payload.duration_ms.or_else(|| {
        payload
            .session
            .as_ref()
            .and_then(|s| s.duration_seconds)
            .map(|s| s * 1000)
    });

    // Extract transcript from canonical `items` (type == "message") or flat `transcript`.
    let turns: Vec<TranscriptTurn> = if let Some(items) = payload.items {
        items
            .into_iter()
            .filter(|i| i.item_type.as_deref().unwrap_or("message") == "message")
            .filter_map(|i| {
                let role = i.role?;
                let text = i.content.or(i.text)?;
                Some(TranscriptTurn {
                    role,
                    text,
                    started_at: i.started_at,
                    ended_at: i.ended_at,
                })
            })
            .collect()
    } else {
        payload.transcript
    };

    let summary = payload.summary.or_else(|| {
        payload
            .analysis
            .as_ref()
            .and_then(|a| a.get("summary"))
            .and_then(Value::as_str)
            .map(String::from)
    });

    let event_kind = payload.event.as_deref().unwrap_or("call.ended");

    // `phone_call.dial_finished` with `answered` moves call to `active` without ending it.
    if event_kind == "phone_call.dial_finished"
        && payload.dial_status.as_deref() == Some("answered")
    {
        let _ = sqlx::query(
            "UPDATE calls \
             SET status = 'active', fish_session_id = COALESCE(fish_session_id, $1) \
             WHERE (fish_session_id = $1 OR ($2::text IS NOT NULL AND id = $2)) \
             AND status = 'queued'",
        )
        .bind(&session_id)
        .bind(&meta_call_id)
        .execute(svc.db.pool())
        .await;
        return Ok(Json(json!({ "ok": true, "event": event_kind })));
    }

    let final_status = match (
        event_kind,
        payload.dial_status.as_deref(),
        payload
            .session
            .as_ref()
            .and_then(|s| s.status.as_deref())
            .or(payload.status.as_deref()),
    ) {
        ("phone_call.dial_finished", Some("busy" | "no_answer" | "failed"), _) => "failed",
        (_, _, Some("failed")) => "failed",
        _ => "completed",
    };

    let is_analyzed = event_kind == "call.analyzed";

    // Only pass transcript JSON when non-empty so events without items never clobber it.
    // On `call.analyzed` with 0 turns, coalesce NULL -> `[]` so SubscribeCall knows analysis landed.
    let transcript_opt: Option<Value> = if turns.is_empty() {
        None
    } else {
        Some(serde_json::to_value(&turns).unwrap_or_else(|_| json!([])))
    };

    #[derive(sqlx::FromRow)]
    struct UpdatedCallRow {
        id: String,
        user_id: String,
        purpose: String,
        status: String,
        duration_ms: Option<i64>,
        transcript_json: Option<Value>,
        summary: Option<String>,
    }

    let existing: Option<UpdatedCallRow> = sqlx::query_as(
        "UPDATE calls \
         SET status = CASE WHEN status = 'failed' THEN 'failed' ELSE $1 END, \
             fish_session_id = COALESCE(fish_session_id, $6), \
             duration_ms = COALESCE($2, duration_ms), \
             summary = COALESCE($3, summary), \
             transcript_json = CASE \
                 WHEN $4 IS NOT NULL THEN $4 \
                 WHEN $8 THEN COALESCE(transcript_json, '[]'::jsonb) \
                 ELSE transcript_json \
             END, \
             analysis_json = COALESCE($5, analysis_json), \
             ended_at = COALESCE(ended_at, NOW()) \
         WHERE fish_session_id = $6 OR ($7::text IS NOT NULL AND id = $7) \
         RETURNING id, user_id, purpose, status, duration_ms, transcript_json, summary",
    )
    .bind(final_status)
    .bind(duration_ms)
    .bind(&summary)
    .bind(&transcript_opt)
    .bind(&payload.analysis)
    .bind(&session_id)
    .bind(&meta_call_id)
    .bind(is_analyzed)
    .fetch_optional(svc.db.pool())
    .await?;

    let (
        call_id,
        user_id,
        persisted_purpose,
        persisted_status,
        persisted_duration_ms,
        persisted_turns,
        persisted_summary,
    ) = match existing {
        Some(row) => {
            let stored: Vec<TranscriptTurn> = row
                .transcript_json
                .and_then(|v| serde_json::from_value(v).ok())
                .unwrap_or_default();
            (
                row.id,
                row.user_id,
                row.purpose,
                row.status,
                row.duration_ms,
                stored,
                row.summary,
            )
        }
        None => {
            let owner: Option<(String, String)> = if let Some(ref aid) = agent_id {
                let inbound: Option<(String,)> =
                    sqlx::query_as("SELECT id FROM users WHERE fish_inbound_agent_id = $1")
                        .bind(aid)
                        .fetch_optional(svc.db.pool())
                        .await?;
                match inbound {
                    Some((uid,)) => Some((uid, "reception".to_string())),
                    None => sqlx::query_as::<_, (String,)>(
                        "SELECT id FROM users WHERE fish_onboard_agent_id = $1",
                    )
                    .bind(aid)
                    .fetch_optional(svc.db.pool())
                    .await?
                    .map(|(uid,)| (uid, "onboarding".to_string())),
                }
            } else {
                None
            };
            let Some((uid, fallback_purpose)) = owner else {
                return Ok(Json(json!({ "ok": true, "matched": false })));
            };

            let cid = Uuid::now_v7().to_string();
            let dir = direction.as_deref().unwrap_or("inbound");
            let insert_transcript = transcript_opt
                .clone()
                .or_else(|| is_analyzed.then(|| json!([])));
            sqlx::query(
                "INSERT INTO calls \
                 (id, user_id, fish_session_id, direction, purpose, counterparty_e164, \
                  status, summary, transcript_json, analysis_json, duration_ms, ended_at) \
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())",
            )
            .bind(&cid)
            .bind(&uid)
            .bind(&session_id)
            .bind(dir)
            .bind(&fallback_purpose)
            .bind(&caller)
            .bind(final_status)
            .bind(&summary)
            .bind(&insert_transcript)
            .bind(&payload.analysis)
            .bind(duration_ms)
            .execute(svc.db.pool())
            .await?;
            (
                cid,
                uid,
                fallback_purpose,
                final_status.to_string(),
                duration_ms,
                turns,
                summary,
            )
        }
    };

    // Trigger post-call auto voice cloning + 30s EN/ES sample generation on `call.analyzed`
    // (arriving after recording egress settles). Do not pass the full call transcript as `texts`
    // because Fish skips ASR when `texts` is given, which would mismatch our silence-trimmed 35s clip.
    if persisted_status == "completed"
        && is_analyzed
        && (persisted_purpose == "onboarding" || meta_onboarding_id.is_some())
    {
        maybe_trigger_post_call_onboarding(svc.clone(), session_id.clone(), meta_onboarding_id)
            .await;
    }

    // Publish CallEnded only when transcript/analysis is ready (`call.analyzed`, sent for every
    // answered call even when analysis is disabled) or on a failed dial (`phone_call.dial_finished`),
    // so `fish-line wait` does not exit early on `call.ended` with an empty transcript.
    let should_publish_ended =
        is_analyzed || (event_kind == "phone_call.dial_finished" && persisted_status == "failed");

    if should_publish_ended {
        svc.consult_bus
            .publish_call_event(
                &user_id,
                &call_id,
                WsServerMsg::CallEnded {
                    call_id: call_id.clone(),
                    status: if persisted_status == "failed" {
                        CallStatus::Failed
                    } else {
                        CallStatus::Completed
                    },
                    duration_ms: persisted_duration_ms,
                    summary: persisted_summary,
                    transcript: persisted_turns,
                },
            )
            .await;
    }

    Ok(Json(json!({ "ok": true, "call_id": call_id })))
}

#[derive(Debug, Deserialize)]
struct OnboardingToolPayload {
    session_id: String,
    #[serde(default)]
    pairing_code: Option<String>,
    #[serde(default)]
    full_name: Option<String>,
    #[serde(default)]
    preferred_name: Option<String>,
    #[serde(default)]
    zip_code: Option<String>,
    #[serde(default)]
    email: Option<String>,
    #[serde(default)]
    preferred_area_code: Option<String>,
    #[serde(default)]
    voice_clone_consent: Option<Value>,
}

fn parse_flexible_bool(v: Option<&Value>) -> Option<bool> {
    match v? {
        Value::Bool(b) => Some(*b),
        Value::String(s) => match s.trim().to_ascii_lowercase().as_str() {
            "true" | "yes" | "1" => Some(true),
            "false" | "no" | "0" => Some(false),
            _ => None,
        },
        Value::Number(n) => n.as_i64().map(|i| i != 0),
        _ => None,
    }
}

/// Cleans string parameters delivered through Fish webhook `body_template`, ignoring empty
/// values, literal `"null"`/`"none"`, and unexpanded `{{...}}` template placeholders.
fn clean_tool_str(v: Option<String>) -> Option<String> {
    let trimmed = v?.trim().to_string();
    if trimmed.is_empty()
        || trimmed.contains("{{")
        || trimmed.eq_ignore_ascii_case("null")
        || trimmed.eq_ignore_ascii_case("none")
    {
        return None;
    }
    Some(trimmed)
}

enum ResolvedOnboardingSession {
    Found {
        onboarding_id: String,
        user_id: String,
    },
    Reply(Value),
}

async fn resolve_onboarding_session(
    svc: &AppServices,
    session_id: &str,
    pairing_code: Option<String>,
) -> AppResult<ResolvedOnboardingSession> {
    let mut resolved: Option<(String, String)> = sqlx::query_as(
        "SELECT id, user_id FROM onboarding_sessions \
         WHERE fish_session_id = $1 ORDER BY created_at DESC LIMIT 1",
    )
    .bind(session_id)
    .fetch_optional(svc.db.pool())
    .await?;

    if resolved.is_none()
        && let Some(code) = clean_tool_str(pairing_code)
    {
        let attempts_map = pairing_attempts_map();
        let prior_failures = attempts_map
            .get(session_id)
            .map(|v| *v.value())
            .unwrap_or(0);
        if prior_failures >= MAX_PAIRING_ATTEMPTS_PER_SESSION {
            return Ok(ResolvedOnboardingSession::Reply(json!({
                "ok": false,
                "locked": true,
                "instruction": "Too many invalid pairing codes on this call. Please ask the user to start a fresh onboarding session from the Fish Line web app."
            })));
        }

        let valid_format = code.len() == 6 && code.bytes().all(|b| b.is_ascii_digit());
        let bound: Option<(String, String)> = if valid_format {
            sqlx::query_as(
                "UPDATE onboarding_sessions \
                 SET fish_session_id = $1, updated_at = NOW() \
                 WHERE id = ( \
                     SELECT id FROM onboarding_sessions \
                     WHERE pairing_code = $2 \
                       AND fish_session_id IS NULL \
                       AND created_at > NOW() - INTERVAL '30 minutes' \
                     ORDER BY created_at DESC LIMIT 1 \
                 ) \
                 RETURNING id, user_id",
            )
            .bind(session_id)
            .bind(&code)
            .fetch_optional(svc.db.pool())
            .await?
        } else {
            None
        };

        if let Some((oid, uid)) = bound {
            attempts_map.remove(session_id);
            let cid = Uuid::now_v7().to_string();
            let _ = sqlx::query(
                "INSERT INTO calls \
                 (id, user_id, fish_session_id, direction, purpose, status) \
                 VALUES ($1, $2, $3, 'inbound', 'onboarding', 'active') \
                 ON CONFLICT (fish_session_id) DO NOTHING",
            )
            .bind(&cid)
            .bind(&uid)
            .bind(session_id)
            .execute(svc.db.pool())
            .await;
            resolved = Some((oid, uid));
        } else {
            // Bound map size defensively before inserting.
            if attempts_map.len() > 10_000 {
                attempts_map.clear();
            }
            let new_count = prior_failures.saturating_add(1);
            attempts_map.insert(session_id.to_string(), new_count);
            let remaining = MAX_PAIRING_ATTEMPTS_PER_SESSION.saturating_sub(new_count);
            return Ok(ResolvedOnboardingSession::Reply(json!({
                "ok": false,
                "locked": remaining == 0,
                "instruction": if remaining == 0 {
                    "Too many invalid pairing codes on this call. Please end the call and start a fresh onboarding session."
                } else {
                    "That 6-digit pairing code did not match. Ask the user to repeat the 6-digit code shown on their screen."
                }
            })));
        }
    }

    if resolved.is_none()
        && let Some((uid,)) =
            sqlx::query_as::<_, (String,)>("SELECT user_id FROM calls WHERE fish_session_id = $1")
                .bind(session_id)
                .fetch_optional(svc.db.pool())
                .await?
    {
        resolved = sqlx::query_as(
            "SELECT id, user_id FROM onboarding_sessions \
             WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1",
        )
        .bind(&uid)
        .fetch_optional(svc.db.pool())
        .await?;
    }

    match resolved {
        Some((onboarding_id, user_id)) => Ok(ResolvedOnboardingSession::Found {
            onboarding_id,
            user_id,
        }),
        None => Ok(ResolvedOnboardingSession::Reply(json!({
            "ok": false,
            "instruction": "Could not match an active onboarding session. If the user dialed in, ask them for the 6-digit pairing code shown on their Fish Line screen."
        }))),
    }
}

/// Handles `save_onboarding_profile` tool calls from Fish's `fish-line-onboarding` voice agent,
/// persisting collected profile fields & voice clone consent and broadcasting SSE updates.
pub async fn onboarding_tool(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    body: Bytes,
) -> AppResult<Json<Value>> {
    verify_webhook_auth(&svc, &headers, &body)?;
    let payload: OnboardingToolPayload = serde_json::from_slice(&body)
        .map_err(|e| AppError::BadRequest(format!("bad json: {e}")))?;

    let session_id = payload.session_id.trim().to_string();
    if session_id.is_empty() {
        return Err(AppError::BadRequest("session_id is required".into()));
    }

    let (onboarding_id, user_id) =
        match resolve_onboarding_session(&svc, &session_id, payload.pairing_code).await? {
            ResolvedOnboardingSession::Found {
                onboarding_id,
                user_id,
            } => (onboarding_id, user_id),
            ResolvedOnboardingSession::Reply(reply) => return Ok(Json(reply)),
        };

    let full_name = clean_tool_str(payload.full_name);
    let preferred_name = clean_tool_str(payload.preferred_name);
    let zip_code = clean_tool_str(payload.zip_code);
    let email = clean_tool_str(payload.email);
    let preferred_area_code = clean_tool_str(payload.preferred_area_code);
    let voice_clone_consent = parse_flexible_bool(payload.voice_clone_consent.as_ref());

    let mut saved_fields = Vec::new();
    let mut patch = UserProfilePatch::default();
    if let Some(v) = full_name {
        saved_fields.push("full_name".to_string());
        patch.full_name = Some(Some(v));
    }
    if let Some(v) = preferred_name {
        saved_fields.push("preferred_name".to_string());
        patch.preferred_name = Some(Some(v));
    }
    if let Some(v) = zip_code {
        saved_fields.push("zip_code".to_string());
        patch.zip_code = Some(Some(v));
    }
    if let Some(v) = email {
        saved_fields.push("email".to_string());
        patch.email = Some(Some(v));
    }
    if let Some(ref area) = preferred_area_code {
        saved_fields.push("preferred_area_code".to_string());
        let mut accounts = std::collections::BTreeMap::new();
        accounts.insert("preferred_area_code".to_string(), Some(area.clone()));
        patch.accounts = Some(accounts);
    }

    if !saved_fields.is_empty() {
        apply_profile_patch(&svc, &user_id, patch).await?;
    }

    if let Some(consent) = voice_clone_consent {
        sqlx::query(
            "UPDATE onboarding_sessions \
             SET voice_clone_consent = $1, voice_clone_consent_answered = TRUE, updated_at = NOW() \
             WHERE id = $2",
        )
        .bind(consent)
        .bind(&onboarding_id)
        .execute(svc.db.pool())
        .await?;
    }

    let current_consent: bool =
        sqlx::query_scalar("SELECT voice_clone_consent FROM onboarding_sessions WHERE id = $1")
            .bind(&onboarding_id)
            .fetch_one(svc.db.pool())
            .await?;

    let existing_e164: Option<String> = sqlx::query_scalar(
        "SELECT e164 FROM phone_numbers \
         WHERE user_id = $1 AND status = 'active' \
         ORDER BY created_at ASC LIMIT 1",
    )
    .bind(&user_id)
    .fetch_optional(svc.db.pool())
    .await?;

    svc.onboarding_events.publish(
        &onboarding_id,
        OnboardingSseEvent::ProfileUpdated {
            onboarding_id: onboarding_id.clone(),
            fields: saved_fields.clone(),
            voice_clone_consent: current_consent,
        },
    );

    Ok(Json(json!({
        "ok": true,
        "onboarding_id": onboarding_id,
        "saved_fields": saved_fields,
        "voice_clone_consent": current_consent,
        "has_phone_number": existing_e164.is_some(),
        "existing_phone_number": existing_e164.as_deref().map(format_us_spoken_number).unwrap_or_default()
    })))
}

#[derive(Debug, Deserialize)]
struct OnboardingNumberToolPayload {
    session_id: String,
    #[serde(default)]
    pairing_code: Option<String>,
    #[serde(default)]
    area_code: Option<String>,
    #[serde(default)]
    allow_fallback_area: Option<Value>,
}

/// Handles `claim_phone_number` tool calls from Fish's `fish-line-onboarding` voice agent,
/// provisioning and assigning a personal US Fish Line phone number mid-call when the caller
/// does not already own one.
pub async fn onboarding_number_tool(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    body: Bytes,
) -> AppResult<Json<Value>> {
    verify_webhook_auth(&svc, &headers, &body)?;
    let payload: OnboardingNumberToolPayload = serde_json::from_slice(&body)
        .map_err(|e| AppError::BadRequest(format!("bad json: {e}")))?;

    let session_id = payload.session_id.trim().to_string();
    if session_id.is_empty() {
        return Err(AppError::BadRequest("session_id is required".into()));
    }

    let (onboarding_id, user_id) =
        match resolve_onboarding_session(&svc, &session_id, payload.pairing_code).await? {
            ResolvedOnboardingSession::Found {
                onboarding_id,
                user_id,
            } => (onboarding_id, user_id),
            ResolvedOnboardingSession::Reply(reply) => return Ok(Json(reply)),
        };

    // Fast path: never buy a second number if the user already owns an active Fish Line number.
    if let Some(existing_e164) = sqlx::query_scalar::<_, String>(
        "SELECT e164 FROM phone_numbers \
         WHERE user_id = $1 AND status = 'active' \
         ORDER BY created_at ASC LIMIT 1",
    )
    .bind(&user_id)
    .fetch_optional(svc.db.pool())
    .await?
    {
        let spoken = format_us_spoken_number(&existing_e164);
        return Ok(Json(json!({
            "ok": true,
            "status": "already_owned",
            "already_owned": true,
            "phone_number": existing_e164,
            "spoken_number": spoken,
            "instruction": format!(
                "The caller already owns Fish Line number {spoken}. Confirm it briefly if helpful and continue without claiming another number."
            )
        })));
    }

    let area_code = clean_tool_str(payload.area_code);
    let allow_fallback = parse_flexible_bool(payload.allow_fallback_area.as_ref()).unwrap_or(false);

    if let Some(ref area) = area_code
        && !(area.len() == 3 && area.bytes().all(|b| b.is_ascii_digit()))
    {
        return Ok(Json(json!({
            "ok": false,
            "status": "invalid_area_code",
            "instruction": "area_code must be a 3-digit US area code such as 240, 415, or 212. Convert the caller's city to its 3-digit US area code and call claim_phone_number again."
        })));
    }

    if area_code.is_none() && !allow_fallback {
        return Ok(Json(json!({
            "ok": false,
            "status": "missing_area_code",
            "instruction": "Ask the caller which 3-digit US area code or US city they want, or call claim_phone_number with allow_fallback_area set to true if they said any US number is fine."
        })));
    }

    enum NumberClaimTaskOutcome {
        Owned {
            e164: String,
            already_owned: bool,
            area_code: Option<String>,
        },
        AreaUnavailable(String),
        Failed(AppError),
    }

    // Run lock + purchase + DB insert + SSE broadcast inside a detached task so a dropped
    // request (20s webhook timeout or client disconnect) cannot cancel between the upstream
    // purchase and the local INSERT; any retry awaits the lock and returns `already_owned`.
    let svc_bg = svc.clone();
    let user_id_bg = user_id.clone();
    let onboarding_id_bg = onboarding_id.clone();
    let area_code_bg = area_code.clone();
    let task_res = tokio::spawn(async move {
        let lock_key = format!("fish-line:auto-provision:{user_id_bg}");
        let mut lock_tx = svc_bg.db.pool().begin().await?;
        sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))")
            .bind(&lock_key)
            .execute(&mut *lock_tx)
            .await?;

        let outcome: AppResult<NumberClaimTaskOutcome> = async {
            if let Some(existing_e164) = sqlx::query_scalar::<_, String>(
                "SELECT e164 FROM phone_numbers \
                 WHERE user_id = $1 AND status = 'active' \
                 ORDER BY created_at ASC LIMIT 1",
            )
            .bind(&user_id_bg)
            .fetch_optional(svc_bg.db.pool())
            .await?
            {
                return Ok(NumberClaimTaskOutcome::Owned {
                    e164: existing_e164,
                    already_owned: true,
                    area_code: None,
                });
            }

            match provision_number_for_area(
                &svc_bg,
                &user_id_bg,
                area_code_bg.as_deref(),
                allow_fallback,
            )
            .await
            {
                Ok(ProvisionAreaOutcome::Provisioned(num)) => {
                    let current_consent: bool = sqlx::query_scalar(
                        "SELECT voice_clone_consent FROM onboarding_sessions WHERE id = $1",
                    )
                    .bind(&onboarding_id_bg)
                    .fetch_optional(svc_bg.db.pool())
                    .await?
                    .unwrap_or(false);

                    svc_bg.onboarding_events.publish(
                        &onboarding_id_bg,
                        OnboardingSseEvent::ProfileUpdated {
                            onboarding_id: onboarding_id_bg.clone(),
                            fields: vec!["phone_number".into()],
                            voice_clone_consent: current_consent,
                        },
                    );

                    Ok(NumberClaimTaskOutcome::Owned {
                        e164: num.e164,
                        already_owned: false,
                        area_code: num.area_code,
                    })
                }
                Ok(ProvisionAreaOutcome::AreaUnavailable(area)) => {
                    Ok(NumberClaimTaskOutcome::AreaUnavailable(area))
                }
                Err(err) => Ok(NumberClaimTaskOutcome::Failed(err)),
            }
        }
        .await;

        let _ = lock_tx.commit().await;
        outcome
    })
    .await
    .map_err(|e| AppError::Internal(anyhow::anyhow!("number claim task aborted: {e}")))??;

    match task_res {
        NumberClaimTaskOutcome::Owned {
            e164,
            already_owned,
            area_code: assigned_area,
        } => {
            let spoken = format_us_spoken_number(&e164);
            Ok(Json(json!({
                "ok": true,
                "status": if already_owned { "already_owned" } else { "provisioned" },
                "already_owned": already_owned,
                "phone_number": e164,
                "spoken_number": spoken,
                "area_code": assigned_area,
                "instruction": if already_owned {
                    format!("The caller already owns Fish Line number {spoken}. Let them know briefly and move on.")
                } else {
                    format!("Confirm their newly assigned Fish Line number {spoken} briefly and move on to the voice-cloning step.")
                }
            })))
        }
        NumberClaimTaskOutcome::AreaUnavailable(requested) => Ok(Json(json!({
            "ok": false,
            "status": "area_unavailable",
            "area_code": requested,
            "instruction": format!(
                "No US phone numbers are currently available in area code {requested}. Offer to try a nearby US area code, buy and assign any available US number (with allow_fallback_area: true), or skip and choose later on the Fish Line website."
            )
        }))),
        NumberClaimTaskOutcome::Failed(AppError::QuotaExceeded(msg)) => Ok(Json(json!({
            "ok": false,
            "status": "quota_exceeded",
            "instruction": format!(
                "Could not assign a phone number right now ({msg}). Let the caller know they can pick a number later on the Fish Line website, and continue to voice setup."
            )
        }))),
        NumberClaimTaskOutcome::Failed(err) => {
            tracing::warn!(%user_id, %onboarding_id, error = %err, "onboarding claim_phone_number failed");
            Ok(Json(json!({
                "ok": false,
                "status": "unavailable",
                "instruction": "Could not assign a phone number right now. Let the caller know they can pick one on the Fish Line website after this call, and continue to voice setup."
            })))
        }
    }
}

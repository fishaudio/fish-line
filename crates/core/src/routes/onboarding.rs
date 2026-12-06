use crate::{
    error::{AppError, AppResult},
    fish::{FishCreatePhoneCallRequest, FishCreateWebSessionRequest, FishSessionOverrides},
    provisioner::{ensure_user_agents, sync_owner_transfer_destination},
    router::AppServices,
    routes::{
        auth::require_user,
        numbers::{auto_provision_user_number, extract_nanp_area_code, format_us_spoken_number},
        profile::load_user_profile,
    },
    samples::{
        SAMPLE_SCENARIO_TITLE, generate_onboarding_samples, prepare_voice_sample_for_cloning,
    },
};
use axum::{
    Json,
    extract::{Multipart, Path, State},
    http::{HeaderMap, StatusCode, header},
    response::{
        IntoResponse, Response,
        sse::{Event, KeepAlive, Sse},
    },
};
use dashmap::DashMap;
use fish_line_protocol::{
    Language, OnboardingMode, OnboardingSamplesResponse, OnboardingSessionStatus,
    OnboardingSseEvent, OnboardingStartRequest, OnboardingStartResponse, TestCallPhoneResponse,
    TestCallRequest, TestCallWebResponse, VoiceCloneStatus, VoiceMode, VoiceUploadResponse,
    is_valid_e164,
};
use futures_util::stream::{self, Stream};
use rand::Rng;
use serde_json::{Value, json};
use std::{collections::BTreeMap, convert::Infallible, sync::Arc, time::Duration};
use tokio::sync::broadcast;
use tracing::{info, warn};
use uuid::Uuid;

const MAX_VOICE_UPLOAD_BYTES: usize = 25 * 1024 * 1024;
const MAX_RECORDING_POLL_ATTEMPTS: usize = 45;
/// Require at least 10 seconds of voiced caller speech before auto-cloning after a call,
/// so an early drop right after consent never overwrites a good voice with a 2-second clip.
const MIN_POST_CALL_VOICED_MS: usize = 10_000;

/// In-process broadcast hub pushing live onboarding progress events over SSE.
#[derive(Default)]
pub struct OnboardingEventHub {
    channels: DashMap<String, broadcast::Sender<OnboardingSseEvent>>,
}

impl OnboardingEventHub {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn subscribe(&self, onboarding_id: &str) -> broadcast::Receiver<OnboardingSseEvent> {
        let sender = self
            .channels
            .entry(onboarding_id.to_string())
            .or_insert_with(|| broadcast::channel(32).0)
            .clone();
        sender.subscribe()
    }

    pub fn publish(&self, onboarding_id: &str, event: OnboardingSseEvent) {
        if let Some(sender) = self.channels.get(onboarding_id) {
            let _ = sender.send(event);
            if sender.receiver_count() == 0 {
                drop(sender);
                self.channels.remove(onboarding_id);
            }
        }
    }
}

#[derive(sqlx::FromRow)]
struct OnboardingRow {
    id: String,
    mode: String,
    language: String,
    fish_session_id: Option<String>,
    pairing_code: Option<String>,
    voice_clone_consent: bool,
    voice_clone_status: String,
    sample_en_key: Option<String>,
    sample_es_key: Option<String>,
    error_message: Option<String>,
    default_voice_id: Option<String>,
}

fn parse_language_db(s: &str) -> Language {
    match s {
        "es" => Language::Es,
        _ => Language::En,
    }
}

async fn load_onboarding_status(
    svc: &AppServices,
    user_id: &str,
    onboarding_id: &str,
) -> AppResult<OnboardingSessionStatus> {
    let row: OnboardingRow = sqlx::query_as(
        "SELECT o.id, o.mode, o.language, o.fish_session_id, o.pairing_code, \
         o.voice_clone_consent, o.voice_clone_status, o.sample_en_key, o.sample_es_key, \
         o.error_message, u.default_voice_id \
         FROM onboarding_sessions o \
         JOIN users u ON u.id = o.user_id \
         WHERE o.id = $1 AND o.user_id = $2",
    )
    .bind(onboarding_id)
    .bind(user_id)
    .fetch_optional(svc.db.pool())
    .await?
    .ok_or_else(|| AppError::NotFound("onboarding session not found".into()))?;

    let sample_en_url = row.sample_en_key.as_deref().map(|k| {
        svc.sample_storage
            .public_url(&svc.config.public_base_url, k)
    });
    let sample_es_url = row.sample_es_key.as_deref().map(|k| {
        svc.sample_storage
            .public_url(&svc.config.public_base_url, k)
    });

    let mode = OnboardingMode::from_db(&row.mode);
    let dial_in_number = if mode == OnboardingMode::UserCallsAi {
        svc.config.onboarding_dial_in_e164.clone()
    } else {
        None
    };

    Ok(OnboardingSessionStatus {
        onboarding_id: row.id,
        mode,
        language: parse_language_db(&row.language),
        fish_session_id: row.fish_session_id,
        dial_in_number,
        pairing_code: row.pairing_code,
        voice_clone_consent: row.voice_clone_consent,
        voice_clone_status: VoiceCloneStatus::from_db(&row.voice_clone_status),
        voice_id: row.default_voice_id,
        sample_en_url,
        sample_es_url,
        error_message: row.error_message,
    })
}

async fn ensure_user_phone_number(
    svc: &Arc<AppServices>,
    user_id: &str,
    preferred_area_code: Option<&str>,
) -> AppResult<(String, String, Option<String>)> {
    if let Some((local_id, fish_id)) = sqlx::query_as::<_, (String, String)>(
        "SELECT id, fish_phone_number_id FROM phone_numbers \
         WHERE user_id = $1 AND status = 'active' \
         ORDER BY created_at ASC LIMIT 1",
    )
    .bind(user_id)
    .fetch_optional(svc.db.pool())
    .await?
    {
        return Ok((local_id, fish_id, None));
    }

    // Run lock + purchase + DB insert in a detached task so a dropped HTTP request
    // (client disconnect / proxy timeout) cannot cancel between the upstream purchase and
    // the local INSERT; the transaction-scoped advisory lock always releases when the task
    // finishes, and any concurrent or follow-up request sees the persisted number.
    let svc_bg = svc.clone();
    let user_id_bg = user_id.to_string();
    let area_bg = preferred_area_code.map(String::from);
    tokio::spawn(async move {
        let lock_key = format!("fish-line:auto-provision:{user_id_bg}");
        let mut lock_tx = svc_bg.db.pool().begin().await?;
        sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))")
            .bind(&lock_key)
            .execute(&mut *lock_tx)
            .await?;

        let result = async {
            if let Some((local_id, fish_id)) = sqlx::query_as::<_, (String, String)>(
                "SELECT id, fish_phone_number_id FROM phone_numbers \
                 WHERE user_id = $1 AND status = 'active' \
                 ORDER BY created_at ASC LIMIT 1",
            )
            .bind(&user_id_bg)
            .fetch_optional(svc_bg.db.pool())
            .await?
            {
                return Ok((local_id, fish_id, None));
            }

            let provisioned =
                auto_provision_user_number(&svc_bg, &user_id_bg, area_bg.as_deref()).await?;
            info!(
                user_id = %user_id_bg,
                e164 = %provisioned.e164,
                "auto-provisioned US phone number for voice call"
            );
            Ok((
                provisioned.id,
                provisioned.fish_phone_number_id,
                Some(provisioned.e164),
            ))
        }
        .await;

        let _ = lock_tx.commit().await;
        result
    })
    .await
    .map_err(|e| AppError::Internal(anyhow::anyhow!("auto-provision task aborted: {e}")))?
}

async fn resolve_outbound_from_number(
    svc: &Arc<AppServices>,
    user_id: &str,
    preferred_area_code: Option<&str>,
) -> AppResult<(Option<String>, String, Option<String>)> {
    if let Some(ref global_id) = svc.config.onboarding_from_number_id {
        let trimmed = global_id.trim();
        if !trimmed.is_empty() {
            return Ok((None, trimmed.to_string(), None));
        }
    }
    let (local_id, fish_id, provisioned_e164) =
        ensure_user_phone_number(svc, user_id, preferred_area_code).await?;
    Ok((Some(local_id), fish_id, provisioned_e164))
}

async fn resolve_test_call_from_number(
    svc: &Arc<AppServices>,
    user_id: &str,
    preferred_area_code: Option<&str>,
) -> AppResult<(Option<String>, String, Option<String>)> {
    let user_num: Option<(String, String)> = sqlx::query_as(
        "SELECT id, fish_phone_number_id FROM phone_numbers \
         WHERE user_id = $1 AND status = 'active' \
         ORDER BY created_at ASC LIMIT 1",
    )
    .bind(user_id)
    .fetch_optional(svc.db.pool())
    .await?;

    if let Some((local_id, fish_id)) = user_num {
        return Ok((Some(local_id), fish_id, None));
    }
    if let Some(ref global_id) = svc.config.onboarding_from_number_id {
        let trimmed = global_id.trim();
        if !trimmed.is_empty() {
            return Ok((None, trimmed.to_string(), None));
        }
    }
    let (local_id, fish_id, provisioned_e164) =
        ensure_user_phone_number(svc, user_id, preferred_area_code).await?;
    Ok((Some(local_id), fish_id, provisioned_e164))
}

/// Builds the dynamic template variables injected into the `fish-line-onboarding` agent prompt.
///
/// Lets the agent skip phone number selection when the user already owns a Fish Line number,
/// and propose the caller's own NANP area code first when they do not.
pub(crate) async fn build_onboarding_dynamic_vars(
    svc: &AppServices,
    user_id: Option<&str>,
    pairing_code_required: bool,
    caller_e164: Option<&str>,
) -> AppResult<BTreeMap<String, Value>> {
    let existing_e164: Option<String> = if let Some(uid) = user_id {
        sqlx::query_scalar(
            "SELECT e164 FROM phone_numbers \
             WHERE user_id = $1 AND status = 'active' \
             ORDER BY created_at ASC LIMIT 1",
        )
        .bind(uid)
        .fetch_optional(svc.db.pool())
        .await?
    } else {
        None
    };

    let caller_phone: Option<String> = match caller_e164.map(str::trim).filter(|s| !s.is_empty()) {
        Some(p) => Some(p.to_string()),
        None => {
            if let Some(uid) = user_id {
                sqlx::query_scalar::<_, Option<String>>(
                    "SELECT personal_phone_e164 FROM users WHERE id = $1",
                )
                .bind(uid)
                .fetch_optional(svc.db.pool())
                .await?
                .flatten()
            } else {
                None
            }
        }
    };

    let caller_area_code = caller_phone
        .as_deref()
        .and_then(extract_nanp_area_code)
        .unwrap_or_default();
    let existing_spoken = existing_e164
        .as_deref()
        .map(format_us_spoken_number)
        .unwrap_or_default();

    Ok(BTreeMap::from([
        ("pairing_code_required".into(), json!(pairing_code_required)),
        ("has_phone_number".into(), json!(existing_e164.is_some())),
        ("existing_phone_number".into(), json!(existing_spoken)),
        ("caller_area_code".into(), json!(caller_area_code)),
    ]))
}

fn onboarding_overrides(lang: Language, wait_for_caller: bool) -> FishSessionOverrides {
    let first_message = match lang {
        Language::En => {
            "Hey! Welcome to Fish Line. I can get your personal AI phone line set up in about two minutes — first, what name should I call you?"
        }
        Language::Es => {
            "¡Hola! Bienvenido a Fish Line. Puedo configurar tu línea telefónica personal con IA en unos dos minutos — primero, ¿cómo te gustaría que te llame?"
        }
    };
    FishSessionOverrides {
        first_message: Some(first_message.into()),
        first_message_start: wait_for_caller.then(|| "wait_for_caller".into()),
        system_prompt: None,
        voice_id: None,
        language: Some(lang.as_str().into()),
    }
}

fn self_test_prompt_and_opener(lang: Language, owner_name: &str, cloned: bool) -> (String, String) {
    let voice_note = if cloned {
        "You are speaking in the user's own newly cloned voice."
    } else {
        "You are speaking in the neutral Fish Line assistant voice."
    };
    match lang {
        Language::En => (
            format!(
                "You are {owner_name}'s Fish Line AI running a live self-test call. {voice_note} \
                 Keep responses crisp, natural, and conversational. Invite {owner_name} to pretend \
                 to be a restaurant host, airline agent, or caller so they can hear how naturally \
                 their AI phone line handles interruptions and real questions."
            ),
            format!(
                "Hey {owner_name}! This is your Fish Line AI calling for a quick live test — how do I sound? Pretend you're a restaurant host and let's test a reservation!"
            ),
        ),
        Language::Es => (
            format!(
                "Eres el asistente telefónico de Fish Line de {owner_name} haciendo una llamada de prueba en vivo. {voice_note} \
                 Responde de forma natural, breve y conversacional en español. Invita a {owner_name} a fingir ser un restaurante o servicio al cliente para probar cómo suena su línea."
            ),
            format!(
                "¡Hola {owner_name}! Soy tu asistente de Fish Line en una prueba en vivo — ¿cómo me escucho? Finge que eres un restaurante y probemos una reservación."
            ),
        ),
    }
}

async fn resolve_voice_for_user(
    svc: &AppServices,
    user_id: &str,
    voice_mode: VoiceMode,
) -> AppResult<(Option<String>, bool, Option<String>, Option<String>)> {
    #[derive(sqlx::FromRow)]
    struct UserVoiceRow {
        display_name: Option<String>,
        personal_phone_e164: Option<String>,
        default_voice_id: Option<String>,
        voice_clone_enabled: bool,
    }

    let user: UserVoiceRow = sqlx::query_as(
        "SELECT display_name, personal_phone_e164, default_voice_id, voice_clone_enabled \
         FROM users WHERE id = $1",
    )
    .bind(user_id)
    .fetch_one(svc.db.pool())
    .await?;

    let (voice_id, used_cloned) = match voice_mode {
        VoiceMode::Assistant => (None, false),
        VoiceMode::Clone => match user.default_voice_id {
            Some(v) => (Some(v), true),
            None => {
                return Err(AppError::BadRequest(
                    "voice_mode=clone requested, but no cloned voice exists yet".into(),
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

    Ok((
        voice_id,
        used_cloned,
        user.display_name,
        user.personal_phone_e164,
    ))
}

async fn generate_unique_pairing_code(svc: &AppServices) -> AppResult<String> {
    for _ in 0..16 {
        let code = format!("{:06}", rand::rng().random_range(100_000..=999_999));
        let exists: bool = sqlx::query_scalar(
            "SELECT EXISTS( \
                 SELECT 1 FROM onboarding_sessions \
                 WHERE pairing_code = $1 \
                 AND fish_session_id IS NULL \
                 AND created_at > NOW() - INTERVAL '30 minutes' \
             )",
        )
        .bind(&code)
        .fetch_one(svc.db.pool())
        .await?;
        if !exists {
            return Ok(code);
        }
    }
    Err(AppError::Internal(anyhow::anyhow!(
        "failed to allocate unique onboarding pairing code"
    )))
}

/// Starts one of the 4 onboarding modes: `ai_calls_user`, `web_dial_in`, `user_calls_ai`, or `manual`.
pub async fn start_onboarding(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Json(body): Json<OnboardingStartRequest>,
) -> AppResult<(StatusCode, Json<OnboardingStartResponse>)> {
    let authed = require_user(&svc, &headers).await?;
    let onboarding_id = Uuid::now_v7().to_string();

    sqlx::query(
        "UPDATE users SET onboarding_status = CASE \
             WHEN onboarding_status = 'pending' THEN 'in_progress' \
             ELSE onboarding_status \
         END, updated_at = NOW() WHERE id = $1",
    )
    .bind(&authed.user_id)
    .execute(svc.db.pool())
    .await?;

    match body.mode {
        OnboardingMode::Manual => {
            sqlx::query(
                "INSERT INTO onboarding_sessions (id, user_id, mode, language) \
                 VALUES ($1, $2, 'manual', $3)",
            )
            .bind(&onboarding_id)
            .bind(&authed.user_id)
            .bind(body.language.as_str())
            .execute(svc.db.pool())
            .await?;

            Ok((
                StatusCode::CREATED,
                Json(OnboardingStartResponse {
                    onboarding_id,
                    mode: OnboardingMode::Manual,
                    fish_session_id: None,
                    livekit_url: None,
                    livekit_token: None,
                    dial_in_number: None,
                    pairing_code: None,
                    provisioned_number_e164: None,
                }),
            ))
        }

        OnboardingMode::UserCallsAi => {
            let dial_in_number = svc
                .config
                .onboarding_dial_in_e164
                .clone()
                .filter(|s| !s.trim().is_empty())
                .ok_or_else(|| {
                    AppError::BadRequest(
                        "user_calls_ai requires ONBOARDING_DIAL_IN_E164 on the server; use web_dial_in or ai_calls_user instead".into(),
                    )
                })?;

            let caller_phone = match body
                .phone_e164
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                Some(p) => {
                    if !is_valid_e164(p) {
                        return Err(AppError::BadRequest(
                            "phone_e164 must be valid E.164 format (e.g. +14155550199)".into(),
                        ));
                    }
                    Some(p.to_string())
                }
                None => {
                    sqlx::query_scalar::<_, Option<String>>(
                        "SELECT personal_phone_e164 FROM users WHERE id = $1",
                    )
                    .bind(&authed.user_id)
                    .fetch_one(svc.db.pool())
                    .await?
                }
            };

            let _agents = ensure_user_agents(&svc, &authed.user_id).await?;
            let pairing_code = generate_unique_pairing_code(&svc).await?;

            sqlx::query(
                "INSERT INTO onboarding_sessions \
                 (id, user_id, mode, language, pairing_code, caller_phone_e164) \
                 VALUES ($1, $2, 'user_calls_ai', $3, $4, $5)",
            )
            .bind(&onboarding_id)
            .bind(&authed.user_id)
            .bind(body.language.as_str())
            .bind(&pairing_code)
            .bind(&caller_phone)
            .execute(svc.db.pool())
            .await?;

            Ok((
                StatusCode::CREATED,
                Json(OnboardingStartResponse {
                    onboarding_id,
                    mode: OnboardingMode::UserCallsAi,
                    fish_session_id: None,
                    livekit_url: None,
                    livekit_token: None,
                    dial_in_number: Some(dial_in_number),
                    pairing_code: Some(pairing_code),
                    provisioned_number_e164: None,
                }),
            ))
        }

        OnboardingMode::WebDialIn => {
            let agents = ensure_user_agents(&svc, &authed.user_id).await?;
            let creds = svc.fish_creds.credentials_for(&authed.user_id).await?;
            let call_id = Uuid::now_v7().to_string();

            sqlx::query(
                "INSERT INTO calls \
                 (id, user_id, direction, purpose, language, used_cloned_voice, status) \
                 VALUES ($1, $2, 'web_dial_in', 'onboarding', $3, FALSE, 'active')",
            )
            .bind(&call_id)
            .bind(&authed.user_id)
            .bind(body.language.as_str())
            .execute(svc.db.pool())
            .await?;

            sqlx::query(
                "INSERT INTO onboarding_sessions (id, user_id, mode, language) \
                 VALUES ($1, $2, 'web_dial_in', $3)",
            )
            .bind(&onboarding_id)
            .bind(&authed.user_id)
            .bind(body.language.as_str())
            .execute(svc.db.pool())
            .await?;

            let dynamic_variables =
                build_onboarding_dynamic_vars(&svc, Some(&authed.user_id), false, None).await?;

            let req = FishCreateWebSessionRequest {
                agent_id: agents.onboarding_agent_id,
                dynamic_variables: Some(dynamic_variables),
                overrides: Some(onboarding_overrides(body.language, false)),
                metadata: Some(json!({
                    "call_id": call_id,
                    "onboarding_id": onboarding_id,
                    "user_id": authed.user_id,
                    "purpose": "onboarding",
                })),
            };

            let created = match svc.fish.create_web_session(&creds, &req).await {
                Ok(c) => c,
                Err(err) => {
                    let _ = sqlx::query(
                        "UPDATE calls SET status = 'failed', ended_at = NOW() WHERE id = $1",
                    )
                    .bind(&call_id)
                    .execute(svc.db.pool())
                    .await;
                    let _ = sqlx::query(
                        "UPDATE onboarding_sessions SET error_message = $1, updated_at = NOW() WHERE id = $2",
                    )
                    .bind(err.to_string())
                    .bind(&onboarding_id)
                    .execute(svc.db.pool())
                    .await;
                    return Err(err);
                }
            };

            if let Err(db_err) = async {
                sqlx::query("UPDATE calls SET fish_session_id = $1 WHERE id = $2")
                    .bind(&created.session_id)
                    .bind(&call_id)
                    .execute(svc.db.pool())
                    .await?;
                sqlx::query(
                    "UPDATE onboarding_sessions SET fish_session_id = $1, updated_at = NOW() WHERE id = $2",
                )
                .bind(&created.session_id)
                .bind(&onboarding_id)
                .execute(svc.db.pool())
                .await?;
                Ok::<(), sqlx::Error>(())
            }
            .await
            {
                let _ = svc.fish.end_session(&creds, &created.session_id).await;
                return Err(db_err.into());
            }

            Ok((
                StatusCode::CREATED,
                Json(OnboardingStartResponse {
                    onboarding_id,
                    mode: OnboardingMode::WebDialIn,
                    fish_session_id: Some(created.session_id),
                    livekit_url: Some(created.livekit_url),
                    livekit_token: Some(created.token),
                    dial_in_number: None,
                    pairing_code: None,
                    provisioned_number_e164: None,
                }),
            ))
        }

        OnboardingMode::AiCallsUser => {
            let existing_phone: Option<String> =
                sqlx::query_scalar("SELECT personal_phone_e164 FROM users WHERE id = $1")
                    .bind(&authed.user_id)
                    .fetch_one(svc.db.pool())
                    .await?;

            let to_e164 = body
                .phone_e164
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(String::from)
                .or_else(|| existing_phone.clone())
                .ok_or_else(|| {
                    AppError::BadRequest(
                        "phone_e164 is required for ai_calls_user onboarding".into(),
                    )
                })?;

            if !is_valid_e164(&to_e164) {
                return Err(AppError::BadRequest(
                    "phone_e164 must be valid E.164 format (e.g. +14155550199)".into(),
                ));
            }

            svc.quota
                .check_outbound_call(&authed.user_id, &to_e164)
                .await?;

            let preferred_area = extract_nanp_area_code(&to_e164);
            let (local_number_id, from_number_id, provisioned_number_e164) =
                resolve_outbound_from_number(&svc, &authed.user_id, preferred_area.as_deref())
                    .await?;
            let agents = ensure_user_agents(&svc, &authed.user_id).await?;
            let creds = svc.fish_creds.credentials_for(&authed.user_id).await?;

            if existing_phone.is_none() {
                // Sync Fish warm-transfer destination before persisting so Fish and DB stay aligned.
                sync_owner_transfer_destination(&svc, &authed.user_id, Some(&to_e164)).await?;
                sqlx::query(
                    "UPDATE users SET personal_phone_e164 = $1, updated_at = NOW() WHERE id = $2",
                )
                .bind(&to_e164)
                .bind(&authed.user_id)
                .execute(svc.db.pool())
                .await?;
            }

            let call_id = Uuid::now_v7().to_string();
            sqlx::query(
                "INSERT INTO calls \
                 (id, user_id, phone_number_id, direction, purpose, counterparty_e164, language, used_cloned_voice, status) \
                 VALUES ($1, $2, $3, 'outbound', 'onboarding', $4, $5, FALSE, 'queued')",
            )
            .bind(&call_id)
            .bind(&authed.user_id)
            .bind(&local_number_id)
            .bind(&to_e164)
            .bind(body.language.as_str())
            .execute(svc.db.pool())
            .await?;

            sqlx::query(
                "INSERT INTO onboarding_sessions \
                 (id, user_id, mode, language, caller_phone_e164) \
                 VALUES ($1, $2, 'ai_calls_user', $3, $4)",
            )
            .bind(&onboarding_id)
            .bind(&authed.user_id)
            .bind(body.language.as_str())
            .bind(&to_e164)
            .execute(svc.db.pool())
            .await?;

            let dynamic_variables =
                build_onboarding_dynamic_vars(&svc, Some(&authed.user_id), false, Some(&to_e164))
                    .await?;

            let req = FishCreatePhoneCallRequest {
                agent_id: agents.onboarding_agent_id,
                phone_number_id: from_number_id,
                to_number: to_e164,
                dynamic_variables: Some(dynamic_variables),
                overrides: Some(onboarding_overrides(body.language, true)),
                metadata: Some(json!({
                    "call_id": call_id,
                    "onboarding_id": onboarding_id,
                    "user_id": authed.user_id,
                    "purpose": "onboarding",
                })),
            };

            let created = match svc.fish.create_phone_call(&creds, &req, &call_id).await {
                Ok(c) => c,
                Err(err) => {
                    let _ = sqlx::query(
                        "UPDATE calls SET status = 'failed', ended_at = NOW() WHERE id = $1",
                    )
                    .bind(&call_id)
                    .execute(svc.db.pool())
                    .await;
                    let _ = sqlx::query(
                        "UPDATE onboarding_sessions SET error_message = $1, updated_at = NOW() WHERE id = $2",
                    )
                    .bind(err.to_string())
                    .bind(&onboarding_id)
                    .execute(svc.db.pool())
                    .await;
                    return Err(err);
                }
            };

            if let Err(db_err) = async {
                sqlx::query("UPDATE calls SET fish_session_id = $1 WHERE id = $2")
                    .bind(&created.session_id)
                    .bind(&call_id)
                    .execute(svc.db.pool())
                    .await?;
                sqlx::query(
                    "UPDATE onboarding_sessions SET fish_session_id = $1, updated_at = NOW() WHERE id = $2",
                )
                .bind(&created.session_id)
                .bind(&onboarding_id)
                .execute(svc.db.pool())
                .await?;
                Ok::<(), sqlx::Error>(())
            }
            .await
            {
                let _ = svc.fish.end_session(&creds, &created.session_id).await;
                return Err(db_err.into());
            }

            Ok((
                StatusCode::CREATED,
                Json(OnboardingStartResponse {
                    onboarding_id,
                    mode: OnboardingMode::AiCallsUser,
                    fish_session_id: Some(created.session_id),
                    livekit_url: None,
                    livekit_token: None,
                    dial_in_number: None,
                    pairing_code: None,
                    provisioned_number_e164,
                }),
            ))
        }
    }
}

/// Returns the user's most recent onboarding session when it is still active, cloning,
/// awaiting preview samples, or recently failed, so the web UI can resume progress across
/// page navigations and refreshes. Returns `404` when no resumable session exists.
pub async fn get_latest_onboarding(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
) -> AppResult<Json<OnboardingSessionStatus>> {
    let authed = require_user(&svc, &headers).await?;

    let resumable_id: Option<String> = sqlx::query_scalar(
        "WITH latest AS ( \
             SELECT id, voice_clone_consent, voice_clone_consent_answered, voice_clone_status, \
                    sample_en_key, sample_es_key, created_at, updated_at \
             FROM onboarding_sessions \
             WHERE user_id = $1 \
             ORDER BY created_at DESC \
             LIMIT 1 \
         ) \
         SELECT id FROM latest \
         WHERE (voice_clone_status = 'pending' AND updated_at > NOW() - INTERVAL '30 minutes') \
            OR (voice_clone_status = 'failed' AND updated_at > NOW() - INTERVAL '24 hours') \
            OR (voice_clone_status = 'none' \
                AND created_at > NOW() - INTERVAL '15 minutes' \
                AND NOT (voice_clone_consent_answered AND NOT voice_clone_consent)) \
            OR (voice_clone_status = 'ready' \
                AND sample_en_key IS NULL \
                AND sample_es_key IS NULL \
                AND updated_at > NOW() - INTERVAL '10 minutes')",
    )
    .bind(&authed.user_id)
    .fetch_optional(svc.db.pool())
    .await?;

    let Some(id) = resumable_id else {
        return Err(AppError::NotFound("no active onboarding session".into()));
    };

    let status = load_onboarding_status(&svc, &authed.user_id, &id).await?;
    Ok(Json(status))
}

pub async fn get_onboarding(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> AppResult<Json<OnboardingSessionStatus>> {
    let authed = require_user(&svc, &headers).await?;
    let status = load_onboarding_status(&svc, &authed.user_id, &id).await?;
    Ok(Json(status))
}

pub async fn onboarding_events(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> AppResult<Sse<impl Stream<Item = Result<Event, Infallible>>>> {
    let authed = require_user(&svc, &headers).await?;
    let snapshot = load_onboarding_status(&svc, &authed.user_id, &id).await?;
    let rx = svc.onboarding_events.subscribe(&id);

    let initial = OnboardingSseEvent::Snapshot(snapshot);
    let stream = stream::unfold((Some(initial), rx), |(pending, mut rx)| async move {
        if let Some(first) = pending {
            let data = serde_json::to_string(&first).unwrap_or_else(|_| "{}".into());
            return Some((Ok(Event::default().data(data)), (None, rx)));
        }
        loop {
            match rx.recv().await {
                Ok(ev) => {
                    let data = serde_json::to_string(&ev).unwrap_or_else(|_| "{}".into());
                    return Some((Ok(Event::default().data(data)), (None, rx)));
                }
                Err(broadcast::error::RecvError::Lagged(_)) => continue,
                Err(broadcast::error::RecvError::Closed) => return None,
            }
        }
    });

    Ok(Sse::new(stream).keep_alive(KeepAlive::default()))
}

pub async fn get_onboarding_samples(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> AppResult<Json<OnboardingSamplesResponse>> {
    let authed = require_user(&svc, &headers).await?;
    let status = load_onboarding_status(&svc, &authed.user_id, &id).await?;
    Ok(Json(OnboardingSamplesResponse {
        onboarding_id: status.onboarding_id,
        voice_clone_status: status.voice_clone_status,
        voice_id: status.voice_id,
        en_url: status.sample_en_url,
        es_url: status.sample_es_url,
        scenario: SAMPLE_SCENARIO_TITLE.into(),
    }))
}

/// Manual voice upload fallback (`multipart/form-data`: `audio` file, optional `onboarding_id`,
/// `transcript`, `title`). Immediately clones the voice via Fish `POST /model` and synthesizes
/// the personalized 30-second EN & ES dual-voice preview samples.
pub async fn upload_onboarding_voice(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> AppResult<(StatusCode, Json<VoiceUploadResponse>)> {
    let authed = require_user(&svc, &headers).await?;
    svc.quota.check_voice_clone(&authed.user_id).await?;

    let mut audio_bytes: Option<Vec<u8>> = None;
    let mut filename = "voice_upload.wav".to_string();
    let mut onboarding_id_param: Option<String> = None;
    let mut transcript: Option<String> = None;
    let mut title_override: Option<String> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| AppError::BadRequest(format!("invalid multipart payload: {e}")))?
    {
        match field.name() {
            Some("audio") | Some("file") => {
                if let Some(fname) = field.file_name()
                    && !fname.trim().is_empty()
                {
                    filename = fname.trim().to_string();
                }
                let bytes = field
                    .bytes()
                    .await
                    .map_err(|e| AppError::BadRequest(format!("failed reading audio part: {e}")))?;
                if bytes.len() > MAX_VOICE_UPLOAD_BYTES {
                    return Err(AppError::BadRequest(
                        "audio upload exceeds 25 MiB limit".into(),
                    ));
                }
                audio_bytes = Some(bytes.to_vec());
            }
            Some("onboarding_id") => {
                let text = field.text().await.unwrap_or_default();
                if !text.trim().is_empty() {
                    onboarding_id_param = Some(text.trim().to_string());
                }
            }
            Some("transcript") => {
                let text = field.text().await.unwrap_or_default();
                if !text.trim().is_empty() {
                    transcript = Some(text.trim().to_string());
                }
            }
            Some("title") => {
                let text = field.text().await.unwrap_or_default();
                if !text.trim().is_empty() {
                    title_override = Some(text.trim().to_string());
                }
            }
            _ => {}
        }
    }

    let raw_audio = audio_bytes
        .filter(|b| !b.is_empty())
        .ok_or_else(|| AppError::BadRequest("multipart field `audio` is required".into()))?;

    let onboarding_id = match onboarding_id_param {
        Some(oid) => {
            let owned: bool = sqlx::query_scalar(
                "SELECT EXISTS(SELECT 1 FROM onboarding_sessions WHERE id = $1 AND user_id = $2)",
            )
            .bind(&oid)
            .bind(&authed.user_id)
            .fetch_one(svc.db.pool())
            .await?;
            if !owned {
                return Err(AppError::NotFound("onboarding session not found".into()));
            }
            oid
        }
        None => {
            let oid = Uuid::now_v7().to_string();
            sqlx::query(
                "INSERT INTO onboarding_sessions (id, user_id, mode, voice_clone_consent, voice_clone_consent_answered, voice_clone_status) \
                 VALUES ($1, $2, 'manual', TRUE, TRUE, 'pending')",
            )
            .bind(&oid)
            .bind(&authed.user_id)
            .execute(svc.db.pool())
            .await?;
            oid
        }
    };

    sqlx::query(
        "UPDATE onboarding_sessions \
         SET voice_clone_consent = TRUE, voice_clone_consent_answered = TRUE, voice_clone_status = 'pending', error_message = NULL, updated_at = NOW() \
         WHERE id = $1",
    )
    .bind(&onboarding_id)
    .execute(svc.db.pool())
    .await?;

    svc.onboarding_events.publish(
        &onboarding_id,
        OnboardingSseEvent::VoiceClonePending {
            onboarding_id: onboarding_id.clone(),
        },
    );

    // Run ffmpeg + Fish clone + 12 TTS turns inside a spawned task so a client disconnect
    // mid-request cannot cancel the pipeline and leave `voice_clone_status = 'pending'`.
    let svc_bg = svc.clone();
    let user_id_bg = authed.user_id.clone();
    let onboarding_id_bg = onboarding_id.clone();
    let task = tokio::spawn(async move {
        let creds = svc_bg.fish_creds.credentials_for(&user_id_bg).await?;
        let prepared = prepare_voice_sample_for_cloning(&raw_audio, &filename).await;

        let profile = load_user_profile(&svc_bg, &user_id_bg).await.ok();
        let display_name: String = profile
            .as_ref()
            .and_then(|p| p.preferred_name.clone().or_else(|| p.full_name.clone()))
            .unwrap_or_else(|| "Alex".into());
        let title = title_override.unwrap_or_else(|| format!("Fish Line - {display_name}"));

        let voice_id = match svc_bg
            .fish
            .create_instant_voice_clone(
                &creds,
                &title,
                prepared.bytes,
                &prepared.filename,
                transcript.as_deref(),
            )
            .await
        {
            Ok(id) => id,
            Err(err) => {
                let msg = user_facing_clone_error(&err);
                mark_onboarding_clone_failed(&svc_bg, &onboarding_id_bg, &msg).await;
                return Err(err);
            }
        };

        let previous_voice_id: Option<String> =
            sqlx::query_scalar("SELECT default_voice_id FROM users WHERE id = $1")
                .bind(&user_id_bg)
                .fetch_optional(svc_bg.db.pool())
                .await?
                .flatten();

        sqlx::query(
            "UPDATE users SET default_voice_id = $1, voice_clone_enabled = TRUE, \
             onboarding_status = 'completed', updated_at = NOW() WHERE id = $2",
        )
        .bind(&voice_id)
        .bind(&user_id_bg)
        .execute(svc_bg.db.pool())
        .await?;

        if let Some(old_id) = previous_voice_id
            && old_id != voice_id
            && let Err(del_err) = svc_bg.fish.delete_voice_model(&creds, &old_id).await
        {
            warn!(old_voice_id = %old_id, error = %del_err, "failed to delete replaced Fish voice model");
        }

        sqlx::query(
            "UPDATE onboarding_sessions SET voice_clone_status = 'ready', error_message = NULL, updated_at = NOW() WHERE id = $1",
        )
        .bind(&onboarding_id_bg)
        .execute(svc_bg.db.pool())
        .await?;

        svc_bg.onboarding_events.publish(
            &onboarding_id_bg,
            OnboardingSseEvent::VoiceCloneReady {
                onboarding_id: onboarding_id_bg.clone(),
                voice_id: voice_id.clone(),
            },
        );

        let (en_url, es_url) = match generate_onboarding_samples(
            &svc_bg,
            &creds,
            &onboarding_id_bg,
            &voice_id,
            &display_name,
        )
        .await
        {
            Ok(samples) => {
                sqlx::query(
                    "UPDATE onboarding_sessions SET sample_en_key = $1, sample_es_key = $2, updated_at = NOW() WHERE id = $3",
                )
                .bind(&samples.en_key)
                .bind(&samples.es_key)
                .bind(&onboarding_id_bg)
                .execute(svc_bg.db.pool())
                .await?;

                svc_bg.onboarding_events.publish(
                    &onboarding_id_bg,
                    OnboardingSseEvent::SamplesReady {
                        onboarding_id: onboarding_id_bg.clone(),
                        en_url: samples.en_url.clone(),
                        es_url: samples.es_url.clone(),
                    },
                );
                (Some(samples.en_url), Some(samples.es_url))
            }
            Err(err) => {
                warn!(onboarding_id = %onboarding_id_bg, error = %err, "sample generation failed after voice clone upload");
                let _ = sqlx::query(
                    "UPDATE onboarding_sessions SET error_message = $1, updated_at = NOW() WHERE id = $2",
                )
                .bind(format!("Voice cloned, but preview generation failed: {err}"))
                .bind(&onboarding_id_bg)
                .execute(svc_bg.db.pool())
                .await;
                (None, None)
            }
        };

        Ok::<VoiceUploadResponse, AppError>(VoiceUploadResponse {
            onboarding_id: onboarding_id_bg,
            voice_id,
            voice_clone_status: VoiceCloneStatus::Ready,
            en_url,
            es_url,
        })
    });

    let response = task
        .await
        .map_err(|e| AppError::Internal(anyhow::anyhow!("voice upload task aborted: {e}")))??;

    Ok((StatusCode::CREATED, Json(response)))
}

/// Serves a generated 30-second audio sample exclusively to the owning user.
pub async fn get_sample_audio(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Path(key): Path<String>,
) -> AppResult<Response> {
    let authed = require_user(&svc, &headers).await?;

    let owned: bool = sqlx::query_scalar(
        "SELECT EXISTS( \
             SELECT 1 FROM onboarding_sessions \
             WHERE user_id = $1 AND (sample_en_key = $2 OR sample_es_key = $2) \
         )",
    )
    .bind(&authed.user_id)
    .bind(&key)
    .fetch_one(svc.db.pool())
    .await?;

    if !owned {
        return Err(AppError::NotFound("sample audio not found".into()));
    }

    let Some((bytes, content_type)) = svc.sample_storage.get_sample(&key).await? else {
        return Err(AppError::NotFound("sample audio file missing".into()));
    };

    Ok((
        [
            (header::CONTENT_TYPE, content_type),
            (header::CACHE_CONTROL, "private, max-age=3600".to_string()),
        ],
        bytes,
    )
        .into_response())
}

/// Live self-test via phone call: Fish Line dials the user's phone in their cloned voice (or
/// assistant voice if requested) in EN or ES so they can experience interruptions & voice quality.
pub async fn test_call_phone(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Json(body): Json<TestCallRequest>,
) -> AppResult<(StatusCode, Json<TestCallPhoneResponse>)> {
    let authed = require_user(&svc, &headers).await?;
    let (voice_id, used_cloned_voice, display_name, saved_phone) =
        resolve_voice_for_user(&svc, &authed.user_id, body.voice_mode).await?;

    let to_e164 = body
        .phone_e164
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
        .or(saved_phone)
        .ok_or_else(|| {
            AppError::BadRequest(
                "phone_e164 is required (or set personal_phone_e164 in your profile)".into(),
            )
        })?;
    if !is_valid_e164(&to_e164) {
        return Err(AppError::BadRequest(
            "phone_e164 must be valid E.164 format (e.g. +14155550199)".into(),
        ));
    }

    svc.quota
        .check_outbound_call(&authed.user_id, &to_e164)
        .await?;

    let preferred_area = extract_nanp_area_code(&to_e164);
    let (local_number_id, fish_phone_number_id, provisioned_number_e164) =
        resolve_test_call_from_number(&svc, &authed.user_id, preferred_area.as_deref()).await?;
    let agents = ensure_user_agents(&svc, &authed.user_id).await?;
    let creds = svc.fish_creds.credentials_for(&authed.user_id).await?;

    let owner_name = display_name.as_deref().unwrap_or("there");
    let (system_prompt, first_message) =
        self_test_prompt_and_opener(body.language, owner_name, used_cloned_voice);

    let call_id = Uuid::now_v7().to_string();
    sqlx::query(
        "INSERT INTO calls \
         (id, user_id, phone_number_id, direction, purpose, counterparty_e164, \
          language, used_cloned_voice, status) \
         VALUES ($1, $2, $3, 'outbound', 'self_test', $4, $5, $6, 'queued')",
    )
    .bind(&call_id)
    .bind(&authed.user_id)
    .bind(&local_number_id)
    .bind(&to_e164)
    .bind(body.language.as_str())
    .bind(used_cloned_voice)
    .execute(svc.db.pool())
    .await?;

    let req = FishCreatePhoneCallRequest {
        agent_id: agents.outbound_agent_id,
        phone_number_id: fish_phone_number_id,
        to_number: to_e164.clone(),
        dynamic_variables: None,
        overrides: Some(FishSessionOverrides {
            first_message: Some(first_message),
            first_message_start: Some("wait_for_caller".into()),
            system_prompt: Some(system_prompt),
            voice_id,
            language: Some(body.language.as_str().into()),
        }),
        metadata: Some(json!({
            "call_id": call_id,
            "user_id": authed.user_id,
            "purpose": "self_test",
        })),
    };

    let created = match svc.fish.create_phone_call(&creds, &req, &call_id).await {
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
        Json(TestCallPhoneResponse {
            call_id,
            fish_session_id: created.session_id,
            to_e164,
            used_cloned_voice,
            provisioned_number_e164,
        }),
    ))
}

/// Live self-test via browser Web Dial-In (LiveKit WebRTC): zero carrier latency, instant voice check.
pub async fn test_call_web(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    Json(body): Json<TestCallRequest>,
) -> AppResult<(StatusCode, Json<TestCallWebResponse>)> {
    let authed = require_user(&svc, &headers).await?;
    let (voice_id, used_cloned_voice, display_name, _) =
        resolve_voice_for_user(&svc, &authed.user_id, body.voice_mode).await?;

    let agents = ensure_user_agents(&svc, &authed.user_id).await?;
    let creds = svc.fish_creds.credentials_for(&authed.user_id).await?;

    let owner_name = display_name.as_deref().unwrap_or("there");
    let (system_prompt, first_message) =
        self_test_prompt_and_opener(body.language, owner_name, used_cloned_voice);

    let call_id = Uuid::now_v7().to_string();
    sqlx::query(
        "INSERT INTO calls \
         (id, user_id, direction, purpose, language, used_cloned_voice, status) \
         VALUES ($1, $2, 'web_dial_in', 'self_test', $3, $4, 'active')",
    )
    .bind(&call_id)
    .bind(&authed.user_id)
    .bind(body.language.as_str())
    .bind(used_cloned_voice)
    .execute(svc.db.pool())
    .await?;

    let req = FishCreateWebSessionRequest {
        agent_id: agents.outbound_agent_id,
        dynamic_variables: None,
        overrides: Some(FishSessionOverrides {
            first_message: Some(first_message),
            first_message_start: None,
            system_prompt: Some(system_prompt),
            voice_id,
            language: Some(body.language.as_str().into()),
        }),
        metadata: Some(json!({
            "call_id": call_id,
            "user_id": authed.user_id,
            "purpose": "self_test",
        })),
    };

    let created = match svc.fish.create_web_session(&creds, &req).await {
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
        Json(TestCallWebResponse {
            call_id,
            fish_session_id: created.session_id,
            livekit_url: created.livekit_url,
            livekit_token: created.token,
            used_cloned_voice,
        }),
    ))
}

fn user_facing_clone_error(err: &AppError) -> String {
    match err {
        AppError::BadRequest(msg) | AppError::QuotaExceeded(msg) => msg.clone(),
        AppError::Forbidden(_) | AppError::Unauthorized(_) => {
            "Voice cloning failed due to an authorization error. Please try again shortly.".into()
        }
        AppError::Upstream(msg)
            if msg.contains("timed out waiting for completed user recording track") =>
        {
            "Your call recording took too long to finalize. Start a new setup call to try again."
                .into()
        }
        _ => "Voice cloning failed unexpectedly. Please try again.".into(),
    }
}

async fn mark_onboarding_clone_failed(svc: &AppServices, onboarding_id: &str, message: &str) {
    let _ = sqlx::query(
        "UPDATE onboarding_sessions \
         SET voice_clone_status = 'failed', error_message = $1, updated_at = NOW() \
         WHERE id = $2",
    )
    .bind(message)
    .bind(onboarding_id)
    .execute(svc.db.pool())
    .await;

    svc.onboarding_events.publish(
        onboarding_id,
        OnboardingSseEvent::Failed {
            onboarding_id: onboarding_id.to_string(),
            message: message.to_string(),
        },
    );
}

/// Atomically claims and launches the background post-call voice cloning + 30s EN/ES sample
/// generation pipeline for an onboarding session. Safe to invoke on `call.analyzed` deliveries:
/// duplicate deliveries never clone twice, while a later delivery can retry a recording timeout.
pub async fn maybe_trigger_post_call_onboarding(
    svc: Arc<AppServices>,
    fish_session_id: String,
    onboarding_id_hint: Option<String>,
) {
    #[derive(sqlx::FromRow)]
    struct ClaimedSession {
        id: String,
        user_id: String,
        voice_clone_consent: bool,
        voice_clone_consent_answered: bool,
        voice_clone_status: String,
    }

    let found: Option<ClaimedSession> = sqlx::query_as(
        "SELECT id, user_id, voice_clone_consent, voice_clone_consent_answered, voice_clone_status \
         FROM onboarding_sessions \
         WHERE fish_session_id = $1 OR ($2::text IS NOT NULL AND id = $2) \
         ORDER BY created_at DESC LIMIT 1",
    )
    .bind(&fish_session_id)
    .bind(&onboarding_id_hint)
    .fetch_optional(svc.db.pool())
    .await
    .ok()
    .flatten();

    let Some(session) = found else {
        return;
    };

    if !session.voice_clone_consent {
        if session.voice_clone_consent_answered {
            // User explicitly opted out of voice cloning during onboarding: mark onboarding completed.
            let _ = sqlx::query(
                "UPDATE users SET onboarding_status = 'completed', updated_at = NOW() \
                 WHERE id = $1 AND onboarding_status != 'completed'",
            )
            .bind(&session.user_id)
            .execute(svc.db.pool())
            .await;
        } else if session.voice_clone_status == "none" {
            // Call ended before voice setup collected consent: keep onboarding unfinished so the
            // user can start a fresh call rather than being marked completed with no voice.
            mark_onboarding_clone_failed(
                &svc,
                &session.id,
                "Call ended before voice setup finished. Start a new call whenever you're ready.",
            )
            .await;
        }
        return;
    }

    if !matches!(session.voice_clone_status.as_str(), "none" | "failed") {
        return;
    }

    // Atomic state transition `(none | failed) -> pending` guarantees idempotency across concurrent
    // deliveries while allowing a later webhook event to retry a previously timed-out recording.
    let claimed: Option<(String,)> = sqlx::query_as(
        "UPDATE onboarding_sessions \
         SET voice_clone_status = 'pending', fish_session_id = COALESCE(fish_session_id, $2), \
             error_message = NULL, updated_at = NOW() \
         WHERE id = $1 AND voice_clone_consent = TRUE AND voice_clone_status IN ('none', 'failed') \
         RETURNING id",
    )
    .bind(&session.id)
    .bind(&fish_session_id)
    .fetch_optional(svc.db.pool())
    .await
    .ok()
    .flatten();

    if claimed.is_none() {
        return;
    }

    let onboarding_id = session.id;
    let user_id = session.user_id;

    svc.onboarding_events.publish(
        &onboarding_id,
        OnboardingSseEvent::VoiceClonePending {
            onboarding_id: onboarding_id.clone(),
        },
    );

    tokio::spawn(async move {
        if let Err(err) =
            run_post_call_clone_pipeline(&svc, &user_id, &onboarding_id, &fish_session_id).await
        {
            warn!(%onboarding_id, %fish_session_id, error = %err, "post-call voice clone pipeline failed");
            let msg = user_facing_clone_error(&err);
            mark_onboarding_clone_failed(&svc, &onboarding_id, &msg).await;
        }
    });
}

async fn run_post_call_clone_pipeline(
    svc: &AppServices,
    user_id: &str,
    onboarding_id: &str,
    fish_session_id: &str,
) -> AppResult<()> {
    svc.quota.check_voice_clone(user_id).await?;
    let creds = svc.fish_creds.credentials_for(user_id).await?;

    let poll_interval = Duration::from_millis(svc.config.recording_poll_interval_ms.max(5));
    let mut user_track_url: Option<String> = None;

    for attempt in 0..MAX_RECORDING_POLL_ATTEMPTS {
        match svc
            .fish
            .get_session_recording(&creds, fish_session_id)
            .await
        {
            Ok(rec) => {
                if let Some(track) = rec.tracks.iter().find(|t| {
                    matches!(t.role.as_str(), "user" | "human")
                        && t.status == "complete"
                        && t.url.as_deref().is_some_and(|u| !u.is_empty())
                }) {
                    user_track_url = track.url.clone();
                    break;
                }

                if rec.status == "failed" {
                    return Err(AppError::Upstream(
                        "Fish session recording failed; cannot extract user voice track".into(),
                    ));
                }
            }
            Err(err) => {
                // Retry transient recording-endpoint errors (e.g. 502/404 before egress settles).
                warn!(%onboarding_id, %fish_session_id, attempt, error = %err, "transient recording poll error; retrying");
            }
        }

        if attempt + 1 < MAX_RECORDING_POLL_ATTEMPTS {
            tokio::time::sleep(poll_interval).await;
        }
    }

    let track_url = user_track_url.ok_or_else(|| {
        AppError::Upstream("timed out waiting for completed user recording track".into())
    })?;

    let raw_bytes = svc.fish.download_bytes(&track_url).await?;
    let source_name = if track_url.contains(".wav") {
        "user.wav"
    } else {
        "user.ogg"
    };
    let prepared = prepare_voice_sample_for_cloning(&raw_bytes, source_name).await;
    if let Some(voiced_ms) = prepared.voiced_ms
        && voiced_ms < MIN_POST_CALL_VOICED_MS
    {
        return Err(AppError::BadRequest(format!(
            "Not enough speech was captured to clone your voice ({:.1}s detected; at least {}s needed). Start a new setup call when you're ready.",
            voiced_ms as f64 / 1000.0,
            MIN_POST_CALL_VOICED_MS / 1000,
        )));
    }

    let profile = load_user_profile(svc, user_id).await.ok();
    let display_name = profile
        .as_ref()
        .and_then(|p| p.preferred_name.clone().or_else(|| p.full_name.clone()))
        .unwrap_or_else(|| "Alex".into());
    let voice_title = format!("Fish Line - {display_name}");

    // Always omit `texts` on auto-cloning so Fish transcribes the exact 35s silence-trimmed clip.
    let voice_id = svc
        .fish
        .create_instant_voice_clone(
            &creds,
            &voice_title,
            prepared.bytes,
            &prepared.filename,
            None,
        )
        .await?;

    let previous_voice_id: Option<String> =
        sqlx::query_scalar("SELECT default_voice_id FROM users WHERE id = $1")
            .bind(user_id)
            .fetch_optional(svc.db.pool())
            .await?
            .flatten();

    sqlx::query(
        "UPDATE users SET default_voice_id = $1, voice_clone_enabled = TRUE, \
         onboarding_status = 'completed', updated_at = NOW() WHERE id = $2",
    )
    .bind(&voice_id)
    .bind(user_id)
    .execute(svc.db.pool())
    .await?;

    if let Some(old_id) = previous_voice_id
        && old_id != voice_id
        && let Err(del_err) = svc.fish.delete_voice_model(&creds, &old_id).await
    {
        warn!(old_voice_id = %old_id, error = %del_err, "failed to delete replaced Fish voice model");
    }

    sqlx::query(
        "UPDATE onboarding_sessions SET voice_clone_status = 'ready', error_message = NULL, updated_at = NOW() WHERE id = $1",
    )
    .bind(onboarding_id)
    .execute(svc.db.pool())
    .await?;

    svc.onboarding_events.publish(
        onboarding_id,
        OnboardingSseEvent::VoiceCloneReady {
            onboarding_id: onboarding_id.to_string(),
            voice_id: voice_id.clone(),
        },
    );

    info!(%onboarding_id, %voice_id, "auto voice clone complete; generating EN/ES 30s samples");

    // Voice clone is already persisted and ready — do not regress status to `failed` if sample
    // synthesis encounters a transient TTS error.
    match generate_onboarding_samples(svc, &creds, onboarding_id, &voice_id, &display_name).await {
        Ok(samples) => {
            sqlx::query(
                "UPDATE onboarding_sessions \
                 SET sample_en_key = $1, sample_es_key = $2, updated_at = NOW() \
                 WHERE id = $3",
            )
            .bind(&samples.en_key)
            .bind(&samples.es_key)
            .bind(onboarding_id)
            .execute(svc.db.pool())
            .await?;

            svc.onboarding_events.publish(
                onboarding_id,
                OnboardingSseEvent::SamplesReady {
                    onboarding_id: onboarding_id.to_string(),
                    en_url: samples.en_url,
                    es_url: samples.es_url,
                },
            );
        }
        Err(err) => {
            warn!(%onboarding_id, %voice_id, error = %err, "sample generation failed after voice clone succeeded");
            let _ = sqlx::query(
                "UPDATE onboarding_sessions SET error_message = $1, updated_at = NOW() WHERE id = $2",
            )
            .bind(format!("Voice cloned, but preview generation failed: {err}"))
            .bind(onboarding_id)
            .execute(svc.db.pool())
            .await;
        }
    }

    Ok(())
}

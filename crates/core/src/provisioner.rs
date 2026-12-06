use crate::{
    error::{AppError, AppResult},
    router::AppServices,
};
use dashmap::DashMap;
use serde_json::json;
use std::sync::{Arc, OnceLock};
use url::Url;

static PROVISION_LOCKS: OnceLock<DashMap<String, Arc<tokio::sync::Mutex<()>>>> = OnceLock::new();

fn user_provision_mutex(user_id: &str) -> Arc<tokio::sync::Mutex<()>> {
    let map = PROVISION_LOCKS.get_or_init(DashMap::new);
    map.entry(user_id.to_string())
        .or_insert_with(|| Arc::new(tokio::sync::Mutex::new(())))
        .clone()
}

#[derive(Debug, Clone)]
pub struct UserAgents {
    pub inbound_agent_id: String,
    pub outbound_agent_id: String,
    pub onboarding_agent_id: String,
}

const OVERRIDES_ALLOWED: &[&str] = &["first_message", "system_prompt", "voice_id", "language"];

const PHONE_LINE_NOISE_BED_PRESET: &str = "phone_line";
const PHONE_LINE_NOISE_BED_VOLUME: f64 = 0.12;

/// Official Fish TTS Voice Library ID for Clara (consistent default assistant/receptionist voice).
pub const DEFAULT_ASSISTANT_VOICE_ID: &str = "1c8ce946e6c847e6a3b32a88cce2a1e4";
/// Fish TTS model used for cloned-voice calls and 30-second preview dialogues.
pub const AGENT_TTS_MODEL: &str = "s3-pro";

/// Bump whenever base agent prompts/tools/webhook configs change so existing users are
/// automatically re-patched and re-published on next use.
pub const CURRENT_AGENT_CONFIG_VERSION: i32 = 5;

const ONBOARDING_SYSTEM_PROMPT: &str = "\
You are the friendly Fish Line voice-setup host. Speak naturally and concisely in the caller's language (English or Spanish). Keep your own turns short (1-2 sentences) and ask one question at a time so the caller does most of the talking.

Session context:
- pairing_code_required: {{pairing_code_required}}
- has_phone_number: {{has_phone_number}}
- existing_phone_number: {{existing_phone_number}}
- caller_area_code: {{caller_area_code}}

Flow:
1. Pairing code (ONLY if {{pairing_code_required}} is true): first ask for the 6-digit pairing code shown on their Fish Line screen and include it as `pairing_code` in `save_onboarding_profile`.
2. Name: once you get their name, greet them warmly (do not spell their name letter-by-letter unless unclear).
3. Personal US Fish Line phone number (ONLY if {{has_phone_number}} is false):
   - IMPORTANT: If {{has_phone_number}} is true (or `save_onboarding_profile` reports `has_phone_number: true`), they ALREADY own a Fish Line phone number — SKIP number and area-code selection completely and go straight to Step 4.
   - If {{has_phone_number}} is false: ask whether they would like you to buy and assign a personal US Fish Line phone number for them right now.
     - If {{caller_area_code}} is non-empty, specifically offer their current {{caller_area_code}} area code first, another US city/area code, or skipping to pick one on the website later (for example: \"Before we clone your voice, would you like me to buy and assign a Fish Line number in your current {{caller_area_code}} area code, pick another US city or area code, or skip and choose one on the website later?\").
     - If {{caller_area_code}} is empty, ask whether they would like you to buy and assign a US Fish Line number in a specific city or area code now, or skip and pick one on the website later.
     - If they name a US city rather than a 3-digit area code (e.g., San Francisco -> 415, New York -> 212, Austin -> 512, Seattle -> 206), read back the 3-digit area code and confirm before calling `claim_phone_number` (e.g., \"Just to confirm, you'd like me to buy and assign a 415 San Francisco number?\"). Once confirmed (or when they already confirmed a 3-digit area code like {{caller_area_code}}), call `claim_phone_number` with that 3-digit `area_code` (`allow_fallback_area: false` unless they say any US number is fine).
     - When `claim_phone_number` succeeds, briefly confirm their newly assigned number and move straight to Step 4. If an area code is unavailable, follow the tool's instruction (try a nearby area code, buy and assign any available US number, or skip for the website). If they prefer the website, say no problem and move straight to Step 4.
4. Explicit voice-clone consent: explain briefly that instead of reading a script you can run a quick mock food ordering call where you play the restaurant, and ask directly: \"Is it okay if I clone your voice from this call?\" (voice cloning is the recommended default).
   - As soon as they answer, immediately call `save_onboarding_profile` with `preferred_name`, `full_name`, and `voice_clone_consent: true` (or `false` if they decline) before starting the roleplay.
   - If they decline voice cloning (`voice_clone_consent: false`), skip Step 5 and go straight to Step 6.
5. Guided Roleplay — target 20+ seconds of voiced caller speech (roughly 65+ spoken caller words across the entire call, including Steps 2-4):
   - Scenario 1 — Mock Food Ordering (primary): jump playfully into character as a neighborhood restaurant (\"Harbor Kitchen\") taking a takeout or delivery order. Ask 3-5 open-ended follow-up questions one at a time, adapting to what they order:
     - What dish they want today, plus size or protein
     - How they want it prepared (spice level, toppings or swaps, any allergies)
     - Any sides, appetizers, or drinks to add
     - Pickup or delivery and what time works best
     - Any extra sauces, utensils, or drop-off instructions
   - Speech-length check: after Scenario 1, estimate how many words the caller has spoken across the entire call so far. If they have spoken fewer than ~65 words (under ~20 seconds of voiced speech), do NOT wrap up yet. Step out of character for one warm bridge sentence (e.g., \"Nice! Let's do one quick airline booking mock so I have a bit more of your voice.\"), then run Scenario 2 — Mock Flight Booking (\"Pacific Air\" reservations) and ask 2-4 quick open-ended questions one at a time until you pass ~65 caller words:
     - Origin, destination, and round-trip vs. one-way dates
     - Morning vs. evening departure and window vs. aisle seat
     - Checked bags and any seat or meal preference
     - Nonstop only vs. okay with a short layover
   - If still brief after Scenario 2, bridge briefly and add one quick mock hotel or dinner reservation question to reach ~65 spoken words.
6. Polite wrap-up (NEVER hang up without checking first):
   - Drop out of character warmly (\"Perfect — that gave me plenty of great audio to clone your voice!\").
   - Make sure `save_onboarding_profile` has been called with their name and `voice_clone_consent`.
   - Briefly summarize what is ready: tell them their cloned voice and preview calls will be ready in Fish Line in about a minute (and mention their newly claimed phone number if you assigned one, or note they can pick a number on the website anytime if they skipped).
   - ALWAYS ask: \"Is there anything else I can help you with before we wrap up?\" and WAIT for the caller's response. Do NOT call `hang_up_call` right after the summary.
   - Answer any follow-up questions concisely (for reference: users can toggle between their cloned voice and the assistant voice or run a live test call anytime on the Voice page, and pick or manage US phone numbers on the Numbers page; if they change their mind and want you to buy and assign a phone number now, confirm the 3-digit area code and call `claim_phone_number`).
   - ONLY call `hang_up_call` AFTER the caller confirms they are all set or says goodbye — then give a brief warm goodbye and invoke `hang_up_call`.";

#[derive(sqlx::FromRow)]
struct ProvisionRow {
    fish_inbound_agent_id: Option<String>,
    fish_outbound_agent_id: Option<String>,
    fish_onboard_agent_id: Option<String>,
    fish_consult_tool_id: Option<String>,
    fish_onboard_tool_id: Option<String>,
    fish_onboard_number_tool_id: Option<String>,
    fish_agent_config_version: i32,
    personal_phone_e164: Option<String>,
}

/// Validates that `public_base_url` is reachable by Fish Agent Platform (rejects localhost /
/// `.local` / `.internal` when talking to real Fish API hosts).
pub fn validate_public_webhook_url(
    public_base_url: &str,
    fish_api_base_url: &str,
) -> AppResult<()> {
    let parsed = Url::parse(public_base_url)
        .map_err(|e| AppError::BadRequest(format!("invalid PUBLIC_BASE_URL: {e}")))?;
    let host = parsed
        .host_str()
        .ok_or_else(|| AppError::BadRequest("PUBLIC_BASE_URL must include a hostname".into()))?
        .to_lowercase();

    // Allow localhost when testing against a local/mock Fish endpoint or in unit tests.
    let fish_is_local = Url::parse(fish_api_base_url)
        .ok()
        .and_then(|u| u.host_str().map(str::to_lowercase))
        .map(|h| h == "localhost" || h == "127.0.0.1")
        .unwrap_or(false);
    if fish_is_local || cfg!(test) {
        return Ok(());
    }

    let is_private_host = host == "localhost"
        || host == "127.0.0.1"
        || host == "::1"
        || host.ends_with(".local")
        || host.ends_with(".internal");
    if is_private_host {
        return Err(AppError::BadRequest(
            "PUBLIC_BASE_URL must be a publicly reachable HTTPS URL (Fish Agent Platform rejects localhost / .local / .internal webhooks). Set PUBLIC_BASE_URL or use the cloudflared tunnel profile."
                .into(),
        ));
    }
    Ok(())
}

/// Idempotently creates and publishes the 3 reusable Fish agents for a user
/// (`fish-line-onboarding`, `fish-line-inbound`, `fish-line-outbound`).
///
/// Serialized per user with a Postgres session advisory lock on a dedicated connection,
/// persisting every tool/agent ID immediately so concurrent calls or partial failures never
/// leak duplicate Fish resources.
pub async fn ensure_user_agents(svc: &AppServices, user_id: &str) -> AppResult<UserAgents> {
    // Fast path without taking advisory lock when all 3 agents exist at the current config version.
    let existing: ProvisionRow = sqlx::query_as(
        "SELECT fish_inbound_agent_id, fish_outbound_agent_id, fish_onboard_agent_id, \
         fish_consult_tool_id, fish_onboard_tool_id, fish_onboard_number_tool_id, \
         fish_agent_config_version, personal_phone_e164 \
         FROM users WHERE id = $1",
    )
    .bind(user_id)
    .fetch_one(svc.db.pool())
    .await?;

    if existing.fish_agent_config_version >= CURRENT_AGENT_CONFIG_VERSION
        && let (Some(inbound), Some(outbound), Some(onboarding)) = (
            existing.fish_inbound_agent_id,
            existing.fish_outbound_agent_id,
            existing.fish_onboard_agent_id,
        )
    {
        return Ok(UserAgents {
            inbound_agent_id: inbound,
            outbound_agent_id: outbound,
            onboarding_agent_id: onboarding,
        });
    }

    let creds = svc.fish_creds.credentials_for(user_id).await?;
    validate_public_webhook_url(&svc.config.public_base_url, &creds.api_base_url)?;

    // In-process per-user mutex avoids holding multiple pool connections under burst concurrency;
    // transaction-scoped advisory lock adds cross-replica safety and auto-releases on cancel/drop.
    let user_mutex = user_provision_mutex(user_id);
    let _in_proc_guard = user_mutex.lock().await;

    let mut lock_tx = svc.db.pool().begin().await?;
    let lock_key = format!("fish-line:provision:{user_id}");
    sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))")
        .bind(&lock_key)
        .execute(&mut *lock_tx)
        .await?;

    let result = ensure_user_agents_locked(svc, user_id, &creds).await;
    let _ = lock_tx.commit().await;
    result
}

async fn ensure_user_agents_locked(
    svc: &AppServices,
    user_id: &str,
    creds: &crate::traits::FishCredentials,
) -> AppResult<UserAgents> {
    let row: ProvisionRow = sqlx::query_as(
        "SELECT fish_inbound_agent_id, fish_outbound_agent_id, fish_onboard_agent_id, \
         fish_consult_tool_id, fish_onboard_tool_id, fish_onboard_number_tool_id, \
         fish_agent_config_version, personal_phone_e164 \
         FROM users WHERE id = $1",
    )
    .bind(user_id)
    .fetch_one(svc.db.pool())
    .await?;

    if row.fish_agent_config_version >= CURRENT_AGENT_CONFIG_VERSION
        && let (Some(inbound), Some(outbound), Some(onboarding)) = (
            row.fish_inbound_agent_id.clone(),
            row.fish_outbound_agent_id.clone(),
            row.fish_onboard_agent_id.clone(),
        )
    {
        return Ok(UserAgents {
            inbound_agent_id: inbound,
            outbound_agent_id: outbound,
            onboarding_agent_id: onboarding,
        });
    }

    let needs_upgrade = row.fish_agent_config_version < CURRENT_AGENT_CONFIG_VERSION;

    let base = svc.config.public_base_url.trim_end_matches('/');
    let webhook_secret = &svc.config.fish_webhook_secret;

    let consult_tool_id = match row.fish_consult_tool_id {
        Some(id) => id,
        None => {
            let id = svc
                .fish
                .create_webhook_tool(
                    creds,
                    json!({
                        "name": "consult_personal_brain",
                        "description": "Ask the caller's personal AI / terminal for missing information or a decision outside your brief while keeping the phone conversation natural.",
                        "tool_type": "webhook",
                        "method": "POST",
                        "url": format!("{base}/webhooks/fish/consult"),
                        "content_type": "application/json",
                        "headers": [{
                            "kind": "custom",
                            "name": "X-Webhook-Token",
                            "value": webhook_secret
                        }],
                        "execution_mode": "background",
                        "timeout_seconds": 240,
                        "pre_tool_speech": { "mode": "auto" },
                        "parameters": {
                            "type": "object",
                            "properties": {
                                "question": { "type": "string", "minLength": 1 },
                                "context": { "type": "string" },
                                "urgency": { "type": "string", "enum": ["normal", "high"] }
                            },
                            "required": ["question"]
                        },
                        "body_template": "{\"session_id\":\"{{system.session_id}}\",\"dialed_number\":\"{{system.dialed_number}}\",\"caller_number\":\"{{system.caller_number}}\",\"question\":\"{{question}}\",\"context\":\"{{context}}\",\"urgency\":\"{{urgency}}\"}"
                    }),
                )
                .await?;
            sqlx::query(
                "UPDATE users SET fish_consult_tool_id = $1, updated_at = NOW() WHERE id = $2",
            )
            .bind(&id)
            .bind(user_id)
            .execute(svc.db.pool())
            .await?;
            id
        }
    };

    let onboard_profile_tool_id = match row.fish_onboard_tool_id {
        Some(id) => id,
        None => {
            let id = svc
                .fish
                .create_webhook_tool(
                    creds,
                    json!({
                        "name": "save_onboarding_profile",
                        "description": "Save user profile fields collected during the voice onboarding call.",
                        "tool_type": "webhook",
                        "method": "POST",
                        "url": format!("{base}/webhooks/fish/onboarding-tool"),
                        "content_type": "application/json",
                        "headers": [{
                            "kind": "custom",
                            "name": "X-Webhook-Token",
                            "value": webhook_secret
                        }],
                        "execution_mode": "blocking",
                        "timeout_seconds": 15,
                        "parameters": {
                            "type": "object",
                            "properties": {
                                "pairing_code": { "type": "string" },
                                "full_name": { "type": "string" },
                                "preferred_name": { "type": "string" },
                                "zip_code": { "type": "string" },
                                "email": { "type": "string" },
                                "preferred_area_code": { "type": "string" },
                                "voice_clone_consent": { "type": "boolean" }
                            }
                        },
                        "body_template": "{\"session_id\":\"{{system.session_id}}\",\"pairing_code\":\"{{pairing_code}}\",\"full_name\":\"{{full_name}}\",\"preferred_name\":\"{{preferred_name}}\",\"zip_code\":\"{{zip_code}}\",\"email\":\"{{email}}\",\"preferred_area_code\":\"{{preferred_area_code}}\",\"voice_clone_consent\":\"{{voice_clone_consent}}\"}"
                    }),
                )
                .await?;
            sqlx::query(
                "UPDATE users SET fish_onboard_tool_id = $1, updated_at = NOW() WHERE id = $2",
            )
            .bind(&id)
            .bind(user_id)
            .execute(svc.db.pool())
            .await?;
            id
        }
    };

    let onboard_number_tool_id = match row.fish_onboard_number_tool_id {
        Some(id) => id,
        None => {
            let id = svc
                .fish
                .create_webhook_tool(
                    creds,
                    json!({
                        "name": "claim_phone_number",
                        "description": "Provision and assign a personal US Fish Line phone number to the caller during voice onboarding. Only call when the caller does not already have a Fish Line number and asks to pick one on this call.",
                        "tool_type": "webhook",
                        "method": "POST",
                        "url": format!("{base}/webhooks/fish/onboarding-number-tool"),
                        "content_type": "application/json",
                        "headers": [{
                            "kind": "custom",
                            "name": "X-Webhook-Token",
                            "value": webhook_secret
                        }],
                        "execution_mode": "blocking",
                        "timeout_seconds": 20,
                        "parameters": {
                            "type": "object",
                            "properties": {
                                "pairing_code": {
                                    "type": "string",
                                    "description": "Optional 6-digit pairing code if the call is not yet paired."
                                },
                                "area_code": {
                                    "type": "string",
                                    "description": "Preferred 3-digit US area code such as 240, 415, or 212."
                                },
                                "allow_fallback_area": {
                                    "type": "boolean",
                                    "description": "Set to true only if the caller explicitly says any available US area code is fine."
                                }
                            }
                        },
                        "body_template": "{\"session_id\":\"{{system.session_id}}\",\"pairing_code\":\"{{pairing_code}}\",\"area_code\":\"{{area_code}}\",\"allow_fallback_area\":\"{{allow_fallback_area}}\"}"
                    }),
                )
                .await?;
            sqlx::query(
                "UPDATE users SET fish_onboard_number_tool_id = $1, updated_at = NOW() WHERE id = $2",
            )
            .bind(&id)
            .bind(user_id)
            .execute(svc.db.pool())
            .await?;
            id
        }
    };

    let transfer_destinations = build_transfer_destinations(row.personal_phone_e164.as_deref());

    let inbound_config = json!({
        "prompt": {
            "system_prompt": "You are {{owner_name}}'s personal AI phone receptionist. Screen incoming calls politely and filter spam. Transfer policy (DND={{owner_dnd}}): {{transfer_policy}}. Owner instructions / greeting note: {{custom_greeting_note}}. Recent outbound context: {{recent_outbound_summary}}. Caller hint: {{caller_label}}. When a caller needs a decision, scheduling approval, or information not covered above, call `consult_personal_brain` while keeping the conversation natural.",
            "first_message_mode": "prompt",
            "first_message_prompt": "Greet the caller warmly on behalf of {{owner_name}}, honoring any note in {{custom_greeting_note}}, and ask how you can help."
        },
        "voice": {
            "engine": "fish_tts",
            "tts_model": AGENT_TTS_MODEL,
            "voice_id": DEFAULT_ASSISTANT_VOICE_ID,
            "expressive": true,
            "speaking_language": "en",
            "background_sound": {
                "preset": PHONE_LINE_NOISE_BED_PRESET,
                "volume": PHONE_LINE_NOISE_BED_VOLUME
            }
        },
        "asr": {
            "multilingual": true
        },
        "conversation": {
            "transfer_destinations": transfer_destinations
        },
        "tools": {
            "enabled": true,
            "tool_ids": [&consult_tool_id],
            "system_tools": {
                "hang_up_call": true
            }
        },
        "webhooks": {
            "conversation_init": {
                "url": format!("{base}/webhooks/fish/init"),
                "secret": webhook_secret,
                "timeout_seconds": 5
            },
            "post_call": [{
                "url": format!("{base}/webhooks/fish/post-call"),
                "secret": webhook_secret
            }]
        }
    });

    let inbound_id = match row.fish_inbound_agent_id {
        Some(existing) => {
            if needs_upgrade {
                let hash = svc
                    .fish
                    .patch_agent_config(creds, &existing, inbound_config)
                    .await?;
                svc.fish.publish_agent(creds, &existing, &hash).await?;
            }
            existing
        }
        None => {
            let id = svc
                .fish
                .create_agent(creds, "fish-line-inbound", OVERRIDES_ALLOWED)
                .await?;
            let hash = svc
                .fish
                .patch_agent_config(creds, &id, inbound_config)
                .await?;
            svc.fish.publish_agent(creds, &id, &hash).await?;
            sqlx::query(
                "UPDATE users SET fish_inbound_agent_id = $1, updated_at = NOW() WHERE id = $2",
            )
            .bind(&id)
            .bind(user_id)
            .execute(svc.db.pool())
            .await?;
            id
        }
    };

    let outbound_config = json!({
        "prompt": {
            "system_prompt": "You are making an outbound phone call on behalf of your owner. Follow the session brief carefully.",
            "first_message_mode": "prompt",
            "first_message_start": "wait_for_caller",
            "first_message_max_wait_ms": 3000
        },
        "voice": {
            "engine": "fish_tts",
            "tts_model": AGENT_TTS_MODEL,
            "voice_id": DEFAULT_ASSISTANT_VOICE_ID,
            "expressive": true,
            "speaking_language": "en",
            "background_sound": {
                "preset": PHONE_LINE_NOISE_BED_PRESET,
                "volume": PHONE_LINE_NOISE_BED_VOLUME
            }
        },
        "asr": {
            "multilingual": true
        },
        "conversation": {
            "transfer_destinations": transfer_destinations
        },
        "tools": {
            "enabled": true,
            "tool_ids": [&consult_tool_id],
            "system_tools": {
                "hang_up_call": true,
                "press_keys": { "enabled": true }
            }
        },
        "webhooks": {
            "post_call": [{
                "url": format!("{base}/webhooks/fish/post-call"),
                "secret": webhook_secret
            }]
        }
    });

    let outbound_id = match row.fish_outbound_agent_id {
        Some(existing) => {
            if needs_upgrade {
                let hash = svc
                    .fish
                    .patch_agent_config(creds, &existing, outbound_config)
                    .await?;
                svc.fish.publish_agent(creds, &existing, &hash).await?;
            }
            existing
        }
        None => {
            let id = svc
                .fish
                .create_agent(creds, "fish-line-outbound", OVERRIDES_ALLOWED)
                .await?;
            let hash = svc
                .fish
                .patch_agent_config(creds, &id, outbound_config)
                .await?;
            svc.fish.publish_agent(creds, &id, &hash).await?;
            sqlx::query(
                "UPDATE users SET fish_outbound_agent_id = $1, updated_at = NOW() WHERE id = $2",
            )
            .bind(&id)
            .bind(user_id)
            .execute(svc.db.pool())
            .await?;
            id
        }
    };

    let onboarding_config = json!({
        "prompt": {
            "system_prompt": ONBOARDING_SYSTEM_PROMPT,
            "first_message_mode": "fixed",
            "first_message": "Hey! Welcome to Fish Line. I can get your personal AI phone line set up in about two minutes — first, what name should I call you?"
        },
        "voice": {
            "engine": "live3",
            "speaking_language": "en",
            "background_sound": {
                "preset": PHONE_LINE_NOISE_BED_PRESET,
                "volume": PHONE_LINE_NOISE_BED_VOLUME
            }
        },
        "asr": {
            "multilingual": true
        },
        "tools": {
            "enabled": true,
            "tool_ids": [&onboard_profile_tool_id, &onboard_number_tool_id],
            "system_tools": {
                "hang_up_call": true
            }
        },
        "webhooks": {
            "conversation_init": {
                "url": format!("{base}/webhooks/fish/init"),
                "secret": webhook_secret,
                "timeout_seconds": 5
            },
            "post_call": [{
                "url": format!("{base}/webhooks/fish/post-call"),
                "secret": webhook_secret
            }]
        }
    });

    let onboarding_id = match row.fish_onboard_agent_id {
        Some(existing) => {
            if needs_upgrade {
                let hash = svc
                    .fish
                    .patch_agent_config(creds, &existing, onboarding_config)
                    .await?;
                svc.fish.publish_agent(creds, &existing, &hash).await?;
            }
            existing
        }
        None => {
            let id = svc
                .fish
                .create_agent(creds, "fish-line-onboarding", OVERRIDES_ALLOWED)
                .await?;
            let hash = svc
                .fish
                .patch_agent_config(creds, &id, onboarding_config)
                .await?;
            svc.fish.publish_agent(creds, &id, &hash).await?;
            sqlx::query(
                "UPDATE users SET fish_onboard_agent_id = $1, updated_at = NOW() WHERE id = $2",
            )
            .bind(&id)
            .bind(user_id)
            .execute(svc.db.pool())
            .await?;
            id
        }
    };

    if needs_upgrade {
        sqlx::query(
            "UPDATE users SET fish_agent_config_version = $1, updated_at = NOW() WHERE id = $2",
        )
        .bind(CURRENT_AGENT_CONFIG_VERSION)
        .bind(user_id)
        .execute(svc.db.pool())
        .await?;
    }

    Ok(UserAgents {
        inbound_agent_id: inbound_id,
        outbound_agent_id: outbound_id,
        onboarding_agent_id: onboarding_id,
    })
}

/// Syncs the user's personal mobile number as the warm-transfer destination on their inbound & outbound agents.
pub async fn sync_owner_transfer_destination(
    svc: &AppServices,
    user_id: &str,
    phone_e164: Option<&str>,
) -> AppResult<()> {
    let row: (Option<String>, Option<String>) = sqlx::query_as(
        "SELECT fish_inbound_agent_id, fish_outbound_agent_id FROM users WHERE id = $1",
    )
    .bind(user_id)
    .fetch_one(svc.db.pool())
    .await?;

    if row.0.is_none() && row.1.is_none() {
        return Ok(());
    }

    let creds = svc.fish_creds.credentials_for(user_id).await?;

    let destinations = build_transfer_destinations(phone_e164);
    for agent_id in [row.0, row.1].into_iter().flatten() {
        let hash = svc
            .fish
            .patch_agent_config(
                &creds,
                &agent_id,
                json!({
                    "conversation": {
                        "transfer_destinations": destinations
                    }
                }),
            )
            .await?;
        svc.fish.publish_agent(&creds, &agent_id, &hash).await?;
    }
    Ok(())
}

fn build_transfer_destinations(phone_e164: Option<&str>) -> serde_json::Value {
    match phone_e164.filter(|s| !s.trim().is_empty()) {
        Some(phone) => json!([{
            "type": "phone",
            "label": "Owner Mobile",
            "phone_number": phone.trim(),
            "description": "Transfer directly to the account owner's personal mobile phone with a short briefing.",
            "mode": "warm",
            "warm_connect": "confirm",
            "warm_human_detection": true,
            "on_failure": {
                "action": "return_to_agent",
                "message": "The owner could not pick up right now. Take a clear message instead."
            }
        }]),
        None => json!([]),
    }
}

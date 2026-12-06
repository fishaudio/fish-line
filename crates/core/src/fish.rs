use crate::{
    error::{AppError, AppResult},
    traits::FishCredentials,
};
use async_trait::async_trait;
use axum::{body::Body, http::StatusCode};
use chrono::{DateTime, Utc};
use fish_line_protocol::{AvailablePhoneNumber, RecordingTrack, TranscriptTurn};
use reqwest::{
    Client, RequestBuilder, header as reqwest_header,
    multipart::{Form, Part},
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::collections::{BTreeMap, HashMap};
use std::sync::Mutex;
use uuid::Uuid;

/// Streaming audio response returned by `FishApi::fetch_recording_stream`, preserving
/// upstream HTTP `Range` (`200` / `206` / `416`) headers without buffering the full track.
pub struct FishRecordingStream {
    pub status: StatusCode,
    pub content_type: String,
    pub content_length: Option<u64>,
    pub content_range: Option<String>,
    pub accept_ranges: Option<String>,
    pub body: Body,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FishPhoneNumber {
    pub id: String,
    pub phone_number: String,
    pub provider: String,
    pub status: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct FishSessionOverrides {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub first_message: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub first_message_start: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub system_prompt: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub voice_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub language: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FishCreatePhoneCallRequest {
    pub agent_id: String,
    pub phone_number_id: String,
    pub to_number: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dynamic_variables: Option<BTreeMap<String, Value>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub overrides: Option<FishSessionOverrides>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub metadata: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FishCallCreated {
    pub session_id: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FishCreateWebSessionRequest {
    pub agent_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dynamic_variables: Option<BTreeMap<String, Value>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub overrides: Option<FishSessionOverrides>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub metadata: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FishWebSessionCreated {
    pub session_id: String,
    pub livekit_url: String,
    pub token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FishRecordingResponse {
    pub session_id: String,
    pub status: String,
    pub tracks: Vec<RecordingTrack>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct FishSessionDetail {
    pub session_id: String,
    pub status: String,
    #[serde(default)]
    pub dial_status: Option<String>,
    #[serde(default)]
    pub duration_ms: Option<i64>,
    #[serde(default)]
    pub summary: Option<String>,
    #[serde(default)]
    pub transcript: Vec<TranscriptTurn>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FishSessionListenToken {
    pub session_id: String,
    pub expires_at: String,
    #[serde(default = "default_livekit_transport")]
    pub transport: String,
    pub livekit_url: String,
    pub token: String,
}

fn default_livekit_transport() -> String {
    "livekit".into()
}

#[async_trait]
pub trait FishApi: Send + Sync {
    async fn search_available_numbers(
        &self,
        creds: &FishCredentials,
        country_code: &str,
        area_code: Option<&str>,
    ) -> AppResult<Vec<AvailablePhoneNumber>>;

    async fn purchase_phone_number(
        &self,
        creds: &FishCredentials,
        phone_number: &str,
        label: Option<&str>,
        agent_id: Option<&str>,
    ) -> AppResult<FishPhoneNumber>;

    async fn update_phone_number(
        &self,
        creds: &FishCredentials,
        fish_number_id: &str,
        agent_id: Option<&str>,
        label: Option<&str>,
    ) -> AppResult<()>;

    async fn release_phone_number(
        &self,
        creds: &FishCredentials,
        fish_number_id: &str,
    ) -> AppResult<()>;

    async fn create_agent(
        &self,
        creds: &FishCredentials,
        name: &str,
        overrides_allowed: &[&str],
    ) -> AppResult<String>;

    async fn create_webhook_tool(
        &self,
        creds: &FishCredentials,
        payload: Value,
    ) -> AppResult<String>;

    async fn patch_agent_config(
        &self,
        creds: &FishCredentials,
        agent_id: &str,
        config_patch: Value,
    ) -> AppResult<String>;

    async fn publish_agent(
        &self,
        creds: &FishCredentials,
        agent_id: &str,
        expected_config_hash: &str,
    ) -> AppResult<()>;

    async fn create_phone_call(
        &self,
        creds: &FishCredentials,
        req: &FishCreatePhoneCallRequest,
        idempotency_key: &str,
    ) -> AppResult<FishCallCreated>;

    async fn create_web_session(
        &self,
        creds: &FishCredentials,
        req: &FishCreateWebSessionRequest,
    ) -> AppResult<FishWebSessionCreated>;

    async fn end_session(&self, creds: &FishCredentials, fish_session_id: &str) -> AppResult<()>;

    async fn get_session_detail(
        &self,
        creds: &FishCredentials,
        fish_session_id: &str,
    ) -> AppResult<FishSessionDetail>;

    async fn create_session_listen_token(
        &self,
        creds: &FishCredentials,
        fish_session_id: &str,
    ) -> AppResult<FishSessionListenToken>;

    async fn get_session_recording(
        &self,
        creds: &FishCredentials,
        fish_session_id: &str,
    ) -> AppResult<FishRecordingResponse>;

    async fn download_bytes(&self, url: &str) -> AppResult<Vec<u8>>;

    /// Streams a recording track directly from upstream storage, forwarding an optional
    /// HTTP `Range` header so browser seeks do not buffer the full file in server memory.
    async fn fetch_recording_stream(
        &self,
        url: &str,
        range: Option<&str>,
    ) -> AppResult<FishRecordingStream>;

    async fn create_instant_voice_clone(
        &self,
        creds: &FishCredentials,
        title: &str,
        audio_bytes: Vec<u8>,
        filename: &str,
        transcript: Option<&str>,
    ) -> AppResult<String>;

    async fn delete_voice_model(&self, creds: &FishCredentials, model_id: &str) -> AppResult<()>;

    async fn synthesize_tts(
        &self,
        creds: &FishCredentials,
        text: &str,
        reference_id: Option<&str>,
        model: &str,
    ) -> AppResult<Vec<u8>>;
}

pub struct HttpFishApi {
    client: Client,
}

impl HttpFishApi {
    pub fn new() -> Self {
        Self {
            client: Client::builder()
                .timeout(std::time::Duration::from_secs(120))
                .build()
                .expect("reqwest client"),
        }
    }

    fn authed(&self, builder: RequestBuilder, creds: &FishCredentials) -> RequestBuilder {
        let mut req = builder.bearer_auth(&creds.api_key);
        if let Some(team) = &creds.team_id {
            req = req.header("x-team-id", team);
        }
        if let Some(ws) = &creds.workspace_id {
            req = req.header("x-workspace-id", ws);
        }
        req
    }

    async fn parse_json<T: for<'de> Deserialize<'de>>(
        resp: reqwest::Response,
        op: &str,
    ) -> AppResult<T> {
        let status = resp.status();
        if !status.is_success() {
            let body = resp.text().await.unwrap_or_default();
            return Err(AppError::Upstream(format!(
                "fish {op} failed ({status}): {body}"
            )));
        }
        resp.json::<T>()
            .await
            .map_err(|e| AppError::Upstream(format!("fish {op} decode failed: {e}")))
    }
}

impl Default for HttpFishApi {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl FishApi for HttpFishApi {
    async fn search_available_numbers(
        &self,
        creds: &FishCredentials,
        country_code: &str,
        area_code: Option<&str>,
    ) -> AppResult<Vec<AvailablePhoneNumber>> {
        let base = creds.api_base_url.trim_end_matches('/');
        let mut query = vec![
            ("country_code", country_code.to_string()),
            ("number_type", "local".to_string()),
        ];
        if let Some(ac) = area_code.filter(|s| !s.trim().is_empty()) {
            query.push(("area_code", ac.trim().to_string()));
        }

        let resp = self
            .authed(
                self.client
                    .get(format!("{base}/v1/agent/available-phone-numbers"))
                    .query(&query),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("search_available_numbers: {e}")))?;

        let raw: Value = Self::parse_json(resp, "search_available_numbers").await?;
        let items = raw
            .get("available_phone_numbers")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();

        Ok(items
            .into_iter()
            .filter_map(|item| {
                let e164 = item
                    .get("e164_format")
                    .or_else(|| item.get("phone_number"))
                    .or_else(|| item.get("number"))
                    .and_then(Value::as_str)?
                    .to_string();
                Some(AvailablePhoneNumber {
                    e164,
                    region: item.get("region").and_then(Value::as_str).map(String::from),
                    locality: item
                        .get("locality")
                        .and_then(Value::as_str)
                        .map(String::from),
                })
            })
            .collect())
    }

    async fn purchase_phone_number(
        &self,
        creds: &FishCredentials,
        phone_number: &str,
        label: Option<&str>,
        agent_id: Option<&str>,
    ) -> AppResult<FishPhoneNumber> {
        let base = creds.api_base_url.trim_end_matches('/');
        let mut body = json!({
            "provider": "twilio",
            "phone_number": phone_number,
        });
        if let Some(l) = label {
            body["label"] = json!(l);
        }
        if let Some(a) = agent_id {
            body["agent_id"] = json!(a);
        }

        let resp = self
            .authed(
                self.client
                    .post(format!("{base}/v1/agent/phone-numbers"))
                    .json(&body),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("purchase_phone_number: {e}")))?;

        let status = resp.status();
        if !status.is_success() {
            let err_body = resp.text().await.unwrap_or_default();
            tracing::warn!(%status, body = %err_body, "fish purchase_phone_number failed");
            return Err(match status.as_u16() {
                409 => AppError::Conflict("that phone number is no longer available".into()),
                400 | 422 => AppError::BadRequest("invalid phone number purchase request".into()),
                402 | 429 => AppError::QuotaExceeded(
                    "insufficient Fish Audio credit or rate limit reached while purchasing a phone number".into(),
                ),
                403 => AppError::Forbidden(
                    "this account is not permitted to purchase a phone number".into(),
                ),
                _ => AppError::Upstream(format!(
                    "fish purchase_phone_number failed ({status}): {err_body}"
                )),
            });
        }

        let raw: Value = resp.json().await.map_err(|e| {
            AppError::Upstream(format!("fish purchase_phone_number invalid JSON: {e}"))
        })?;
        let id = raw
            .get("phone_number_id")
            .or_else(|| raw.get("id"))
            .and_then(Value::as_str)
            .ok_or_else(|| {
                AppError::Upstream("purchase_phone_number response missing phone_number_id".into())
            })?
            .to_string();
        Ok(FishPhoneNumber {
            id,
            phone_number: raw
                .get("phone_number")
                .and_then(Value::as_str)
                .unwrap_or(phone_number)
                .to_string(),
            provider: raw
                .get("provider")
                .and_then(Value::as_str)
                .unwrap_or("twilio")
                .to_string(),
            status: raw
                .get("status")
                .and_then(Value::as_str)
                .unwrap_or("active")
                .to_string(),
        })
    }

    async fn update_phone_number(
        &self,
        creds: &FishCredentials,
        fish_number_id: &str,
        agent_id: Option<&str>,
        label: Option<&str>,
    ) -> AppResult<()> {
        let base = creds.api_base_url.trim_end_matches('/');
        let mut body = serde_json::Map::new();
        if let Some(a) = agent_id {
            body.insert("agent_id".into(), json!(a));
        }
        if let Some(l) = label {
            body.insert("label".into(), json!(l));
        }

        let resp = self
            .authed(
                self.client
                    .patch(format!("{base}/v1/agent/phone-numbers/{fish_number_id}"))
                    .json(&Value::Object(body)),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("update_phone_number: {e}")))?;

        let _: Value = Self::parse_json(resp, "update_phone_number").await?;
        Ok(())
    }

    async fn release_phone_number(
        &self,
        creds: &FishCredentials,
        fish_number_id: &str,
    ) -> AppResult<()> {
        let base = creds.api_base_url.trim_end_matches('/');
        let resp = self
            .authed(
                self.client
                    .delete(format!("{base}/v1/agent/phone-numbers/{fish_number_id}")),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("release_phone_number: {e}")))?;

        if resp.status().as_u16() == 404 || resp.status().is_success() {
            return Ok(());
        }
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        Err(AppError::Upstream(format!(
            "fish release_phone_number failed ({status}): {body}"
        )))
    }

    async fn create_agent(
        &self,
        creds: &FishCredentials,
        name: &str,
        overrides_allowed: &[&str],
    ) -> AppResult<String> {
        let base = creds.api_base_url.trim_end_matches('/');
        let resp = self
            .authed(
                self.client
                    .post(format!("{base}/v1/agent/agents"))
                    .json(&json!({ "name": name })),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("create_agent: {e}")))?;

        let raw: Value = Self::parse_json(resp, "create_agent").await?;
        let agent_id = raw
            .get("agent_id")
            .or_else(|| raw.get("id"))
            .and_then(Value::as_str)
            .map(String::from)
            .ok_or_else(|| AppError::Upstream("create_agent response missing agent_id".into()))?;

        // Public v1 API sets `overrides_allowed` via PATCH /v1/agent/agents/{agent_id}.
        if !overrides_allowed.is_empty() {
            let update_resp = self
                .authed(
                    self.client
                        .patch(format!("{base}/v1/agent/agents/{agent_id}"))
                        .json(&json!({ "overrides_allowed": overrides_allowed })),
                    creds,
                )
                .send()
                .await
                .map_err(|e| AppError::Upstream(format!("update_agent overrides_allowed: {e}")))?;
            let _: Value = Self::parse_json(update_resp, "update_agent overrides_allowed").await?;
        }

        Ok(agent_id)
    }

    async fn create_webhook_tool(
        &self,
        creds: &FishCredentials,
        payload: Value,
    ) -> AppResult<String> {
        let base = creds.api_base_url.trim_end_matches('/');
        let resp = self
            .authed(
                self.client
                    .post(format!("{base}/v1/agent/tools"))
                    .json(&payload),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("create_webhook_tool: {e}")))?;

        let raw: Value = Self::parse_json(resp, "create_webhook_tool").await?;
        raw.get("tool_id")
            .or_else(|| raw.get("id"))
            .and_then(Value::as_str)
            .map(String::from)
            .ok_or_else(|| {
                AppError::Upstream("create_webhook_tool response missing tool_id".into())
            })
    }

    async fn patch_agent_config(
        &self,
        creds: &FishCredentials,
        agent_id: &str,
        config_patch: Value,
    ) -> AppResult<String> {
        let base = creds.api_base_url.trim_end_matches('/');
        let resp = self
            .authed(
                self.client
                    .patch(format!("{base}/v1/agent/agents/{agent_id}/config"))
                    .json(&config_patch),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("patch_agent_config: {e}")))?;

        let raw: Value = Self::parse_json(resp, "patch_agent_config").await?;
        Ok(raw
            .get("config_hash")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string())
    }

    async fn publish_agent(
        &self,
        creds: &FishCredentials,
        agent_id: &str,
        expected_config_hash: &str,
    ) -> AppResult<()> {
        let base = creds.api_base_url.trim_end_matches('/');
        let mut body = json!({});
        if !expected_config_hash.is_empty() {
            body["expected_config_hash"] = json!(expected_config_hash);
        }

        let resp = self
            .authed(
                self.client
                    .post(format!("{base}/v1/agent/agents/{agent_id}/publish"))
                    .json(&body),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("publish_agent: {e}")))?;

        let _: Value = Self::parse_json(resp, "publish_agent").await?;
        Ok(())
    }

    async fn create_phone_call(
        &self,
        creds: &FishCredentials,
        req: &FishCreatePhoneCallRequest,
        idempotency_key: &str,
    ) -> AppResult<FishCallCreated> {
        let base = creds.api_base_url.trim_end_matches('/');
        let resp = self
            .authed(
                self.client
                    .post(format!("{base}/v1/agent/phone-calls"))
                    .header("Idempotency-Key", idempotency_key)
                    .json(req),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("create_phone_call: {e}")))?;

        Self::parse_json(resp, "create_phone_call").await
    }

    async fn create_web_session(
        &self,
        creds: &FishCredentials,
        req: &FishCreateWebSessionRequest,
    ) -> AppResult<FishWebSessionCreated> {
        let base = creds.api_base_url.trim_end_matches('/');
        let resp = self
            .authed(
                self.client
                    .post(format!("{base}/v1/agent/sessions"))
                    .json(req),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("create_web_session: {e}")))?;

        Self::parse_json(resp, "create_web_session").await
    }

    async fn end_session(&self, creds: &FishCredentials, fish_session_id: &str) -> AppResult<()> {
        let base = creds.api_base_url.trim_end_matches('/');
        let resp = self
            .authed(
                self.client
                    .post(format!("{base}/v1/agent/sessions/{fish_session_id}/end"))
                    .header(reqwest::header::CONTENT_LENGTH, 0),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("end_session: {e}")))?;

        if resp.status().is_success() || resp.status().as_u16() == 404 {
            return Ok(());
        }
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        Err(AppError::Upstream(format!(
            "fish end_session failed ({status}): {body}"
        )))
    }

    async fn get_session_detail(
        &self,
        creds: &FishCredentials,
        fish_session_id: &str,
    ) -> AppResult<FishSessionDetail> {
        let base = creds.api_base_url.trim_end_matches('/');
        let resp = self
            .authed(
                self.client
                    .get(format!("{base}/v1/agent/sessions/{fish_session_id}"))
                    .timeout(std::time::Duration::from_secs(4)),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("get_session_detail: {e}")))?;

        let raw: Value = Self::parse_json(resp, "get_session_detail").await?;
        Ok(parse_fish_session_detail(fish_session_id, &raw))
    }

    async fn create_session_listen_token(
        &self,
        creds: &FishCredentials,
        fish_session_id: &str,
    ) -> AppResult<FishSessionListenToken> {
        let base = creds.api_base_url.trim_end_matches('/');
        let resp = self
            .authed(
                self.client
                    .post(format!("{base}/v1/agent/sessions/{fish_session_id}/listen"))
                    .header(reqwest::header::CONTENT_LENGTH, 0)
                    .timeout(std::time::Duration::from_secs(10)),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("create_session_listen_token: {e}")))?;

        if resp.status().as_u16() == 409 {
            let body = resp.text().await.unwrap_or_default();
            return Err(AppError::Conflict(if body.trim().is_empty() {
                "session is not currently live".into()
            } else {
                body
            }));
        }
        Self::parse_json(resp, "create_session_listen_token").await
    }

    async fn get_session_recording(
        &self,
        creds: &FishCredentials,
        fish_session_id: &str,
    ) -> AppResult<FishRecordingResponse> {
        let base = creds.api_base_url.trim_end_matches('/');
        let resp = self
            .authed(
                self.client.get(format!(
                    "{base}/v1/agent/sessions/{fish_session_id}/recording"
                )),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("get_session_recording: {e}")))?;

        Self::parse_json(resp, "get_session_recording").await
    }

    async fn download_bytes(&self, url: &str) -> AppResult<Vec<u8>> {
        let resp = self
            .client
            .get(url)
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("download_bytes: {e}")))?;
        if !resp.status().is_success() {
            return Err(AppError::Upstream(format!(
                "download_bytes failed with status {}",
                resp.status()
            )));
        }
        resp.bytes()
            .await
            .map(|b| b.to_vec())
            .map_err(|e| AppError::Upstream(format!("download_bytes read: {e}")))
    }

    async fn fetch_recording_stream(
        &self,
        url: &str,
        range: Option<&str>,
    ) -> AppResult<FishRecordingStream> {
        let mut req = self.client.get(url);
        if let Some(r) = range {
            req = req.header(reqwest_header::RANGE, r);
        }
        let resp = req
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("fetch_recording_stream: {e}")))?;
        let raw_status = resp.status();
        let status = StatusCode::from_u16(raw_status.as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
        if status == StatusCode::RANGE_NOT_SATISFIABLE {
            let content_range = resp
                .headers()
                .get(reqwest_header::CONTENT_RANGE)
                .and_then(|v| v.to_str().ok())
                .map(String::from);
            return Ok(FishRecordingStream {
                status,
                content_type: "application/octet-stream".into(),
                content_length: Some(0),
                content_range,
                accept_ranges: Some("bytes".into()),
                body: Body::empty(),
            });
        }
        if !raw_status.is_success() {
            return Err(AppError::Upstream(format!(
                "fetch_recording_stream failed with status {raw_status}"
            )));
        }
        let content_type = resp
            .headers()
            .get(reqwest_header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .filter(|ct| !ct.trim().is_empty() && *ct != "application/octet-stream")
            .map(String::from)
            .unwrap_or_else(|| infer_audio_content_type_from_url(url).to_string());
        let content_length = resp.content_length();
        let content_range = resp
            .headers()
            .get(reqwest_header::CONTENT_RANGE)
            .and_then(|v| v.to_str().ok())
            .map(String::from);
        let accept_ranges = resp
            .headers()
            .get(reqwest_header::ACCEPT_RANGES)
            .and_then(|v| v.to_str().ok())
            .map(String::from)
            .or_else(|| Some("bytes".into()));

        Ok(FishRecordingStream {
            status,
            content_type,
            content_length,
            content_range,
            accept_ranges,
            body: Body::from_stream(resp.bytes_stream()),
        })
    }

    async fn create_instant_voice_clone(
        &self,
        creds: &FishCredentials,
        title: &str,
        audio_bytes: Vec<u8>,
        filename: &str,
        transcript: Option<&str>,
    ) -> AppResult<String> {
        let base = creds.api_base_url.trim_end_matches('/');
        let file_part = Part::bytes(audio_bytes).file_name(filename.to_string());
        let mut form = Form::new()
            .text("visibility", "private")
            .text("type", "tts")
            .text("train_mode", "fast")
            .text("title", title.to_string())
            .text("enhance_audio_quality", "true")
            .part("voices", file_part);

        if let Some(t) = transcript.filter(|s| !s.trim().is_empty()) {
            form = form.text("texts", t.to_string());
        }

        let resp = self
            .authed(
                self.client.post(format!("{base}/model")).multipart(form),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("create_instant_voice_clone: {e}")))?;

        let raw: Value = Self::parse_json(resp, "create_instant_voice_clone").await?;
        raw.get("_id")
            .or_else(|| raw.get("id"))
            .and_then(Value::as_str)
            .map(String::from)
            .ok_or_else(|| AppError::Upstream("POST /model response missing _id".into()))
    }

    async fn delete_voice_model(&self, creds: &FishCredentials, model_id: &str) -> AppResult<()> {
        let base = creds.api_base_url.trim_end_matches('/');
        let resp = self
            .authed(
                self.client.delete(format!("{base}/model/{model_id}")),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("delete_voice_model: {e}")))?;

        if resp.status().is_success() || resp.status().as_u16() == 404 {
            return Ok(());
        }
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        Err(AppError::Upstream(format!(
            "fish delete_voice_model failed ({status}): {body}"
        )))
    }

    async fn synthesize_tts(
        &self,
        creds: &FishCredentials,
        text: &str,
        reference_id: Option<&str>,
        model: &str,
    ) -> AppResult<Vec<u8>> {
        let base = creds.api_base_url.trim_end_matches('/');
        let mut body = json!({
            "text": text,
            "format": "wav",
        });
        if let Some(r) = reference_id {
            body["reference_id"] = json!(r);
        }

        let resp = self
            .authed(
                self.client
                    .post(format!("{base}/v1/tts"))
                    .header("model", model)
                    .json(&body),
                creds,
            )
            .send()
            .await
            .map_err(|e| AppError::Upstream(format!("synthesize_tts: {e}")))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let err_body = resp.text().await.unwrap_or_default();
            return Err(AppError::Upstream(format!(
                "fish synthesize_tts failed ({status}): {err_body}"
            )));
        }
        resp.bytes()
            .await
            .map(|b| b.to_vec())
            .map_err(|e| AppError::Upstream(format!("synthesize_tts read: {e}")))
    }
}

fn infer_audio_content_type_from_url(url: &str) -> &'static str {
    let path = url::Url::parse(url)
        .ok()
        .map(|u| u.path().to_ascii_lowercase())
        .unwrap_or_default();
    if path.ends_with(".ogg") || path.ends_with(".opus") {
        "audio/ogg"
    } else if path.ends_with(".wav") {
        "audio/wav"
    } else if path.ends_with(".mp3") {
        "audio/mpeg"
    } else if path.ends_with(".m4a") || path.ends_with(".mp4") {
        "audio/mp4"
    } else if path.ends_with(".webm") {
        "audio/webm"
    } else if path.ends_with(".flac") {
        "audio/flac"
    } else {
        "application/octet-stream"
    }
}

/// Deterministic in-memory Fish API test double recording all calls for integration tests.
#[derive(Default)]
pub struct MockFishApi {
    pub created_agents: Mutex<Vec<String>>,
    pub patched_configs: Mutex<Vec<(String, Value)>>,
    pub phone_calls: Mutex<Vec<FishCreatePhoneCallRequest>>,
    pub web_sessions: Mutex<Vec<FishCreateWebSessionRequest>>,
    pub purchased_numbers: Mutex<Vec<String>>,
    pub cloned_voices: Mutex<Vec<(String, usize)>>,
    pub deleted_voices: Mutex<Vec<String>>,
    pub tts_requests: Mutex<Vec<(String, Option<String>, String)>>,
    /// Number of initial `get_session_recording` calls that return `"processing"` before `"complete"`.
    pub recording_pending_polls: std::sync::atomic::AtomicUsize,
    /// Optional per-session live detail fixtures returned by `get_session_detail`.
    pub session_details: Mutex<HashMap<String, FishSessionDetail>>,
    /// When true, `get_session_detail` returns an upstream error to test graceful fallback.
    pub fail_session_detail: std::sync::atomic::AtomicBool,
    /// Test hook for `purchase_phone_number`: `0` = succeed, `1` = 409 Conflict on first attempt then succeed, `2` = Upstream timeout.
    pub purchase_failure_mode: std::sync::atomic::AtomicU8,
    /// Optional artificial delay (ms) inside `purchase_phone_number` for cancellation-safety tests.
    pub purchase_delay_ms: std::sync::atomic::AtomicU64,
    /// Optional override audio returned by `download_bytes` for voice-cloning tests.
    pub mock_recording_bytes: Mutex<Option<Vec<u8>>>,
    /// Area codes that `search_available_numbers` should report as empty inventory.
    pub unavailable_area_codes: Mutex<Vec<String>>,
}

impl MockFishApi {
    pub fn new() -> Self {
        Self::default()
    }
}

#[async_trait]
impl FishApi for MockFishApi {
    async fn search_available_numbers(
        &self,
        _creds: &FishCredentials,
        _country_code: &str,
        area_code: Option<&str>,
    ) -> AppResult<Vec<AvailablePhoneNumber>> {
        if let Some(area) = area_code
            && self
                .unavailable_area_codes
                .lock()
                .unwrap()
                .iter()
                .any(|a| a == area)
        {
            return Ok(Vec::new());
        }
        let prefix = area_code.unwrap_or("415");
        Ok(vec![
            AvailablePhoneNumber {
                e164: format!("+1{prefix}5550101"),
                region: Some("CA".into()),
                locality: Some("San Francisco".into()),
            },
            AvailablePhoneNumber {
                e164: format!("+1{prefix}5550102"),
                region: Some("CA".into()),
                locality: Some("San Francisco".into()),
            },
        ])
    }

    async fn purchase_phone_number(
        &self,
        _creds: &FishCredentials,
        phone_number: &str,
        _label: Option<&str>,
        _agent_id: Option<&str>,
    ) -> AppResult<FishPhoneNumber> {
        let delay_ms = self
            .purchase_delay_ms
            .load(std::sync::atomic::Ordering::SeqCst);
        if delay_ms > 0 {
            tokio::time::sleep(std::time::Duration::from_millis(delay_ms)).await;
        }
        self.purchased_numbers
            .lock()
            .unwrap()
            .push(phone_number.to_string());
        match self
            .purchase_failure_mode
            .load(std::sync::atomic::Ordering::SeqCst)
        {
            1 => {
                // Simulate a definite 409 Conflict once, then let the next candidate succeed.
                self.purchase_failure_mode
                    .store(0, std::sync::atomic::Ordering::SeqCst);
                return Err(AppError::Conflict(format!(
                    "phone number {phone_number} is no longer available"
                )));
            }
            2 => {
                return Err(AppError::Upstream(
                    "purchase_phone_number: mock timeout after send".into(),
                ));
            }
            _ => {}
        }
        Ok(FishPhoneNumber {
            id: format!("pn_{}", Uuid::now_v7().simple()),
            phone_number: phone_number.to_string(),
            provider: "twilio".into(),
            status: "active".into(),
        })
    }

    async fn update_phone_number(
        &self,
        _creds: &FishCredentials,
        _fish_number_id: &str,
        _agent_id: Option<&str>,
        _label: Option<&str>,
    ) -> AppResult<()> {
        Ok(())
    }

    async fn release_phone_number(
        &self,
        _creds: &FishCredentials,
        _fish_number_id: &str,
    ) -> AppResult<()> {
        Ok(())
    }

    async fn create_agent(
        &self,
        _creds: &FishCredentials,
        name: &str,
        _overrides_allowed: &[&str],
    ) -> AppResult<String> {
        let id = format!("ag_{}_{}", name.replace('-', "_"), Uuid::now_v7().simple());
        self.created_agents.lock().unwrap().push(id.clone());
        Ok(id)
    }

    async fn create_webhook_tool(
        &self,
        _creds: &FishCredentials,
        _payload: Value,
    ) -> AppResult<String> {
        Ok(format!("tool_{}", Uuid::now_v7().simple()))
    }

    async fn patch_agent_config(
        &self,
        _creds: &FishCredentials,
        agent_id: &str,
        config_patch: Value,
    ) -> AppResult<String> {
        self.patched_configs
            .lock()
            .unwrap()
            .push((agent_id.to_string(), config_patch));
        Ok("hash_mock_1".into())
    }

    async fn publish_agent(
        &self,
        _creds: &FishCredentials,
        _agent_id: &str,
        _expected_config_hash: &str,
    ) -> AppResult<()> {
        Ok(())
    }

    async fn create_phone_call(
        &self,
        _creds: &FishCredentials,
        req: &FishCreatePhoneCallRequest,
        _idempotency_key: &str,
    ) -> AppResult<FishCallCreated> {
        self.phone_calls.lock().unwrap().push(req.clone());
        Ok(FishCallCreated {
            session_id: format!("sess_{}", Uuid::now_v7().simple()),
            status: "queued".into(),
        })
    }

    async fn create_web_session(
        &self,
        _creds: &FishCredentials,
        req: &FishCreateWebSessionRequest,
    ) -> AppResult<FishWebSessionCreated> {
        self.web_sessions.lock().unwrap().push(req.clone());
        Ok(FishWebSessionCreated {
            session_id: format!("wsess_{}", Uuid::now_v7().simple()),
            livekit_url: "wss://mock.livekit.local".into(),
            token: "lk_mock_jwt_token".into(),
        })
    }

    async fn end_session(&self, _creds: &FishCredentials, _fish_session_id: &str) -> AppResult<()> {
        Ok(())
    }

    async fn get_session_detail(
        &self,
        _creds: &FishCredentials,
        fish_session_id: &str,
    ) -> AppResult<FishSessionDetail> {
        if self
            .fail_session_detail
            .load(std::sync::atomic::Ordering::SeqCst)
        {
            return Err(AppError::Upstream(
                "mock get_session_detail transient error".into(),
            ));
        }
        if let Some(detail) = self
            .session_details
            .lock()
            .unwrap()
            .get(fish_session_id)
            .cloned()
        {
            return Ok(detail);
        }
        Ok(FishSessionDetail {
            session_id: fish_session_id.to_string(),
            status: "pending".into(),
            ..Default::default()
        })
    }

    async fn create_session_listen_token(
        &self,
        _creds: &FishCredentials,
        fish_session_id: &str,
    ) -> AppResult<FishSessionListenToken> {
        Ok(FishSessionListenToken {
            session_id: fish_session_id.to_string(),
            expires_at: (Utc::now() + chrono::Duration::minutes(15)).to_rfc3339(),
            transport: "livekit".into(),
            livekit_url: "wss://mock.livekit.local".into(),
            token: "lk_mock_listen_jwt".into(),
        })
    }

    async fn get_session_recording(
        &self,
        _creds: &FishCredentials,
        fish_session_id: &str,
    ) -> AppResult<FishRecordingResponse> {
        loop {
            let cur = self
                .recording_pending_polls
                .load(std::sync::atomic::Ordering::SeqCst);
            if cur == 0 {
                break;
            }
            if self
                .recording_pending_polls
                .compare_exchange(
                    cur,
                    cur - 1,
                    std::sync::atomic::Ordering::SeqCst,
                    std::sync::atomic::Ordering::SeqCst,
                )
                .is_ok()
            {
                return Ok(FishRecordingResponse {
                    session_id: fish_session_id.to_string(),
                    status: "processing".into(),
                    tracks: vec![RecordingTrack {
                        role: "user".into(),
                        status: "active".into(),
                        url: None,
                        proxy_url: None,
                        duration_ms: None,
                    }],
                });
            }
        }
        Ok(FishRecordingResponse {
            session_id: fish_session_id.to_string(),
            status: "complete".into(),
            tracks: vec![
                RecordingTrack {
                    role: "agent".into(),
                    status: "complete".into(),
                    url: Some("https://mock.storage.local/agent.wav".into()),
                    proxy_url: None,
                    duration_ms: Some(25_000),
                },
                RecordingTrack {
                    role: "user".into(),
                    status: "complete".into(),
                    url: Some("https://mock.storage.local/user.wav".into()),
                    proxy_url: None,
                    duration_ms: Some(24_000),
                },
            ],
        })
    }

    async fn download_bytes(&self, _url: &str) -> AppResult<Vec<u8>> {
        if let Some(custom) = self.mock_recording_bytes.lock().unwrap().clone() {
            return Ok(custom);
        }
        Ok(minimal_voiced_wav(24_000, 12_000))
    }

    async fn fetch_recording_stream(
        &self,
        url: &str,
        range: Option<&str>,
    ) -> AppResult<FishRecordingStream> {
        let bytes = minimal_silent_wav(16_000, 16_000);
        let total = bytes.len();
        let content_type = infer_audio_content_type_from_url(url).to_string();
        if let Some(raw_range) = range.map(str::trim)
            && let Some(spec) = raw_range
                .strip_prefix("bytes=")
                .or_else(|| raw_range.strip_prefix("BYTES="))
                .map(str::trim)
            && !spec.contains(',')
            && let Some((start_s, end_s)) = spec.split_once('-')
        {
            if total == 0 {
                return Ok(FishRecordingStream {
                    status: StatusCode::RANGE_NOT_SATISFIABLE,
                    content_type,
                    content_length: Some(0),
                    content_range: Some("bytes */0".into()),
                    accept_ranges: Some("bytes".into()),
                    body: Body::empty(),
                });
            }
            if let Ok(start) = start_s.parse::<usize>() {
                if start >= total {
                    return Ok(FishRecordingStream {
                        status: StatusCode::RANGE_NOT_SATISFIABLE,
                        content_type,
                        content_length: Some(0),
                        content_range: Some(format!("bytes */{total}")),
                        accept_ranges: Some("bytes".into()),
                        body: Body::empty(),
                    });
                }
                let end = if end_s.is_empty() {
                    total - 1
                } else {
                    match end_s.parse::<usize>() {
                        Ok(e) if e >= start => e.min(total - 1),
                        Ok(_) => {
                            return Ok(FishRecordingStream {
                                status: StatusCode::RANGE_NOT_SATISFIABLE,
                                content_type,
                                content_length: Some(0),
                                content_range: Some(format!("bytes */{total}")),
                                accept_ranges: Some("bytes".into()),
                                body: Body::empty(),
                            });
                        }
                        Err(_) => total - 1,
                    }
                };
                let slice = bytes[start..=end].to_vec();
                return Ok(FishRecordingStream {
                    status: StatusCode::PARTIAL_CONTENT,
                    content_type,
                    content_length: Some(slice.len() as u64),
                    content_range: Some(format!("bytes {start}-{end}/{total}")),
                    accept_ranges: Some("bytes".into()),
                    body: Body::from(slice),
                });
            }
        }
        Ok(FishRecordingStream {
            status: StatusCode::OK,
            content_type,
            content_length: Some(total as u64),
            content_range: None,
            accept_ranges: Some("bytes".into()),
            body: Body::from(bytes),
        })
    }

    async fn create_instant_voice_clone(
        &self,
        _creds: &FishCredentials,
        title: &str,
        audio_bytes: Vec<u8>,
        _filename: &str,
        _transcript: Option<&str>,
    ) -> AppResult<String> {
        self.cloned_voices
            .lock()
            .unwrap()
            .push((title.to_string(), audio_bytes.len()));
        Ok(format!("voice_{}", Uuid::now_v7().simple()))
    }

    async fn delete_voice_model(&self, _creds: &FishCredentials, model_id: &str) -> AppResult<()> {
        self.deleted_voices
            .lock()
            .unwrap()
            .push(model_id.to_string());
        Ok(())
    }

    async fn synthesize_tts(
        &self,
        _creds: &FishCredentials,
        text: &str,
        reference_id: Option<&str>,
        model: &str,
    ) -> AppResult<Vec<u8>> {
        self.tts_requests.lock().unwrap().push((
            text.to_string(),
            reference_id.map(String::from),
            model.to_string(),
        ));
        Ok(minimal_silent_wav(16_000, 8_000))
    }
}

/// Generates a tiny valid 16-bit mono PCM WAV buffer for tests & mocks.
pub fn minimal_silent_wav(sample_rate: u32, num_samples: usize) -> Vec<u8> {
    let data_bytes = (num_samples * 2) as u32;
    let riff_size = 36 + data_bytes;
    let byte_rate = sample_rate * 2;

    let mut out = Vec::with_capacity((44 + data_bytes) as usize);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&riff_size.to_le_bytes());
    out.extend_from_slice(b"WAVE");
    out.extend_from_slice(b"fmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes()); // PCM
    out.extend_from_slice(&1u16.to_le_bytes()); // mono
    out.extend_from_slice(&sample_rate.to_le_bytes());
    out.extend_from_slice(&byte_rate.to_le_bytes());
    out.extend_from_slice(&2u16.to_le_bytes()); // block align
    out.extend_from_slice(&16u16.to_le_bytes()); // bits per sample
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data_bytes.to_le_bytes());
    out.resize((44 + data_bytes) as usize, 0);
    out
}

/// Generates a valid 16-bit mono PCM WAV buffer containing a steady voiced sine wave for tests.
pub fn minimal_voiced_wav(sample_rate: u32, duration_ms: usize) -> Vec<u8> {
    let num_samples = ((sample_rate as u64) * (duration_ms as u64) / 1000) as usize;
    let data_bytes = (num_samples * 2) as u32;
    let riff_size = 36 + data_bytes;
    let byte_rate = sample_rate * 2;

    let mut out = Vec::with_capacity((44 + data_bytes) as usize);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&riff_size.to_le_bytes());
    out.extend_from_slice(b"WAVE");
    out.extend_from_slice(b"fmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes()); // PCM
    out.extend_from_slice(&1u16.to_le_bytes()); // mono
    out.extend_from_slice(&sample_rate.to_le_bytes());
    out.extend_from_slice(&byte_rate.to_le_bytes());
    out.extend_from_slice(&2u16.to_le_bytes()); // block align
    out.extend_from_slice(&16u16.to_le_bytes()); // bits per sample
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data_bytes.to_le_bytes());
    for i in 0..num_samples {
        let t = i as f64 / sample_rate as f64;
        let sample = ((2.0 * std::f64::consts::PI * 220.0 * t).sin() * 0.25 * 32767.0)
            .round()
            .clamp(-32768.0, 32767.0) as i16;
        out.extend_from_slice(&sample.to_le_bytes());
    }
    out
}

/// Parses Fish's `GET /v1/agent/sessions/{session_id}` JSON into `FishSessionDetail`.
pub fn parse_fish_session_detail(fallback_session_id: &str, raw: &Value) -> FishSessionDetail {
    let session_id = raw
        .get("session_id")
        .and_then(Value::as_str)
        .unwrap_or(fallback_session_id)
        .to_string();
    let status = raw
        .get("status")
        .and_then(Value::as_str)
        .unwrap_or("unknown")
        .to_string();
    let dial_status = raw
        .get("dial_status")
        .and_then(Value::as_str)
        .map(String::from);
    let duration_ms = raw.get("duration_ms").and_then(Value::as_i64).or_else(|| {
        raw.get("duration_seconds")
            .and_then(Value::as_f64)
            .map(|s| (s * 1000.0).round() as i64)
    });
    let summary = raw
        .get("analysis")
        .and_then(|a| a.get("summary"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from);

    let parse_ts = |v: Option<&Value>| -> Option<DateTime<Utc>> {
        v.and_then(Value::as_str)
            .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
            .map(|dt| dt.with_timezone(&Utc))
    };

    let mut transcript = Vec::new();
    if let Some(items) = raw.get("items").and_then(Value::as_array) {
        for item in items {
            let kind = item.get("type").and_then(Value::as_str);
            if let Some(k) = kind
                && k != "message"
            {
                continue;
            }
            let Some(role) = item.get("role").and_then(Value::as_str) else {
                continue;
            };
            if role != "user" && role != "assistant" && role != "agent" {
                continue;
            }
            let Some(text) = item
                .get("content")
                .or_else(|| item.get("text"))
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
            else {
                continue;
            };
            transcript.push(TranscriptTurn {
                role: role.to_string(),
                text: text.to_string(),
                started_at: parse_ts(item.get("started_at").or_else(|| item.get("created_at"))),
                ended_at: parse_ts(item.get("ended_at")),
            });
        }
    }

    FishSessionDetail {
        session_id,
        status,
        dial_status,
        duration_ms,
        summary,
        transcript,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_live_fish_session_detail_messages_and_ignores_tool_items() {
        let raw = json!({
            "session_id": "sess_live_1",
            "status": "active",
            "dial_status": "answered",
            "duration_seconds": 18.5,
            "items": [
                {
                    "type": "message",
                    "role": "user",
                    "content": "Pacific Roasters Coffee, how can I help?",
                    "created_at": "2026-12-04T09:00:01Z"
                },
                {
                    "type": "tool_call",
                    "call_id": "tc_1",
                    "tool_name": "consult_personal_brain",
                    "input": "{\"question\":\"Thursday or Friday?\"}"
                },
                {
                    "type": "message",
                    "role": "assistant",
                    "content": "Friday at 11 AM works great for four guests.",
                    "started_at": "2026-12-04T09:00:05Z",
                    "ended_at": "2026-12-04T09:00:08Z"
                }
            ],
            "analysis": { "summary": "Booked Friday 11 AM tasting." }
        });

        let parsed = parse_fish_session_detail("fallback", &raw);
        assert_eq!(parsed.session_id, "sess_live_1");
        assert_eq!(parsed.status, "active");
        assert_eq!(parsed.dial_status.as_deref(), Some("answered"));
        assert_eq!(parsed.duration_ms, Some(18_500));
        assert_eq!(
            parsed.summary.as_deref(),
            Some("Booked Friday 11 AM tasting.")
        );
        assert_eq!(parsed.transcript.len(), 2);
        assert_eq!(parsed.transcript[0].role, "user");
        assert!(parsed.transcript[0].started_at.is_some());
        assert_eq!(parsed.transcript[1].role, "assistant");
        assert!(parsed.transcript[1].ended_at.is_some());
    }
}

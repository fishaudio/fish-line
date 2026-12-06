use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DeploymentMode {
    SelfHost,
    Cloud,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AuthMode {
    LocalToken,
    SaasAuth,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Capabilities {
    pub deployment_mode: DeploymentMode,
    pub auth_mode: AuthMode,
    pub has_onboarding_number: bool,
    pub onboarding_dial_in_e164: Option<String>,
    pub billing_enabled: bool,
    pub supported_languages: Vec<Language>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Language {
    #[default]
    En,
    Es,
}

impl Language {
    pub fn as_str(&self) -> &'static str {
        match self {
            Language::En => "en",
            Language::Es => "es",
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum VoiceMode {
    #[default]
    Default,
    Clone,
    Assistant,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Live3Situation {
    P2,
    AIR,
    DT,
}

impl Live3Situation {
    pub fn as_str(&self) -> &'static str {
        match self {
            Live3Situation::P2 => "P2",
            Live3Situation::AIR => "AIR",
            Live3Situation::DT => "DT",
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OnboardingStatus {
    #[default]
    Pending,
    InProgress,
    Completed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OnboardingMode {
    AiCallsUser,
    UserCallsAi,
    WebDialIn,
    Manual,
}

impl OnboardingMode {
    pub fn as_str(&self) -> &'static str {
        match self {
            OnboardingMode::AiCallsUser => "ai_calls_user",
            OnboardingMode::UserCallsAi => "user_calls_ai",
            OnboardingMode::WebDialIn => "web_dial_in",
            OnboardingMode::Manual => "manual",
        }
    }

    pub fn from_db(s: &str) -> Self {
        match s {
            "ai_calls_user" => OnboardingMode::AiCallsUser,
            "user_calls_ai" => OnboardingMode::UserCallsAi,
            "web_dial_in" => OnboardingMode::WebDialIn,
            _ => OnboardingMode::Manual,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum VoiceCloneStatus {
    #[default]
    None,
    Pending,
    Ready,
    Failed,
}

impl VoiceCloneStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            VoiceCloneStatus::None => "none",
            VoiceCloneStatus::Pending => "pending",
            VoiceCloneStatus::Ready => "ready",
            VoiceCloneStatus::Failed => "failed",
        }
    }

    pub fn from_db(s: &str) -> Self {
        match s {
            "pending" => VoiceCloneStatus::Pending,
            "ready" => VoiceCloneStatus::Ready,
            "failed" => VoiceCloneStatus::Failed,
            _ => VoiceCloneStatus::None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UserSummary {
    pub id: String,
    pub email: String,
    pub display_name: Option<String>,
    pub personal_phone_e164: Option<String>,
    pub default_voice_id: Option<String>,
    pub voice_clone_enabled: bool,
    pub onboarding_status: OnboardingStatus,
    pub created_at: DateTime<Utc>,
}

/// Phase 1 structured caller profile (no freeform memory yet).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct UserProfile {
    #[serde(default)]
    pub full_name: Option<String>,
    #[serde(default)]
    pub preferred_name: Option<String>,
    #[serde(default)]
    pub dob: Option<String>,
    #[serde(default)]
    pub ssn_last4: Option<String>,
    #[serde(default)]
    pub address: Option<String>,
    #[serde(default)]
    pub city: Option<String>,
    #[serde(default)]
    pub state: Option<String>,
    #[serde(default)]
    pub zip_code: Option<String>,
    #[serde(default)]
    pub email: Option<String>,
    #[serde(default)]
    pub callback_phone: Option<String>,
    #[serde(default)]
    pub preferred_language: Language,
    #[serde(default = "default_true")]
    pub use_cloned_voice_by_default: bool,
    #[serde(default)]
    pub accounts: BTreeMap<String, String>,
}

impl Default for UserProfile {
    fn default() -> Self {
        Self {
            full_name: None,
            preferred_name: None,
            dob: None,
            ssn_last4: None,
            address: None,
            city: None,
            state: None,
            zip_code: None,
            email: None,
            callback_phone: None,
            preferred_language: Language::En,
            use_cloned_voice_by_default: true,
            accounts: BTreeMap::new(),
        }
    }
}

/// Strict E.164 check: `+` followed by 7..=15 ASCII digits starting with 1..=9.
pub fn is_valid_e164(phone: &str) -> bool {
    let Some(rest) = phone.strip_prefix('+') else {
        return false;
    };
    let bytes = rest.as_bytes();
    (7..=15).contains(&bytes.len())
        && matches!(bytes[0], b'1'..=b'9')
        && bytes.iter().all(u8::is_ascii_digit)
}

fn default_true() -> bool {
    true
}

fn deserialize_double_option<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: serde::Deserializer<'de>,
{
    Deserialize::deserialize(deserializer).map(Some)
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct UserProfilePatch {
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub full_name: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub preferred_name: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub dob: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub ssn_last4: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub address: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub city: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub state: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub zip_code: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub email: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub callback_phone: Option<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preferred_language: Option<Language>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub use_cloned_voice_by_default: Option<bool>,
    /// Keys set to `Some(v)` upsert; keys set to `None` remove the account entry.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub accounts: Option<BTreeMap<String, Option<String>>>,
}

impl UserProfile {
    pub fn apply_patch(&mut self, patch: UserProfilePatch) {
        if let Some(v) = patch.full_name {
            self.full_name = v;
        }
        if let Some(v) = patch.preferred_name {
            self.preferred_name = v;
        }
        if let Some(v) = patch.dob {
            self.dob = v;
        }
        if let Some(v) = patch.ssn_last4 {
            self.ssn_last4 = v;
        }
        if let Some(v) = patch.address {
            self.address = v;
        }
        if let Some(v) = patch.city {
            self.city = v;
        }
        if let Some(v) = patch.state {
            self.state = v;
        }
        if let Some(v) = patch.zip_code {
            self.zip_code = v;
        }
        if let Some(v) = patch.email {
            self.email = v;
        }
        if let Some(v) = patch.callback_phone {
            self.callback_phone = v;
        }
        if let Some(v) = patch.preferred_language {
            self.preferred_language = v;
        }
        if let Some(v) = patch.use_cloned_voice_by_default {
            self.use_cloned_voice_by_default = v;
        }
        if let Some(accounts) = patch.accounts {
            for (k, v) in accounts {
                match v {
                    Some(val) => {
                        self.accounts.insert(k, val);
                    }
                    None => {
                        self.accounts.remove(&k);
                    }
                }
            }
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PhoneNumber {
    pub id: String,
    pub fish_phone_number_id: String,
    pub e164: String,
    pub country_code: String,
    pub area_code: Option<String>,
    pub label: Option<String>,
    pub status: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AvailablePhoneNumber {
    pub e164: String,
    pub region: Option<String>,
    pub locality: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PurchaseNumberRequest {
    pub phone_number: String,
    pub label: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CallDirection {
    Inbound,
    Outbound,
    WebDialIn,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CallPurpose {
    Mission,
    Reception,
    Onboarding,
    SelfTest,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CallStatus {
    Queued,
    Active,
    Completed,
    Failed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TranscriptTurn {
    pub role: String,
    pub text: String,
    #[serde(default)]
    pub started_at: Option<DateTime<Utc>>,
    #[serde(default)]
    pub ended_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CreateCallRequest {
    pub to_e164: String,
    #[serde(default)]
    pub from_number_id: Option<String>,
    pub brief_markdown: String,
    #[serde(default)]
    pub first_message: Option<String>,
    #[serde(default)]
    pub language: Language,
    #[serde(default)]
    pub voice_mode: VoiceMode,
    #[serde(default = "default_true")]
    pub include_profile: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CreateCallResponse {
    pub call_id: String,
    pub fish_session_id: String,
    pub status: CallStatus,
    pub used_cloned_voice: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CallSummary {
    pub id: String,
    pub phone_number_id: Option<String>,
    pub fish_session_id: Option<String>,
    pub direction: CallDirection,
    pub purpose: CallPurpose,
    pub counterparty_e164: Option<String>,
    pub language: Language,
    pub used_cloned_voice: bool,
    pub status: CallStatus,
    pub summary: Option<String>,
    pub duration_ms: Option<i64>,
    pub created_at: DateTime<Utc>,
    pub ended_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CallDetail {
    #[serde(flatten)]
    pub summary: CallSummary,
    pub brief_markdown: Option<String>,
    pub transcript: Vec<TranscriptTurn>,
    pub analysis: Option<serde_json::Value>,
    pub consults: Vec<ConsultRequestRecord>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CallListenResponse {
    pub call_id: String,
    pub session_id: String,
    pub transport: String,
    pub livekit_url: String,
    pub token: String,
    pub expires_at: String,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ConsultAction {
    #[default]
    Reply,
    TransferToOwner,
    Hangup,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ConsultRequestRecord {
    pub id: String,
    pub call_id: String,
    pub question: String,
    pub routed_to: Option<String>,
    pub reply_action: Option<ConsultAction>,
    pub reply_text: Option<String>,
    pub status: String,
    pub created_at: DateTime<Utc>,
    pub answered_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ConsultReplyRequest {
    #[serde(default)]
    pub action: ConsultAction,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VipContact {
    pub phone_e164: String,
    pub name: String,
    #[serde(default)]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct InboundContext {
    #[serde(default)]
    pub dnd_enabled: bool,
    #[serde(default)]
    pub vip_contacts: Vec<VipContact>,
    #[serde(default)]
    pub custom_greeting_note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OnboardingStartRequest {
    pub mode: OnboardingMode,
    #[serde(default)]
    pub phone_e164: Option<String>,
    #[serde(default)]
    pub language: Language,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OnboardingStartResponse {
    pub onboarding_id: String,
    pub mode: OnboardingMode,
    pub fish_session_id: Option<String>,
    pub livekit_url: Option<String>,
    pub livekit_token: Option<String>,
    pub dial_in_number: Option<String>,
    pub pairing_code: Option<String>,
    /// Populated when starting onboarding automatically provisioned a US phone number for the user.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provisioned_number_e164: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OnboardingSamplesResponse {
    pub onboarding_id: String,
    pub voice_clone_status: VoiceCloneStatus,
    pub voice_id: Option<String>,
    pub en_url: Option<String>,
    pub es_url: Option<String>,
    pub scenario: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OnboardingSessionStatus {
    pub onboarding_id: String,
    pub mode: OnboardingMode,
    pub language: Language,
    pub fish_session_id: Option<String>,
    pub dial_in_number: Option<String>,
    pub pairing_code: Option<String>,
    pub voice_clone_consent: bool,
    pub voice_clone_status: VoiceCloneStatus,
    pub voice_id: Option<String>,
    pub sample_en_url: Option<String>,
    pub sample_es_url: Option<String>,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum OnboardingSseEvent {
    Snapshot(OnboardingSessionStatus),
    ProfileUpdated {
        onboarding_id: String,
        fields: Vec<String>,
        voice_clone_consent: bool,
    },
    VoiceClonePending {
        onboarding_id: String,
    },
    VoiceCloneReady {
        onboarding_id: String,
        voice_id: String,
    },
    SamplesReady {
        onboarding_id: String,
        en_url: String,
        es_url: String,
    },
    Failed {
        onboarding_id: String,
        message: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VoiceUploadResponse {
    pub onboarding_id: String,
    pub voice_id: String,
    pub voice_clone_status: VoiceCloneStatus,
    pub en_url: Option<String>,
    pub es_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TestCallRequest {
    #[serde(default)]
    pub phone_e164: Option<String>,
    #[serde(default)]
    pub language: Language,
    #[serde(default)]
    pub voice_mode: VoiceMode,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TestCallPhoneResponse {
    pub call_id: String,
    pub fish_session_id: String,
    pub to_e164: String,
    pub used_cloned_voice: bool,
    /// Populated when starting the phone test automatically provisioned a US phone number for the user.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provisioned_number_e164: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TestCallWebResponse {
    pub call_id: String,
    pub fish_session_id: String,
    pub livekit_url: String,
    pub livekit_token: String,
    pub used_cloned_voice: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RecordingTrack {
    pub role: String,
    pub status: String,
    /// Original signed storage URL (for direct CLI download).
    pub url: Option<String>,
    /// Authenticated, CORS- and Range-enabled Fish Line proxy URL for browser playback and waveforms.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub proxy_url: Option<String>,
    pub duration_ms: Option<i64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CallRecordingResponse {
    pub call_id: String,
    pub status: String,
    pub tracks: Vec<RecordingTrack>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DeviceStartResponse {
    pub device_code: String,
    pub user_code: String,
    pub verification_url: String,
    pub expires_in_seconds: u64,
    pub interval_seconds: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DevicePollRequest {
    pub device_code: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum DevicePollResponse {
    Pending,
    Expired,
    Approved { token: String, user: UserSummary },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DeviceApproveRequest {
    pub user_code: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LocalLoginRequest {
    pub token: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MeResponse {
    pub user: UserSummary,
    pub numbers: Vec<PhoneNumber>,
    pub has_profile: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct UpdateMeRequest {
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub display_name: Option<Option<String>>,
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        deserialize_with = "deserialize_double_option"
    )]
    pub personal_phone_e164: Option<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub voice_clone_enabled: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ApiErrorBody {
    pub code: String,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HealthResponse {
    pub status: String,
    pub version: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn profile_patch_merges_and_removes_accounts() {
        let mut p = UserProfile {
            full_name: Some("Alex".into()),
            accounts: BTreeMap::from([
                ("delta".into(), "111".into()),
                ("old".into(), "999".into()),
            ]),
            ..Default::default()
        };

        p.apply_patch(UserProfilePatch {
            dob: Some(Some("1994-05-12".into())),
            ssn_last4: Some(Some("4829".into())),
            accounts: Some(BTreeMap::from([
                ("delta".into(), Some("222".into())),
                ("old".into(), None),
                ("xfinity".into(), Some("4421".into())),
            ])),
            ..Default::default()
        });

        assert_eq!(p.full_name.as_deref(), Some("Alex"));
        assert_eq!(p.dob.as_deref(), Some("1994-05-12"));
        assert_eq!(p.ssn_last4.as_deref(), Some("4829"));
        assert_eq!(p.accounts.get("delta").map(String::as_str), Some("222"));
        assert!(!p.accounts.contains_key("old"));
        assert_eq!(p.accounts.get("xfinity").map(String::as_str), Some("4421"));
    }

    #[test]
    fn profile_patch_json_clears_explicit_null_and_omits_unset_fields() {
        let mut p = UserProfile {
            full_name: Some("Alex Chen".into()),
            dob: Some("1994-05-12".into()),
            ssn_last4: Some("4829".into()),
            ..Default::default()
        };

        // Explicit JSON null must clear `dob` while absent fields stay untouched.
        let patch: UserProfilePatch = serde_json::from_str(r#"{"dob":null}"#).unwrap();
        assert_eq!(patch.dob, Some(None));
        assert_eq!(patch.full_name, None);

        p.apply_patch(patch);
        assert_eq!(p.full_name.as_deref(), Some("Alex Chen"));
        assert_eq!(p.dob, None);
        assert_eq!(p.ssn_last4.as_deref(), Some("4829"));

        // Serializing a 1-field patch must only emit that field (never nulls for absent fields).
        let one_field = UserProfilePatch {
            dob: Some(Some("1995-01-02".into())),
            ..Default::default()
        };
        assert_eq!(
            serde_json::to_string(&one_field).unwrap(),
            r#"{"dob":"1995-01-02"}"#
        );

        let clear_field = UserProfilePatch {
            dob: Some(None),
            ..Default::default()
        };
        assert_eq!(
            serde_json::to_string(&clear_field).unwrap(),
            r#"{"dob":null}"#
        );
    }

    #[test]
    fn capabilities_roundtrip() {
        let cap = Capabilities {
            deployment_mode: DeploymentMode::SelfHost,
            auth_mode: AuthMode::LocalToken,
            has_onboarding_number: false,
            onboarding_dial_in_e164: None,
            billing_enabled: false,
            supported_languages: vec![Language::En, Language::Es],
        };
        let json = serde_json::to_string(&cap).unwrap();
        let parsed: Capabilities = serde_json::from_str(&json).unwrap();
        assert_eq!(cap, parsed);
    }

    #[test]
    fn e164_validation_and_profile_default_true() {
        assert!(UserProfile::default().use_cloned_voice_by_default);
        assert!(is_valid_e164("+14155550199"));
        assert!(is_valid_e164("+525512345678"));
        assert!(!is_valid_e164("+not-a-number"));
        assert!(!is_valid_e164("4155550199"));
        assert!(!is_valid_e164("+012345678"));
        assert!(!is_valid_e164("+12345"));
    }
}

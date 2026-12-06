use fish_line_protocol::DeploymentMode;

#[derive(Debug, Clone)]
pub struct CoreConfig {
    pub deployment_mode: DeploymentMode,
    pub public_base_url: String,
    pub web_base_url: String,
    pub allowed_origins: Vec<String>,
    pub fish_api_base_url: String,
    pub fish_webhook_secret: String,
    pub onboarding_from_number_id: Option<String>,
    pub onboarding_dial_in_e164: Option<String>,
    pub billing_enabled: bool,
    pub recording_poll_interval_ms: u64,
}

impl CoreConfig {
    pub fn self_host_default() -> Self {
        Self {
            deployment_mode: DeploymentMode::SelfHost,
            public_base_url: "http://localhost:8787".into(),
            web_base_url: "http://localhost:8787".into(),
            allowed_origins: vec![
                "http://localhost:8787".into(),
                "http://127.0.0.1:8787".into(),
                "http://localhost:5173".into(),
                "http://127.0.0.1:5173".into(),
                "https://line.fish.audio".into(),
            ],
            fish_api_base_url: "https://api.fish.audio".into(),
            fish_webhook_secret: String::new(),
            onboarding_from_number_id: None,
            onboarding_dial_in_e164: None,
            billing_enabled: false,
            recording_poll_interval_ms: 2_000,
        }
    }
}

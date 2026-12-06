use anyhow::{Context, bail};
use url::Url;

/// Normalizes a Fish Line endpoint URL (`FISH_LINE_ENDPOINT_URL`), supporting both
/// root origins (`https://api.line.fish.audio`) and `/api`-mounted subpaths
/// (`https://example.com/api`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EndpointUrl {
    raw: String,
    api_prefix: String,
    has_api_suffix: bool,
}

impl EndpointUrl {
    pub fn new(raw: &str) -> Self {
        let trimmed = raw.trim().trim_end_matches('/').to_string();
        let has_api_suffix = Url::parse(&trimmed)
            .ok()
            .is_some_and(|u| u.path().trim_end_matches('/').ends_with("/api"));
        let api_prefix = if has_api_suffix {
            trimmed.clone()
        } else {
            format!("{trimmed}/api")
        };
        Self {
            raw: trimmed,
            api_prefix,
            has_api_suffix,
        }
    }

    #[cfg(test)]
    pub fn canonical_key(&self) -> &str {
        &self.raw
    }

    /// Builds a versioned API URL. `path` should start with `/v1/...`.
    pub fn api_url(&self, path: &str) -> String {
        let clean = path.trim_start_matches('/');
        format!("{}/{clean}", self.api_prefix)
    }

    /// Health check URL compatible with both Cloud Run (`/health`) and `/api`-mounted proxies (`/api/health`).
    pub fn health_url(&self) -> String {
        if self.has_api_suffix {
            format!("{}/health", self.api_prefix)
        } else {
            format!("{}/health", self.raw)
        }
    }

    /// Legacy `/healthz` fallback URL for servers built before `/health` was added.
    pub fn legacy_healthz_url(&self) -> String {
        format!("{}/healthz", self.raw)
    }

    /// WebSocket URL for the bidirectional CLI consult/event stream.
    pub fn ws_url(&self) -> anyhow::Result<String> {
        let mut parsed = Url::parse(&self.raw).context("invalid endpoint URL")?;
        let ws_scheme = match parsed.scheme() {
            "https" | "wss" => "wss",
            "http" | "ws" => "ws",
            other => bail!("unsupported endpoint scheme: {other}"),
        };
        parsed
            .set_scheme(ws_scheme)
            .map_err(|_| anyhow::anyhow!("failed to switch scheme to {ws_scheme}"))?;
        let base_path = parsed.path().trim_end_matches('/');
        let ws_path = if base_path.is_empty() {
            "/ws/cli".to_string()
        } else {
            format!("{base_path}/ws/cli")
        };
        parsed.set_path(&ws_path);
        Ok(parsed.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn root_origin_builds_standard_urls() {
        let ep = EndpointUrl::new("https://api.line.fish.audio/");
        assert_eq!(ep.canonical_key(), "https://api.line.fish.audio");
        assert_eq!(
            ep.api_url("/v1/capabilities"),
            "https://api.line.fish.audio/api/v1/capabilities"
        );
        assert_eq!(ep.health_url(), "https://api.line.fish.audio/health");
        assert_eq!(ep.ws_url().unwrap(), "wss://api.line.fish.audio/ws/cli");
    }

    #[test]
    fn api_subpath_avoids_double_api_prefix() {
        let ep = EndpointUrl::new("https://example.com/api/");
        assert_eq!(ep.canonical_key(), "https://example.com/api");
        assert_eq!(ep.api_url("/v1/calls"), "https://example.com/api/v1/calls");
        assert_eq!(ep.health_url(), "https://example.com/api/health");
        assert_eq!(ep.ws_url().unwrap(), "wss://example.com/api/ws/cli");
    }

    #[test]
    fn nested_subpath_and_local_http_work() {
        let nested = EndpointUrl::new("https://example.com/fish/api");
        assert_eq!(
            nested.api_url("/v1/me"),
            "https://example.com/fish/api/v1/me"
        );
        assert_eq!(
            nested.ws_url().unwrap(),
            "wss://example.com/fish/api/ws/cli"
        );

        let local = EndpointUrl::new("http://127.0.0.1:8787");
        assert_eq!(local.health_url(), "http://127.0.0.1:8787/health");
        assert_eq!(local.ws_url().unwrap(), "ws://127.0.0.1:8787/ws/cli");

        // Host named "api" must not be misread as an "/api" path prefix.
        let host_api = EndpointUrl::new("http://api");
        assert_eq!(host_api.api_url("/v1/me"), "http://api/api/v1/me");
        assert_eq!(host_api.health_url(), "http://api/health");
        assert_eq!(host_api.ws_url().unwrap(), "ws://api/ws/cli");
    }
}

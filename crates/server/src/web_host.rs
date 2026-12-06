use axum::{
    Json, Router,
    body::Body,
    extract::{
        FromRequestParts, Request, State,
        ws::{Message as AxumWsMsg, WebSocket, WebSocketUpgrade},
    },
    http::{HeaderMap, HeaderName, HeaderValue, StatusCode, Uri, header},
    response::{IntoResponse, Response},
};
use futures_util::{SinkExt, StreamExt};
use serde_json::json;
use std::{
    path::{Path, PathBuf},
    sync::Arc,
};
use tokio_tungstenite::tungstenite::{self, Message as TungMsg};
use tower::ServiceExt;
use tower_http::services::{ServeDir, ServeFile};
use url::Url;

#[derive(Debug, Clone)]
pub enum WebHostMode {
    DevProxy(Url),
    StaticDir(PathBuf),
    ApiOnly,
}

impl WebHostMode {
    pub fn from_env() -> anyhow::Result<Self> {
        if let Ok(raw) = std::env::var("WEB_DEV_PROXY_URL")
            && !raw.trim().is_empty()
        {
            let parsed = Url::parse(raw.trim())
                .map_err(|e| anyhow::anyhow!("invalid WEB_DEV_PROXY_URL `{raw}`: {e}"))?;
            return Ok(Self::DevProxy(parsed));
        }

        if let Ok(raw) = std::env::var("WEB_DIST_DIR")
            && !raw.trim().is_empty()
        {
            let path = PathBuf::from(raw.trim());
            if path.join("index.html").is_file() {
                return Ok(Self::StaticDir(path));
            }
            tracing::warn!(
                ?path,
                "WEB_DIST_DIR does not contain index.html; running API-only"
            );
            return Ok(Self::ApiOnly);
        }

        for candidate in ["./web", "./apps/web/dist"] {
            let path = PathBuf::from(candidate);
            if path.join("index.html").is_file() {
                return Ok(Self::StaticDir(path));
            }
        }

        Ok(Self::ApiOnly)
    }
}

/// Derives `(public_base_url, web_base_url)` from a single `FISH_LINE_ENDPOINT_URL`.
/// Example: `https://example.com/api` -> `("https://example.com/api", "https://example.com")`.
pub fn derive_endpoint_bases(endpoint_url: &str) -> (String, String) {
    let trimmed = endpoint_url.trim().trim_end_matches('/');
    let web_base = if let Ok(mut parsed) = Url::parse(trimmed) {
        let new_path = parsed
            .path()
            .trim_end_matches('/')
            .strip_suffix("/api")
            .map(|p| {
                if p.is_empty() {
                    "/".to_string()
                } else {
                    p.to_string()
                }
            });
        if let Some(path) = new_path {
            parsed.set_path(&path);
            parsed.as_str().trim_end_matches('/').to_string()
        } else {
            trimmed.to_string()
        }
    } else {
        trimmed.to_string()
    };
    (trimmed.to_string(), web_base)
}

fn is_reserved_api_path(path: &str) -> bool {
    path == "/api"
        || path.starts_with("/api/")
        || path == "/ws"
        || path.starts_with("/ws/")
        || path == "/webhooks"
        || path.starts_with("/webhooks/")
}

fn is_static_asset_path(path: &str) -> bool {
    path == "/assets" || path.starts_with("/assets/")
}

fn api_not_found() -> Response {
    (
        StatusCode::NOT_FOUND,
        Json(json!({ "error": "not_found", "message": "endpoint not found" })),
    )
        .into_response()
}

pub fn attach_web_host(router: Router, mode: WebHostMode) -> Router {
    match mode {
        WebHostMode::StaticDir(dir) => {
            tracing::info!(?dir, "serving compiled Web UI from static directory");
            let state = Arc::new(StaticHostState::new(dir));
            let web_router = Router::new()
                .fallback(serve_static_fallback)
                .with_state(state);
            router.merge(web_router)
        }
        WebHostMode::DevProxy(upstream) => {
            tracing::info!(%upstream, "proxying non-API Web UI requests to Vite dev server");
            let state = Arc::new(DevProxyState {
                upstream,
                http: reqwest::Client::builder()
                    .redirect(reqwest::redirect::Policy::none())
                    .build()
                    .expect("dev proxy http client"),
            });
            let web_router = Router::new().fallback(proxy_dev_fallback).with_state(state);
            router.merge(web_router)
        }
        WebHostMode::ApiOnly => {
            tracing::info!(
                "no WEB_DIST_DIR or WEB_DEV_PROXY_URL configured; running API-only launcher"
            );
            router
        }
    }
}

struct StaticHostState {
    serve_spa: ServeDir<ServeFile>,
    serve_assets: ServeDir,
}

impl StaticHostState {
    fn new(dir: PathBuf) -> Self {
        let index = dir.join("index.html");
        let serve_assets = ServeDir::new(&dir);
        let serve_spa = ServeDir::new(&dir).fallback(ServeFile::new(index));
        Self {
            serve_spa,
            serve_assets,
        }
    }
}

async fn serve_static_fallback(
    State(state): State<Arc<StaticHostState>>,
    req: Request,
) -> Response {
    let path = req.uri().path();
    if is_reserved_api_path(path) {
        return api_not_found();
    }
    if is_static_asset_path(path) {
        return match state.serve_assets.clone().oneshot(req).await {
            Ok(res) => res.into_response(),
            Err(err) => {
                tracing::error!(?err, "static asset service error");
                StatusCode::INTERNAL_SERVER_ERROR.into_response()
            }
        };
    }

    match state.serve_spa.clone().oneshot(req).await {
        Ok(res) => {
            let mut resp = res.into_response();
            let is_html = resp
                .headers()
                .get(header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .is_some_and(|ct| ct.starts_with("text/html"));
            if is_html {
                resp.headers_mut()
                    .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
            }
            resp
        }
        Err(err) => {
            tracing::error!(?err, "static file service error");
            StatusCode::INTERNAL_SERVER_ERROR.into_response()
        }
    }
}

struct DevProxyState {
    upstream: Url,
    http: reqwest::Client,
}

async fn proxy_dev_fallback(State(state): State<Arc<DevProxyState>>, req: Request) -> Response {
    if is_reserved_api_path(req.uri().path()) {
        return api_not_found();
    }

    let is_ws = req
        .headers()
        .get(header::UPGRADE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.eq_ignore_ascii_case("websocket"));

    if is_ws {
        let (mut parts, body) = req.into_parts();
        if let Ok(ws_upgrade) = WebSocketUpgrade::from_request_parts(&mut parts, &()).await {
            let uri = parts.uri.clone();
            let protocols: Vec<String> = parts
                .headers
                .get_all(header::SEC_WEBSOCKET_PROTOCOL)
                .iter()
                .filter_map(|v| v.to_str().ok())
                .flat_map(|s| s.split(',').map(str::trim).filter(|p| !p.is_empty()))
                .map(String::from)
                .collect();
            let ws_upgrade = if !protocols.is_empty() {
                ws_upgrade.protocols(protocols.clone())
            } else {
                ws_upgrade
            };
            let upstream = state.upstream.clone();
            return ws_upgrade
                .on_upgrade(move |socket| proxy_websocket(socket, upstream, uri, protocols))
                .into_response();
        }
        return proxy_http_request(&state, Request::from_parts(parts, body)).await;
    }

    proxy_http_request(&state, req).await
}

fn build_upstream_http_url(upstream: &Url, uri: &Uri) -> anyhow::Result<Url> {
    let mut target = upstream.clone();
    target.set_path(uri.path());
    target.set_query(uri.query());
    Ok(target)
}

fn build_upstream_ws_url(upstream: &Url, uri: &Uri) -> anyhow::Result<Url> {
    let mut target = build_upstream_http_url(upstream, uri)?;
    let scheme = match target.scheme() {
        "https" | "wss" => "wss",
        _ => "ws",
    };
    target
        .set_scheme(scheme)
        .map_err(|_| anyhow::anyhow!("failed to set ws scheme"))?;
    Ok(target)
}

fn is_hop_by_hop(name: &HeaderName) -> bool {
    matches!(
        name.as_str(),
        "connection"
            | "keep-alive"
            | "proxy-authenticate"
            | "proxy-authorization"
            | "te"
            | "trailers"
            | "transfer-encoding"
            | "upgrade"
            | "host"
    )
}

async fn proxy_http_request(state: &DevProxyState, req: Request) -> Response {
    let Ok(target_url) = build_upstream_http_url(&state.upstream, req.uri()) else {
        return (StatusCode::BAD_GATEWAY, "invalid dev proxy upstream URL").into_response();
    };

    let method = req.method().clone();
    let headers = req.headers().clone();
    let body_bytes = match axum::body::to_bytes(req.into_body(), 32 * 1024 * 1024).await {
        Ok(b) => b,
        Err(e) => {
            return (
                StatusCode::BAD_REQUEST,
                format!("failed to read request body: {e}"),
            )
                .into_response();
        }
    };

    let mut out_req = state.http.request(method, target_url);
    for (k, v) in &headers {
        if !is_hop_by_hop(k) {
            out_req = out_req.header(k, v);
        }
    }
    if !body_bytes.is_empty() {
        out_req = out_req.body(body_bytes);
    }

    let upstream_res = match out_req.send().await {
        Ok(r) => r,
        Err(e) => {
            tracing::warn!(%e, upstream = %state.upstream, "dev proxy upstream unreachable");
            return (
                StatusCode::BAD_GATEWAY,
                format!(
                    "Web dev server unreachable at {} (start Vite or build WEB_DIST_DIR): {e}",
                    state.upstream
                ),
            )
                .into_response();
        }
    };

    let status = upstream_res.status();
    let mut res_headers = HeaderMap::new();
    for (k, v) in upstream_res.headers() {
        if !is_hop_by_hop(k) {
            res_headers.append(k.clone(), v.clone());
        }
    }
    let bytes = match upstream_res.bytes().await {
        Ok(b) => b,
        Err(e) => {
            return (
                StatusCode::BAD_GATEWAY,
                format!("failed reading upstream dev response: {e}"),
            )
                .into_response();
        }
    };

    let mut response = Response::builder()
        .status(status)
        .body(Body::from(bytes))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
    *response.headers_mut() = res_headers;
    response
}

async fn proxy_websocket(client_ws: WebSocket, upstream: Url, uri: Uri, protocols: Vec<String>) {
    let Ok(ws_url) = build_upstream_ws_url(&upstream, &uri) else {
        return;
    };
    let host = match ws_url.port() {
        Some(p) => format!("{}:{p}", ws_url.host_str().unwrap_or("localhost")),
        None => ws_url.host_str().unwrap_or("localhost").to_string(),
    };
    let mut req_builder = tungstenite::http::Request::builder()
        .uri(ws_url.as_str())
        .header(header::HOST, host)
        .header(header::CONNECTION, "Upgrade")
        .header(header::UPGRADE, "websocket")
        .header("sec-websocket-version", "13")
        .header(
            "sec-websocket-key",
            tungstenite::handshake::client::generate_key(),
        );
    if !protocols.is_empty()
        && let Ok(val) = HeaderValue::from_str(&protocols.join(", "))
    {
        req_builder = req_builder.header(header::SEC_WEBSOCKET_PROTOCOL, val);
    }
    let Ok(req) = req_builder.body(()) else {
        return;
    };

    let Ok((upstream_ws, _)) = tokio_tungstenite::connect_async(req).await else {
        return;
    };

    let (mut client_tx, mut client_rx) = client_ws.split();
    let (mut up_tx, mut up_rx) = upstream_ws.split();

    let c_to_u = async {
        while let Some(Ok(msg)) = client_rx.next().await {
            let mapped = match msg {
                AxumWsMsg::Text(t) => TungMsg::Text(t.to_string().into()),
                AxumWsMsg::Binary(b) => TungMsg::Binary(b),
                AxumWsMsg::Ping(p) => TungMsg::Ping(p),
                AxumWsMsg::Pong(p) => TungMsg::Pong(p),
                AxumWsMsg::Close(_) => {
                    let _ = up_tx.send(TungMsg::Close(None)).await;
                    break;
                }
            };
            if up_tx.send(mapped).await.is_err() {
                break;
            }
        }
    };

    let u_to_c = async {
        while let Some(Ok(msg)) = up_rx.next().await {
            let mapped = match msg {
                TungMsg::Text(t) => AxumWsMsg::Text(t.to_string().into()),
                TungMsg::Binary(b) => AxumWsMsg::Binary(b),
                TungMsg::Ping(p) => AxumWsMsg::Ping(p),
                TungMsg::Pong(p) => AxumWsMsg::Pong(p),
                TungMsg::Close(_) => {
                    let _ = client_tx.send(AxumWsMsg::Close(None)).await;
                    break;
                }
                TungMsg::Frame(_) => continue,
            };
            if client_tx.send(mapped).await.is_err() {
                break;
            }
        }
    };

    tokio::select! {
        _ = c_to_u => {},
        _ = u_to_c => {},
    }
}

#[allow(dead_code)]
pub fn has_static_index(dir: &Path) -> bool {
    dir.join("index.html").is_file()
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::routing::get;

    #[test]
    fn derive_endpoint_bases_handles_root_and_api_subpath() {
        assert_eq!(
            derive_endpoint_bases("https://example.com/api/"),
            (
                "https://example.com/api".to_string(),
                "https://example.com".to_string()
            )
        );
        assert_eq!(
            derive_endpoint_bases("https://line.example.com/"),
            (
                "https://line.example.com".to_string(),
                "https://line.example.com".to_string()
            )
        );
        // Host named "api" must not be treated as a subpath suffix.
        assert_eq!(
            derive_endpoint_bases("http://api"),
            ("http://api".to_string(), "http://api".to_string())
        );
    }

    #[tokio::test]
    async fn static_host_serves_spa_and_protects_api_404s() {
        let dir = std::env::temp_dir().join(format!("fl-static-test-{}", uuid::Uuid::now_v7()));
        std::fs::create_dir_all(dir.join("assets")).unwrap();
        std::fs::write(
            dir.join("index.html"),
            "<!doctype html><div id='root'></div>",
        )
        .unwrap();
        std::fs::write(dir.join("assets/app.js"), "console.log('ok');").unwrap();

        let base = Router::new().route("/health", get(|| async { "ok" }));
        let app = attach_web_host(base, WebHostMode::StaticDir(dir.clone()));

        // Root and SPA deep link both return index.html with Cache-Control: no-cache
        for path in ["/", "/app/calls", "/device"] {
            let res = app
                .clone()
                .oneshot(Request::builder().uri(path).body(Body::empty()).unwrap())
                .await
                .unwrap();
            assert_eq!(res.status(), StatusCode::OK, "path={path}");
            assert_eq!(
                res.headers()
                    .get(header::CACHE_CONTROL)
                    .and_then(|v| v.to_str().ok()),
                Some("no-cache"),
                "path={path} should set Cache-Control: no-cache"
            );
            let body = axum::body::to_bytes(res.into_body(), 4096).await.unwrap();
            assert!(String::from_utf8_lossy(&body).contains("id='root'"));
        }

        // Static asset served directly
        let asset = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/assets/app.js")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(asset.status(), StatusCode::OK);
        let js = axum::body::to_bytes(asset.into_body(), 4096).await.unwrap();
        assert_eq!(js.as_ref(), b"console.log('ok');");

        // Missing hashed asset returns real 404, NOT index.html
        let asset_miss = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/assets/missing-chunk.js")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(asset_miss.status(), StatusCode::NOT_FOUND);

        // Unmatched /api/* returns JSON 404, NOT index.html
        let api_miss = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/does-not-exist")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(api_miss.status(), StatusCode::NOT_FOUND);
        let body = axum::body::to_bytes(api_miss.into_body(), 4096)
            .await
            .unwrap();
        assert!(String::from_utf8_lossy(&body).contains("not_found"));

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn dev_proxy_forwards_non_api_and_keeps_api_local() {
        let mock_vite = Router::new().route(
            "/app/calls",
            get(|uri: Uri| async move { format!("vite:{}", uri) }),
        );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let handle = tokio::spawn(async move {
            let _ = axum::serve(listener, mock_vite).await;
        });

        let base = Router::new().route("/api/health", get(|| async { "rust-api" }));
        let app = attach_web_host(
            base,
            WebHostMode::DevProxy(Url::parse(&format!("http://{addr}")).unwrap()),
        );

        let web_res = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/app/calls?demo=1")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(web_res.status(), StatusCode::OK);
        let body = axum::body::to_bytes(web_res.into_body(), 4096)
            .await
            .unwrap();
        assert_eq!(body.as_ref(), b"vite:/app/calls?demo=1");

        let api_res = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(api_res.status(), StatusCode::OK);
        let api_body = axum::body::to_bytes(api_res.into_body(), 4096)
            .await
            .unwrap();
        assert_eq!(api_body.as_ref(), b"rust-api");

        let api_miss = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/missing")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(api_miss.status(), StatusCode::NOT_FOUND);

        handle.abort();
    }
}

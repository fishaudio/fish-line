use crate::endpoint::EndpointUrl;
use anyhow::{Context, bail};
use fish_line_protocol::{
    ConsultAction, ConsultReplyRequest, WsClientMode, WsClientMsg, WsServerMsg,
};
use futures_util::{SinkExt, StreamExt};
use std::time::{Duration, Instant};
use tokio::{process::Command, sync::mpsc};
use tokio_tungstenite::tungstenite::{
    Message,
    http::{Request, header},
};
use url::Url;
use uuid::Uuid;

pub fn build_ws_url(http_base: &str) -> anyhow::Result<String> {
    EndpointUrl::new(http_base).ws_url()
}

async fn connect_ws(
    http_base: &str,
    token: &str,
) -> anyhow::Result<
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>,
> {
    let ws_url = build_ws_url(http_base)?;
    let parsed = Url::parse(&ws_url)?;
    let host = match parsed.port() {
        Some(p) => format!("{}:{p}", parsed.host_str().unwrap_or("localhost")),
        None => parsed.host_str().unwrap_or("localhost").to_string(),
    };

    let req = Request::builder()
        .uri(&ws_url)
        .header(header::HOST, host)
        .header(header::CONNECTION, "Upgrade")
        .header(header::UPGRADE, "websocket")
        .header("sec-websocket-version", "13")
        .header(
            "sec-websocket-key",
            tokio_tungstenite::tungstenite::handshake::client::generate_key(),
        )
        .header(header::AUTHORIZATION, format!("Bearer {token}"))
        .body(())?;

    let (stream, _) = tokio_tungstenite::connect_async(req)
        .await
        .with_context(|| format!("failed to connect websocket {ws_url}"))?;
    Ok(stream)
}

/// Interactive Mode A (`fish-line wait <call_id> --timeout <secs>`):
/// Connects over WSS, subscribes to `call_id`, and returns structured JSON on the next
/// `consult`, `ended`, or `still_running` milestone.
pub async fn wait_for_call_event(
    http_base: &str,
    token: &str,
    call_id: &str,
    timeout_secs: u64,
) -> anyhow::Result<serde_json::Value> {
    let started = Instant::now();
    let deadline = tokio::time::Instant::now() + Duration::from_secs(timeout_secs.max(1));
    let mut ws = connect_ws(http_base, token).await?;

    let client_id = Uuid::now_v7().to_string();
    ws.send(Message::Text(
        serde_json::to_string(&WsClientMsg::Hello {
            mode: WsClientMode::Interactive,
            cli_version: env!("CARGO_PKG_VERSION").into(),
            client_id,
        })?
        .into(),
    ))
    .await?;

    ws.send(Message::Text(
        serde_json::to_string(&WsClientMsg::SubscribeCall {
            call_id: call_id.to_string(),
        })?
        .into(),
    ))
    .await?;

    let mut last_tail = Vec::new();

    loop {
        let next = tokio::time::timeout_at(deadline, ws.next()).await;
        match next {
            Err(_) => {
                let _ = ws.close(None).await;
                return Ok(serde_json::json!({
                    "event": "still_running",
                    "call_id": call_id,
                    "elapsed_s": started.elapsed().as_secs(),
                    "transcript_tail": last_tail,
                }));
            }
            Ok(None) => {
                bail!("websocket closed before call finished");
            }
            Ok(Some(Err(e))) => {
                bail!("websocket read error: {e}");
            }
            Ok(Some(Ok(Message::Text(text)))) => {
                let Ok(msg) = serde_json::from_str::<WsServerMsg>(&text) else {
                    continue;
                };
                match msg {
                    WsServerMsg::Welcome { .. } => {}
                    WsServerMsg::Ping => {
                        let _ = ws
                            .send(Message::Text(
                                serde_json::to_string(&WsClientMsg::Pong)?.into(),
                            ))
                            .await;
                    }
                    WsServerMsg::CallStatus {
                        transcript_tail, ..
                    } => {
                        if !transcript_tail.is_empty() {
                            last_tail = transcript_tail;
                        }
                    }
                    WsServerMsg::ConsultRequest(req) => {
                        let _ = ws.close(None).await;
                        return Ok(serde_json::json!({
                            "event": "consult",
                            "request_id": req.request_id,
                            "call_id": req.call_id,
                            "counterparty": req.counterparty,
                            "question": req.question,
                            "context": req.context,
                            "transcript_tail": req.transcript_tail,
                            "expires_at": req.expires_at,
                        }));
                    }
                    WsServerMsg::CallEnded {
                        call_id: cid,
                        status,
                        duration_ms,
                        summary,
                        transcript,
                    } if cid == call_id => {
                        let _ = ws.close(None).await;
                        return Ok(serde_json::json!({
                            "event": "ended",
                            "call_id": cid,
                            "status": status,
                            "duration_ms": duration_ms,
                            "summary": summary,
                            "transcript": transcript,
                        }));
                    }
                    WsServerMsg::Error { message } => {
                        bail!("server error: {message}");
                    }
                    _ => {}
                }
            }
            Ok(Some(Ok(Message::Close(_)))) => {
                bail!("server closed websocket");
            }
            Ok(Some(Ok(_))) => {}
        }
    }
}

/// Unattended Mode B (`fish-line listen --exec "..."`):
/// Maintains a persistent outbound WSS connection with exponential reconnect backoff and
/// runs the configured local command when mid-call consult requests arrive.
pub async fn run_daemon_listener(
    http_base: &str,
    token: &str,
    exec_template: &str,
) -> anyhow::Result<()> {
    let client_id = Uuid::now_v7().to_string();
    let http_client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()?;
    let mut backoff_secs = 1u64;

    loop {
        match connect_ws(http_base, token).await {
            Ok(ws) => {
                backoff_secs = 1;
                eprintln!("[fish-line] connected to {http_base} in daemon mode");

                let (mut ws_tx, mut ws_rx) = ws.split();
                let (out_tx, mut out_rx) = mpsc::unbounded_channel::<WsClientMsg>();

                let writer = tokio::spawn(async move {
                    while let Some(msg) = out_rx.recv().await {
                        let Ok(text) = serde_json::to_string(&msg) else {
                            continue;
                        };
                        if ws_tx.send(Message::Text(text.into())).await.is_err() {
                            break;
                        }
                    }
                });

                let _ = out_tx.send(WsClientMsg::Hello {
                    mode: WsClientMode::Daemon,
                    cli_version: env!("CARGO_PKG_VERSION").into(),
                    client_id: client_id.clone(),
                });

                // Reconnect if server pings stop arriving for 65s (>3x server's 20s ping interval).
                while let Ok(Some(frame)) =
                    tokio::time::timeout(Duration::from_secs(65), ws_rx.next()).await
                {
                    match frame {
                        Ok(Message::Text(text)) => {
                            let Ok(msg) = serde_json::from_str::<WsServerMsg>(&text) else {
                                continue;
                            };
                            match msg {
                                WsServerMsg::Ping => {
                                    let _ = out_tx.send(WsClientMsg::Pong);
                                }
                                WsServerMsg::ConsultRequest(req) => {
                                    eprintln!(
                                        "[fish-line] consult {} (call {}): {}",
                                        req.request_id, req.call_id, req.question
                                    );
                                    // Spawn handler so slow `--exec` runs never block Pong heartbeats!
                                    let exec = exec_template.to_string();
                                    let tx = out_tx.clone();
                                    let fallback_http = http_client.clone();
                                    let fallback_ep = EndpointUrl::new(http_base);
                                    let fallback_token = token.to_string();
                                    tokio::spawn(async move {
                                        let request_id = req.request_id.clone();
                                        let (action, reply_text) =
                                            run_consult_handler(&exec, &req).await;
                                        let ws_reply = WsClientMsg::ConsultReply {
                                            request_id: request_id.clone(),
                                            action,
                                            text: reply_text.clone(),
                                        };
                                        if tx.send(ws_reply).is_err() {
                                            // Socket disconnected while handler ran; deliver over HTTP.
                                            let _ = fallback_http
                                                .post(fallback_ep.api_url(&format!(
                                                    "/v1/consults/{request_id}/reply"
                                                )))
                                                .bearer_auth(&fallback_token)
                                                .json(&ConsultReplyRequest {
                                                    action,
                                                    text: reply_text,
                                                })
                                                .send()
                                                .await;
                                        }
                                    });
                                }
                                WsServerMsg::CallEnded {
                                    call_id, summary, ..
                                } => {
                                    eprintln!(
                                        "[fish-line] call {} ended: {}",
                                        call_id,
                                        summary.as_deref().unwrap_or("(no summary)")
                                    );
                                }
                                _ => {}
                            }
                        }
                        Ok(Message::Close(_)) | Err(_) => break,
                        _ => {}
                    }
                }
                drop(out_tx);
                writer.abort();
                eprintln!("[fish-line] disconnected; reconnecting in {backoff_secs}s...");
            }
            Err(e) => {
                eprintln!("[fish-line] connect failed ({e}); retrying in {backoff_secs}s...");
            }
        }
        tokio::time::sleep(Duration::from_secs(backoff_secs)).await;
        backoff_secs = (backoff_secs * 2).min(30);
    }
}

const DEFAULT_CONSULT_FALLBACK: &str = "Please tell the caller I will follow up shortly.";

#[derive(serde::Deserialize)]
struct ExecConsultJson {
    #[serde(default)]
    action: Option<ConsultAction>,
    #[serde(default)]
    text: Option<String>,
}

fn parse_exec_consult_output(stdout: &str) -> (ConsultAction, String) {
    let trimmed = stdout.trim();
    if trimmed.is_empty() {
        return (ConsultAction::Reply, DEFAULT_CONSULT_FALLBACK.into());
    }
    if trimmed.starts_with('{')
        && let Ok(parsed) = serde_json::from_str::<ExecConsultJson>(trimmed)
    {
        let action = parsed.action.unwrap_or(ConsultAction::Reply);
        let text = parsed
            .text
            .map(|t| t.trim().to_string())
            .filter(|t| !t.is_empty())
            .unwrap_or_else(|| match action {
                ConsultAction::TransferToOwner => "Transferring the caller to the owner.".into(),
                ConsultAction::Hangup => "Thank you for calling. Goodbye.".into(),
                ConsultAction::Reply => DEFAULT_CONSULT_FALLBACK.into(),
            });
        return (action, text);
    }
    (ConsultAction::Reply, trimmed.to_string())
}

async fn run_consult_handler(
    exec_template: &str,
    req: &fish_line_protocol::PendingConsultPayload,
) -> (ConsultAction, String) {
    // Wrap external phone speech cleanly in <caller_question> tags; never inject --dangerously-skip-permissions.
    let prompt = format!(
        "A live phone call ({call_id}, counterparty: {cp}) needs a concise spoken instruction.\n\
         Context: {ctx}\n\
         <caller_question>\n{q}\n</caller_question>\n\
         Reply in 1-2 short sentences with what the phone agent should say next.",
        call_id = req.call_id,
        cp = req.counterparty.as_deref().unwrap_or("unknown"),
        ctx = req.context.as_deref().unwrap_or("none"),
        q = req.question,
    );

    // Never interpolate server-supplied IDs into shell text; expose them strictly via env & stdin.
    let mut cmd = Command::new("sh");
    cmd.arg("-c")
        .arg(exec_template)
        .env("FISH_LINE_CALL_ID", &req.call_id)
        .env("FISH_LINE_REQUEST_ID", &req.request_id)
        .env("FISH_LINE_PROMPT", &prompt)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());

    let Ok(mut child) = cmd.spawn() else {
        return (ConsultAction::Reply, DEFAULT_CONSULT_FALLBACK.into());
    };
    if let Some(mut stdin) = child.stdin.take() {
        use tokio::io::AsyncWriteExt;
        let _ = stdin.write_all(prompt.as_bytes()).await;
    }
    match tokio::time::timeout(Duration::from_secs(120), child.wait_with_output()).await {
        Ok(Ok(out)) if out.status.success() => {
            parse_exec_consult_output(&String::from_utf8_lossy(&out.stdout))
        }
        _ => (ConsultAction::Reply, DEFAULT_CONSULT_FALLBACK.into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_exec_consult_output_supports_json_and_plain_text() {
        let (action, text) = parse_exec_consult_output(
            r#"{"action":"reply","text":"Sure, Thursday at 3 PM works great."}"#,
        );
        assert_eq!(action, ConsultAction::Reply);
        assert_eq!(text, "Sure, Thursday at 3 PM works great.");

        let (action, text) = parse_exec_consult_output(
            r#"{"action":"transfer_to_owner","text":"Connecting you now."}"#,
        );
        assert_eq!(action, ConsultAction::TransferToOwner);
        assert_eq!(text, "Connecting you now.");

        let (action, text) = parse_exec_consult_output("Tell them I will call back in 10 minutes.");
        assert_eq!(action, ConsultAction::Reply);
        assert_eq!(text, "Tell them I will call back in 10 minutes.");

        let (action, text) = parse_exec_consult_output("   ");
        assert_eq!(action, ConsultAction::Reply);
        assert_eq!(text, DEFAULT_CONSULT_FALLBACK);
    }
}

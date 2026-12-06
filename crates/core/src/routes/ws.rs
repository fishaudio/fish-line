use crate::{
    error::AppResult,
    router::AppServices,
    routes::{auth::require_user, calls::parse_status},
};
use axum::{
    extract::{
        State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    http::{HeaderMap, header},
    response::Response,
};
use fish_line_protocol::{CallStatus, TranscriptTurn, WsClientMode, WsClientMsg, WsServerMsg};
use futures_util::{SinkExt, StreamExt};
use std::{sync::Arc, time::Duration};
use tokio::sync::mpsc;
use uuid::Uuid;

pub async fn ws_cli(
    State(svc): State<Arc<AppServices>>,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> AppResult<Response> {
    // Reject cookie auth on WebSocket upgrades to prevent cross-site WebSocket hijacking (CSWSH).
    // CLI clients always authenticate with `Authorization: Bearer <token>`.
    let mut bearer_only = HeaderMap::new();
    if let Some(auth) = headers.get(header::AUTHORIZATION) {
        bearer_only.insert(header::AUTHORIZATION, auth.clone());
    }
    let authed = require_user(&svc, &bearer_only).await?;
    Ok(ws.on_upgrade(move |socket| handle_cli_socket(svc, authed.user_id, socket)))
}

async fn handle_cli_socket(svc: Arc<AppServices>, user_id: String, socket: WebSocket) {
    let (mut ws_tx, mut ws_rx) = socket.split();
    let (out_tx, mut out_rx) = mpsc::unbounded_channel::<WsServerMsg>();

    // Always key ConsultBus registration by a unique per-connection ID so an old closing
    // socket can never unregister a reconnected daemon that reuses its client_id.
    let conn_id = Uuid::now_v7().to_string();
    let mut registered = false;

    let writer = tokio::spawn(async move {
        let mut ping_interval = tokio::time::interval(Duration::from_secs(20));
        ping_interval.tick().await;

        loop {
            tokio::select! {
                maybe_msg = out_rx.recv() => {
                    let Some(msg) = maybe_msg else { break };
                    let Ok(text) = serde_json::to_string(&msg) else { continue };
                    if ws_tx.send(Message::Text(text.into())).await.is_err() {
                        break;
                    }
                }
                _ = ping_interval.tick() => {
                    let Ok(text) = serde_json::to_string(&WsServerMsg::Ping) else { continue };
                    if ws_tx.send(Message::Text(text.into())).await.is_err() {
                        break;
                    }
                }
            }
        }
    });

    // Close stalled half-open sockets if no client frame / Pong arrives within 65s (>3x 20s ping).
    const HEARTBEAT_TIMEOUT: Duration = Duration::from_secs(65);
    while let Ok(Some(Ok(frame))) = tokio::time::timeout(HEARTBEAT_TIMEOUT, ws_rx.next()).await {
        match frame {
            Message::Text(text) => {
                let parsed: Result<WsClientMsg, _> = serde_json::from_str(&text);
                match parsed {
                    Ok(WsClientMsg::Hello { mode, .. }) => {
                        svc.consult_bus
                            .register_client(&user_id, &conn_id, mode, out_tx.clone())
                            .await;
                        registered = true;

                        let _ = out_tx.send(WsServerMsg::Welcome {
                            user_id: user_id.clone(),
                            pending_consults: vec![],
                        });
                    }
                    Ok(WsClientMsg::SubscribeCall { call_id }) => {
                        if !registered {
                            svc.consult_bus
                                .register_client(
                                    &user_id,
                                    &conn_id,
                                    WsClientMode::Interactive,
                                    out_tx.clone(),
                                )
                                .await;
                            registered = true;
                        }
                        svc.consult_bus
                            .subscribe_call(&user_id, &conn_id, &call_id)
                            .await;

                        // Replay CallEnded immediately when the call failed or `call.analyzed` has
                        // landed (or >60s after ended_at as a safety valve). Wait during the brief
                        // window between `call.ended` and `call.analyzed` so the transcript arrives.
                        #[derive(sqlx::FromRow)]
                        struct ReplayCallRow {
                            status: String,
                            duration_ms: Option<i64>,
                            summary: Option<String>,
                            transcript_json: Option<serde_json::Value>,
                            analysis_json: Option<serde_json::Value>,
                            ended_at: Option<chrono::DateTime<chrono::Utc>>,
                        }

                        if let Ok(Some(row)) = sqlx::query_as::<_, ReplayCallRow>(
                            "SELECT status, duration_ms, summary, transcript_json, analysis_json, ended_at \
                             FROM calls WHERE id = $1 AND user_id = $2",
                        )
                        .bind(&call_id)
                        .bind(&user_id)
                        .fetch_optional(svc.db.pool())
                        .await
                        {
                            let parsed_status = parse_status(&row.status);
                            let analysis_ready = row.transcript_json.is_some()
                                || row.summary.is_some()
                                || row.analysis_json.is_some()
                                || row.ended_at.is_some_and(|t| {
                                    chrono::Utc::now() - t > chrono::Duration::seconds(60)
                                });
                            if parsed_status == CallStatus::Failed
                                || (parsed_status == CallStatus::Completed && analysis_ready)
                            {
                                let transcript: Vec<TranscriptTurn> = row
                                    .transcript_json
                                    .and_then(|v| serde_json::from_value(v).ok())
                                    .unwrap_or_default();
                                let _ = out_tx.send(WsServerMsg::CallEnded {
                                    call_id,
                                    status: parsed_status,
                                    duration_ms: row.duration_ms,
                                    summary: row.summary,
                                    transcript,
                                });
                            }
                        }
                    }
                    Ok(WsClientMsg::ConsultReply {
                        request_id,
                        action,
                        text,
                    }) => {
                        let _ = svc
                            .consult_bus
                            .submit_reply(&user_id, &request_id, action, text)
                            .await;
                    }
                    Ok(WsClientMsg::Pong) => {}
                    Err(e) => {
                        let _ = out_tx.send(WsServerMsg::Error {
                            message: format!("invalid frame: {e}"),
                        });
                    }
                }
            }
            Message::Close(_) => break,
            _ => {}
        }
    }

    if registered {
        svc.consult_bus.unregister_client(&user_id, &conn_id).await;
    }
    drop(out_tx);
    let _ = writer.await;
}

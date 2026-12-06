use crate::types::{CallStatus, ConsultAction, TranscriptTurn};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WsClientMode {
    Interactive,
    Daemon,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum WsClientMsg {
    Hello {
        mode: WsClientMode,
        cli_version: String,
        client_id: String,
    },
    SubscribeCall {
        call_id: String,
    },
    ConsultReply {
        request_id: String,
        action: ConsultAction,
        text: String,
    },
    Pong,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum WsServerMsg {
    Welcome {
        user_id: String,
        pending_consults: Vec<PendingConsultPayload>,
    },
    ConsultRequest(PendingConsultPayload),
    CallStatus {
        call_id: String,
        status: CallStatus,
        elapsed_s: u64,
        #[serde(default)]
        transcript_tail: Vec<TranscriptTurn>,
    },
    CallEnded {
        call_id: String,
        status: CallStatus,
        duration_ms: Option<i64>,
        summary: Option<String>,
        transcript: Vec<TranscriptTurn>,
    },
    Ping,
    Error {
        message: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PendingConsultPayload {
    pub request_id: String,
    pub call_id: String,
    pub counterparty: Option<String>,
    pub question: String,
    pub context: Option<String>,
    #[serde(default)]
    pub transcript_tail: Vec<TranscriptTurn>,
    pub expires_at: DateTime<Utc>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ws_client_and_server_frames_roundtrip() {
        let hello = WsClientMsg::Hello {
            mode: WsClientMode::Interactive,
            cli_version: "0.1.0".into(),
            client_id: "c1".into(),
        };
        let raw = serde_json::to_string(&hello).unwrap();
        assert!(raw.contains(r#""type":"hello""#));
        assert_eq!(serde_json::from_str::<WsClientMsg>(&raw).unwrap(), hello);

        let req = WsServerMsg::ConsultRequest(PendingConsultPayload {
            request_id: "req_1".into(),
            call_id: "call_1".into(),
            counterparty: Some("+18005550199".into()),
            question: "Saturday $180 or Sunday free?".into(),
            context: Some("Delta rebooking".into()),
            transcript_tail: vec![],
            expires_at: Utc::now(),
        });
        let raw = serde_json::to_string(&req).unwrap();
        assert!(raw.contains(r#""type":"consult_request""#));
        assert_eq!(serde_json::from_str::<WsServerMsg>(&raw).unwrap(), req);
    }
}

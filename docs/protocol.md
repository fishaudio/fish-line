# Fish Line: Wire Protocol & API Contracts

## 1. REST API (`https://api.line.fish.audio/api/v1/*`)

Auth:
- **Browser (`apps/web` on Vercel `line.fish.audio`)**: HttpOnly session cookie scoped to `.line.fish.audio` (with explicit CORS allowlist for `https://line.fish.audio` + Vercel preview origins), or short-lived Bearer token.
- **CLI (`fish-line`)**: `Authorization: Bearer fl_...` (issued via `POST /api/v1/auth/device/*` OAuth device flow).

### Auth & Capabilities
| Method & Path | Purpose |
| --- | --- |
| `GET /api/v1/capabilities` | Public runtime discovery for `apps/web` & CLI: `{ deployment_mode: "self_host" \| "cloud", auth_mode: "local_token" \| "saas_auth", has_onboarding_number: bool, billing_enabled: bool }`. |
| `GET /api/v1/auth/oauth/start?return_to=/path` | Hosted deployments (`auth_mode: "saas_auth"`) only. A hosted web launcher sends the browser here from "Continue with Fish Audio"; the server redirects to the Fish Audio sign-in and back to `/oauth/callback?code=...&state=...`. `return_to` is an in-app path. |
| `POST /api/v1/auth/oauth/callback` | Hosted deployments only. Body `{ code, state }`. Sets the HttpOnly session cookie and returns `{ user_id, email, return_to }`; the web launcher then reloads `/api/v1/me` and opens `return_to` (default `/`). |
| `POST /api/v1/auth/device/start` | Start CLI device login; returns `{ device_code, user_code, verification_url }`. |
| `POST /api/v1/auth/device/poll` | Poll until approved; returns `{ token, user }`. |
| `GET /api/v1/me` | Current user, voice clone status, active numbers, onboarding state. |

### Onboarding & Self-Test
| Method & Path | Purpose |
| --- | --- |
| `POST /api/v1/onboarding/start` | Body: `{ mode: "ai_calls_user" \| "web_dial_in" \| "user_calls_ai" \| "manual", phone_e164?, language?: "en" \| "es" }`. Returns `{ onboarding_id, fish_session_id?, livekit_url?, livekit_token?, dial_in_number?, pairing_code?, provisioned_number_e164? }`. In `ai_calls_user` mode, automatically provisions a US number (preferring the caller's area code) if the user does not own one yet and no global onboarding number is configured. |
| `GET /api/v1/onboarding/{id}/events` | SSE stream pushing live profile updates, `voice_clone.pending`, `voice_clone.ready`, `samples.ready`. |
| `POST /api/v1/onboarding/voice/upload` | Manual voice upload (`multipart/form-data`) -> Fish `POST /model` -> triggers 30s sample generation. |
| `GET /api/v1/onboarding/{id}/samples` | Returns `{ en_url, es_url, scenario, status }` for the 30s dual-voice mock preview. |
| `POST /api/v1/onboarding/test-call/phone` | Places live test call to user's personal phone using their cloned `voice_id` (`language?: "en" \| "es"`). |
| `POST /api/v1/onboarding/test-call/web` | Creates Fish `POST /v1/agent/sessions` LiveKit WebRTC session using their cloned `voice_id` (`language?: "en" \| "es"`). |

### Profile (Phase 1 — no Memory)
| Method & Path | Purpose |
| --- | --- |
| `GET /api/v1/profile` | Decrypted `UserProfile` JSON for the authenticated user. |
| `PATCH /api/v1/profile` | Partial merge update of `UserProfile` (including `accounts` key/value entries). |

```json
{
  "full_name": "Alex Chen",
  "preferred_name": "Alex",
  "dob": "1994-05-12",
  "ssn_last4": "4829",
  "address": "548 Market St",
  "city": "San Francisco",
  "state": "CA",
  "zip_code": "94104",
  "email": "alex@example.com",
  "callback_phone": "+14155550199",
  "preferred_language": "en",
  "use_cloned_voice_by_default": true,
  "accounts": {
    "delta_skymiles": "9912345678",
    "insurance_member_id": "UHC-88210"
  }
}
```

### Phone Numbers
| Method & Path | Purpose |
| --- | --- |
| `GET /api/v1/numbers/available?country=US&area_code=415` | Proxies Fish `GET /v1/agent/available-phone-numbers`. |
| `POST /api/v1/numbers` | Purchases number via Fish `POST /v1/agent/phone-numbers` and binds it to user's `fish_inbound_agent_id`. |
| `GET /api/v1/numbers` | Lists user's active numbers. |
| `DELETE /api/v1/numbers/{id}` | Releases number via Fish `DELETE /v1/agent/phone-numbers/{fish_id}`. |

### Calls & Inbound Context
| Method & Path | Purpose |
| --- | --- |
| `POST /api/v1/calls` | Launches autonomous outbound call. Body: `{ to_e164, from_number_id?, brief_markdown, first_message?, language?: "en" \| "es", voice_mode?: "default" \| "clone" \| "assistant", include_profile?: boolean }`. Returns `{ call_id, fish_session_id, status: "queued" }`. |
| `GET /api/v1/calls` | Lists unified inbound & outbound calls (paginated). |
| `GET /api/v1/calls/{id}` | Full call detail: status, brief, transcript, analysis, consult history. |
| `GET /api/v1/calls/{id}/recording` | Returns recording status, signed download `url` (for CLI), and authenticated CORS/Range `proxy_url` (`/api/v1/calls/{id}/recording/tracks/{track_index}`) for browser playback and waveform decoding. |
| `GET /api/v1/calls/{id}/recording/tracks/{track_index}` | Authenticated streaming audio proxy forwarding HTTP `Range` (`206 Partial Content`) and CORS headers directly from upstream storage. |
| `POST /api/v1/calls/{id}/end` | Ends an active session via Fish `POST /v1/agent/sessions/{fish_id}/end`. |
| `POST /api/v1/consults/{request_id}/reply` | HTTP fallback to reply to a pending mid-call consult (same effect as WSS `ConsultReply`). |
| `PUT /api/v1/inbound-context` | Updates fast inbound cache (`dnd_enabled`, `vip_contacts`, `custom_greeting_note`). |

---

## 2. Fish Agent Platform Webhooks (`/webhooks/fish/*`)

Every `/webhooks/fish/*` endpoint verifies either `X-Fish-Webhook-Signature` (`HMAC-SHA256` over `{t}.{raw_body}`, ±5 min window — used on `conversation_init` and `post_call`) or the custom tool header `X-Webhook-Token` (constant-time equality against `FISH_WEBHOOK_SECRET` — used on webhook tools `consult` and `onboarding-tool`).

### 2.1 `POST /webhooks/fish/init` (`conversation_init`)
- **Latency budget**: Fish timeout is 5s; server targets **<5ms** (reads PostgreSQL cache only, never wakes local CLI).
- **Behavior**: Looks up `user` by called Fish number, loads `inbound_context` + active outbound `calls` (for callback matching!) + user's `preferred_name`, returns:
  ```json
  {
    "dynamic_variables": {
      "owner_name": "Alex",
      "owner_dnd": false,
      "caller_label": "Known contact: Dr. Chen Dental",
      "recent_outbound_summary": "Called Dr. Chen Dental 2h ago to reschedule Thursday 3pm",
      "transfer_policy": "Warm-transfer with briefing unless owner_dnd is true."
    }
  }
  ```

### 2.2 `POST /webhooks/fish/consult` (Mid-call `consult_personal_brain` tool)
- Configured on `fish-line-outbound` and `fish-line-inbound` with:
  - `execution_mode: "background"`
  - `timeout_seconds: 240` (Fish allows up to 300s)
  - `pre_tool_speech: { mode: "auto" }`
- **Request body template** sent by Fish:
  ```json
  {
    "session_id": "{{system.session_id}}",
    "question": "{{question}}",
    "context": "{{context}}",
    "urgency": "{{urgency}}"
  }
  ```
- **Server broker flow (Tokio)**:
  1. Resolve `call` and `user` from `session_id`; insert row in `consult_requests` (`status = "pending"`).
  2. Create `(tx, rx) = tokio::sync::oneshot::channel::<ConsultReply>()` and insert `request_id -> tx` in `DashMap`.
  3. Route `ConsultRequest` over WSS with strict priority:
     1. Active **interactive subscriber** attached to this `call_id` (`fish-line wait <call_id>`).
     2. Online **daemon subscriber** (`fish-line listen`) for this `user_id`.
     3. **No CLI connected (offline)**: wait briefly (default 8s grace window to bridge gaps between consecutive `fish-line wait` slices), and if still offline return fallback JSON so the call never stalls:
        `{ "status": "owner_unavailable", "instruction": "Your owner's terminal is currently offline or did not respond in time. Politely tell the other party you need to confirm and will call them back shortly, or warm-transfer if urgent." }`
  4. Await `rx` with `tokio::time::timeout(Duration::from_secs(180))`.
  5. Return JSON directly to Fish Voice Agent:
     ```json
     {
       "status": "answered",
       "action": "reply",
       "instruction": "Accept Sunday 12:00 PM for free. Do not pay the $180 Saturday fee. Confirm checked bag allowance."
     }
     ```
     When `action == "transfer_to_owner"`, Fish Agent immediately invokes `_transfer_call` to warm-transfer to the owner's mobile.

### 2.3 `POST /webhooks/fish/onboarding-tool` & `POST /webhooks/fish/onboarding-number-tool`
- Handles `save_onboarding_profile` and `claim_phone_number` tool calls during onboarding calls, writes to DB, and emits SSE events to `apps/web` for live visual feedback.

### 2.4 `POST /webhooks/fish/post-call`
- Persists transcript, duration, status, and analysis JSON into `calls`.
- If `call.purpose == "onboarding"` and `voice_clone_consent == true`, spawns an async background Tokio task to run the recording-fetch -> `POST /model` -> 30s EN/ES sample generation pipeline.
- Emits `CallEvent::Ended` down all subscribed WSS connections.

---

## 3. Bidirectional CLI WebSocket (`/ws/cli`)

- **Endpoint**: `wss://api.line.fish.audio/ws/cli` (direct to the Rust server; bypasses Vercel)
- **Auth**: `Authorization: Bearer fl_...` header during WebSocket upgrade.
- **Heartbeat**: Server sends `Ping` every 20s; client auto-reconnects with exponential backoff and replays `SubscribeCall`.

### Client -> Server frames (`WsClientMsg`)

```json
{ "type": "hello", "mode": "interactive", "cli_version": "0.1.0", "client_id": "uuid" }
{ "type": "hello", "mode": "daemon", "cli_version": "0.1.0", "client_id": "uuid" }
{ "type": "subscribe_call", "call_id": "call_01..." }
{ "type": "consult_reply", "request_id": "req_01...", "action": "reply", "text": "Accept Sunday noon for free." }
{ "type": "consult_reply", "request_id": "req_01...", "action": "transfer_to_owner", "text": "Brief me on the fee and transfer." }
{ "type": "consult_reply", "request_id": "req_01...", "action": "hangup", "text": "Thank them and hang up." }
```

### Server -> Client frames (`WsServerMsg`)

```json
{ "type": "welcome", "user_id": "usr_01...", "pending_consults": [] }
{
  "type": "consult_request",
  "request_id": "req_01...",
  "call_id": "call_01...",
  "counterparty": "+18005550142",
  "question": "Saturday has a $180 fare difference; Sunday 12pm is free. Which one?",
  "context": "Pacific Air agent checked flight PA402 availability.",
  "transcript_tail": [
    { "role": "user", "text": "Saturday has a $180 fare difference, or Sunday at noon is no extra charge." }
  ],
  "expires_at": "2026-12-04T06:35:00Z"
}
{ "type": "call_status", "call_id": "call_01...", "status": "active", "elapsed_s": 18 }
{
  "type": "call_ended",
  "call_id": "call_01...",
  "status": "completed",
  "duration_ms": 142000,
  "summary": "Rebooked flight to Sunday 12:00 PM. Confirmation: ABC123.",
  "transcript": []
}
```

---

## 4. Outbound prompt composition (`overrides.system_prompt`)

When `POST /api/v1/calls` dispatches to Fish `POST /v1/agent/phone-calls`:

1. `voice_id`:
   - `voice_mode == "clone"` (or `"default"` when `user.voice_clone_enabled && user.default_voice_id.is_some()`) -> `overrides.voice_id = user.default_voice_id`
   - Otherwise -> Fish assistant default voice.
2. `first_message_start`: `"wait_for_caller"` (wait for the business/person to say hello first).
3. `language`: `"en"` or `"es"` (runs on `fish_tts` `s3-pro` with the selected `voice_id`).
4. `overrides.system_prompt` = concise base phone etiquette + optional `[Caller Profile]` block + the user's/agent's compiled `brief_markdown`:

```markdown
## Caller Profile (share only when needed or asked to verify identity)
- Name: Alex Chen (preferred: Alex)
- DOB: 1994-05-12
- SSN last 4: 4829
- Address: 548 Market St, San Francisco, CA 94104
- Email: alex@example.com
- Callback phone: +14155550199
- Accounts: delta_skymiles=9912345678

## Mid-Call Escalation
If the other party asks for information not listed above or requires a decision outside your brief, call `consult_personal_brain` with a concise question and keep the conversation polite while waiting.

## Call Brief
{{brief_markdown}}
```

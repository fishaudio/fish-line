# Fish Line: Architecture

## 1. Scope

Fish Line turns Fish Agent Platform into a personal, programmable AI phone line (`line.fish.audio`) for US English and Spanish calls:

- **One real US phone number per user** (chosen by area code via Fish managed Twilio inventory).
- **Inbound screening & warm transfer**: AI answers unknown callers, checks caller context via `conversation_init`, and warm-transfers important calls (`confirm` mode + human detection) to the user's real mobile phone.
- **Autonomous outbound execution**: user (or Claude Code via `fish-line` CLI) compiles a detailed call Playbook (e.g. 1,500–5,000 words) and places an outbound call with the user's structured **Profile** and **cloned voice** (default recommended).
- **Mid-call callback to local brain**: when the counterparty asks something outside the Playbook, Fish Agent Platform fires a `background` webhook tool (up to 300s) -> `crates/server` bridges it over an outbound WSS connection to the user's `fish-line` CLI (interactive Claude Code session or background daemon).
- **Frictionless voice-first onboarding**: AI calls the user, or the user dials in by phone or browser WebRTC (`POST /v1/agent/sessions`), naturally sets up Profile + clones their voice, listens to a 30s dual-voice EN/ES mock call sample, and tests their cloned voice live via phone call or web dial-in.

### Explicit Phase 1 non-goals

- **No freeform Memory system yet** (no vector store, no post-call memory extraction). Phase 1 ships structured **Profile** only; Memory starts in Phase 2.
- **No custom media / SIP server** in `crates/server`. Human-to-human proxy dialing (mobile DISA -> arbitrary number, WebRTC PSTN softphone, hold handoff) is Phase 2.
- **No over-engineered prompt-injection firewall** (no guard LLMs or policy DSLs).
- **No bulk dialing / outbound campaigns** (strictly 1-to-1 personal concierge calls).

---

## 2. System overview

```mermaid
flowchart LR
  subgraph Client["User Surfaces"]
    W["apps/web on Vercel<br/>line.fish.audio (React 19)<br/>(Web Dial-In via LiveKit SDK)"]
    CLI["crates/cli (`fish-line`)<br/>Static Rust Binary<br/>+ Claude Code / Codex"]
    PHONE["User's Mobile Phone<br/>(PSTN Inbound / Outbound)"]
  end

  subgraph Backend["Rust Service (`crates/server` — api.line.fish.audio)"]
    API["REST + SSE (/api/v1/*)<br/>Auth · Onboarding · Profile · Calls"]
    WH["Fish Webhooks (/webhooks/fish/*)<br/>init · consult · onboarding · post-call"]
    BROKER["WSS Broker (/ws/cli)<br/>DashMap + oneshot bridge"]
    API --- BROKER
    WH --- BROKER
  end

  DB[("PostgreSQL")]

  subgraph Fish["Fish Audio & Fish Agent Platform"]
    AG["Agent Platform (/v1/agent/*)<br/>Fish TTS (s3-pro) · Live 3 (Onboarding)<br/>Twilio Numbers · Recording · ASR"]
    CLONE["Voice Cloning (POST /model)<br/>+ TTS Preview (POST /v1/tts)"]
  end

  W -- "REST + SSE (CORS / .line.fish.audio cookie)" --> API
  W -. "WebRTC Audio (Web Dial-In)" .-> AG
  CLI -- "REST + Outbound WSS" --> BROKER
  API --> DB
  WH --> DB
  API -- "REST API" --> AG
  API -- "Clone & 30s Sample" --> CLONE
  AG -- "Signed Webhooks (HMAC)" --> WH
  PHONE <--> AG
```

`apps/web` deploys to **Vercel** (or any static host); `crates/server` runs independently as a lightweight stateless Rust container serving pure REST, SSE, WebSockets, and Fish webhooks. For lowest webhook and WebSocket latency to Fish Agent Platform, deploy `crates/server` in **US West** (e.g., GCP `us-west1` or AWS `us-west-2`). In local dev, `cargo run -p fish-line-server` and `pnpm dev:web` run side-by-side.

---

## 3. Repository layout & extensibility

```text
fish-line/
├── Cargo.toml                  Rust workspace (protocol, core, server, cli)
├── apps/
│   └── web/                    Thin self-host Vite + React 19 launcher (served by `fish-line-server`)
├── packages/
│   ├── web-ui/                 `@fish-line/web-ui`: shared screens, hooks, API transport, and modular i18n
│   ├── fish-design/            `@fishaudio/design`: the Fish Audio React component library (consumed from source)
│   └── fish-design-tokens/     `@fishaudio/design-tokens`: semantic-v2 Light/Dark tokens + Tailwind preset
├── crates/
│   ├── protocol/               Pure serde types: REST DTOs, WSS frames, Profile schema, Capabilities
│   ├── core/                   Reusable Rust core library (`build_router` + 5 extension traits + migrations)
│   ├── server/                 Thin single-port self-host binary (API + static Web UI + optional Vite dev proxy)
│   └── cli/                    `fish-line` single static binary (clap + tokio-tungstenite + reqwest)
└── docs/
    ├── architecture.md         This file
    ├── onboarding.md           Voice-first onboarding, auto voice clone, 30s sample, live tests
    ├── protocol.md             REST, Fish webhook, and WSS wire contracts
    └── cli.md                  CLI command reference & Claude Code SKILL.md
```

**Dependency direction (strict)**:
- `crates/protocol` depends on no I/O crates (`serde`, `serde_json`, `uuid`, `chrono` only).
- `crates/core` -> `crates/protocol`.
- `crates/server` -> `crates/core`, `crates/protocol`.
- `crates/cli` -> `crates/protocol`.
- `apps/web` queries `/api/v1/capabilities` at runtime so the same build adapts across deployment modes.

### Five extension traits

`crates/core` keeps infrastructure pluggable behind five Rust traits (wired with zero-config self-host defaults in `crates/server`):

| Trait | Default (`crates/server`) | Custom / Multi-node deployment |
| --- | --- | --- |
| `AuthProvider` | `LocalAuthProvider` (static token + session cookie + CLI device flow) | Custom OAuth / SSO / session auth |
| `FishCredentialProvider` | `StaticApiKeyProvider` (uses `FISH_API_KEY`) | Managed multi-tenant Fish credential pool |
| `ConsultBus` | `InMemoryConsultBus` (`DashMap` + `oneshot`, single-node, zero Redis) | Redis / Postgres `LISTEN/NOTIFY` multi-replica router |
| `SampleStorage` | `LocalFsStorage` (`./data/samples/`) | Object storage (S3 / GCS / R2) |
| `QuotaGuard` | `NoopQuotaGuard` | Custom rate limits, concurrency caps, billing |

---

## 4. Fish Agent Platform integration map

Fish Line delegates all voice, speech, and telephony primitives to Fish Audio's existing public APIs:

| Capability | Fish API Endpoint | How Fish Line uses it |
| --- | --- | --- |
| Search US/CA numbers | `GET /v1/agent/available-phone-numbers` | Filter by `country_code=US` and user's preferred `area_code` (e.g. `415`, `212`, `305`). |
| Buy / manage numbers | `POST /v1/agent/phone-numbers`, `PATCH /v1/agent/phone-numbers/{id}` | Purchase managed Twilio local number and bind it to the user's Inbound Receptionist agent. |
| Outbound AI calls | `POST /v1/agent/phone-calls` | Used for (a) **AI-calls-user onboarding**, (b) **live self-test with cloned voice**, and (c) **autonomous Playbook calls**. Passes per-call `overrides`, `dynamic_variables`, `metadata`, and `Idempotency-Key`. |
| Browser Web Dial-In | `POST /v1/agent/sessions` | Issues a short-lived LiveKit WebRTC `{ livekit_url, token }` for (a) **Web Dial-In onboarding** and (b) **Web Dial-In live voice test**. |
| Separate speaker recordings | `GET /v1/agent/sessions/{session_id}/recording` | Returns per-speaker tracks (`role: "agent" \| "user" \| "human"`). Fish Line grabs the **`user`** track to clone the user's voice cleanly without agent bleed. |
| Instant voice clone | `POST /model` | `type="tts"`, `train_mode="fast"`, `visibility="private"`, `enhance_audio_quality=true`. Returns private `voice_id`, stored as the user's default voice. |
| 30s dual-voice mock preview | `POST /v1/tts` | Synthesizes a 6–8 turn personalized mock dialogue (user's `voice_id` + receptionist voice, EN & ES variants) using `s3-pro`. |
| Inbound pre-call context | Agent `conversation_init` webhook | 5s timeout (target <5ms). Returns `dynamic_variables` from cached user profile / VIP list / active outbound missions. |
| Mid-call Claude Code bridge | Agent Webhook Tool (`execution_mode: "background"`) | Up to **300s timeout** + `pre_tool_speech: { mode: "auto" }`. Agent keeps talking naturally while `crates/server` relays the question to `fish-line` over WSS. |
| Post-call archival | Agent `post_call` webhook | Persists transcript, recording ref, analysis summary, triggers auto voice cloning if onboarding consent was granted, and notifies WSS clients. |

### Three reusable Fish base agents

Instead of creating an agent per call, Fish Line bootstraps **three reusable base agents** (per team/workspace or per user) with `overrides_allowed: ["first_message", "system_prompt", "voice_id", "language"]`:

1. **`fish-line-onboarding`**: Friendly bilingual setup host (Live 3). Has webhook tools `save_onboarding_profile` and `claim_phone_number`. Used for outbound onboarding calls, inbound onboarding calls, and Web Dial-In onboarding.
2. **`fish-line-inbound`**: Personal receptionist bound to each user's US number. Uses `conversation_init` for caller/owner context and `_transfer_call` (`mode: "warm"`, `warm_connect: "confirm"`, `warm_human_detection: true`, `on_failure: "return_to_agent"`) targeting the user's personal mobile number, plus `consult_personal_brain` (`background`).
3. **`fish-line-outbound`**: Autonomous errand executor. Enables outbound system tools (`_press_keys` for IVR menus, `_skip_turn` for hold queues, `_end_call`), `first_message_start: "wait_for_caller"`, `consult_personal_brain` (`background`, 300s timeout), and optional `_transfer_call` to warm-transfer back to the owner.

### Speech engine & language routing (EN + ES)

- **Onboarding (`fish-line-onboarding`)**: runs on **`live3`** (built-in Clara host, full-duplex turn-taking, natural interruptions, backchanneling).
- **Inbound & outbound calls (`fish-line-inbound`, `fish-line-outbound`)**: run on **`fish_tts`** (`s3-pro`, `expressive: true`) with the user's cloned `voice_id` (or Clara `1c8ce946e6c847e6a3b32a88cce2a1e4` as the default assistant voice) across both English (`en`) and Spanish (`es`), with `asr.multilingual = true` so callers switching between English and Spanish mid-call are understood seamlessly.

---

## 5. Domain model & database schema

Conventions:
- Primary keys are app-generated **UUIDv7** strings (time-ordered, index-friendly).
- Timestamps are UTC `TIMESTAMPTZ` in PostgreSQL.
- SQL migrations live in `crates/core/migrations/` and run automatically on startup via `sqlx`.

See [`crates/core/migrations/`](../crates/core/migrations/) for the authoritative PostgreSQL schema (`users`, `user_profiles`, `phone_numbers`, `onboarding_sessions`, `calls`, `consult_requests`, `inbound_context`, `cli_tokens`, `device_codes`, `web_sessions`).

---

## 6. Security & pragmatic guardrails

Keep security clean, boring, and proportional — **no over-engineering**:

1. **Profile encryption at rest**: `user_profiles.encrypted_payload` is encrypted with AES-256-GCM using a server env key (`FISH_LINE_PROFILE_KEY`). Zero UX friction, protects DOB / SSN4 if a DB snapshot leaks.
2. **Webhook authenticity**: Every `/webhooks/fish/*` route verifies `X-Fish-Webhook-Signature` (HMAC-SHA256 over `{t}.{body}`) before parsing.
3. **Pragmatic prompt-injection posture** (explicitly NOT over-designed):
   - Interactive CLI mode (`fish-line call` + `wait` + `reply`): runs inside the user's live Claude Code session, where Claude Code's normal confirmation flow already governs tool usage. No extra guard layer needed.
   - Unattended daemon mode (`fish-line listen`): wrap incoming counterparty queries in `<caller_question>...</caller_question>` and default `claude -p` to read-only tools (never pass `--dangerously-skip-permissions` by default).
4. **Voice clone consent**: Voice clone is the **recommended default** once the user agrees during onboarding (or uploads audio manually). Users can flip to an assistant voice globally or per call (`--assistant-voice`).
5. **1-to-1 anti-abuse baseline**: Per-user concurrency and daily call caps in `QuotaGuard` prevent bulk robocalling on Fish's Twilio pool. Fish Line does not play an automatic recording-consent announcement; operators are responsible for complying with applicable call-recording laws in their jurisdiction.

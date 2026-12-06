# AGENTS.md

Before changing code in `fish-line`, read:

1. `docs/architecture.md` — system boundaries and Fish Agent Platform integration
2. `docs/protocol.md` — shared REST, webhook, and WSS contracts
3. `docs/cli.md` — CLI behavior and JSON output conventions

## Core principles

- **Keep `crates/core` thin.** Fish Agent Platform owns telephony, LiveKit rooms, Live 3 / Fish TTS / ASR, IVR `_press_keys`, hold `_skip_turn`, warm transfers `_transfer_call`, recording, transcription, and post-call analysis. Never re-implement voice pipelines or media servers in Rust.
- **Keep backend logic behind the 5 extension traits.** `crates/core` exposes `build_router(AppServices)` parameterized over `AuthProvider`, `FishCredentialProvider`, `ConsultBus`, `SampleStorage`, and `QuotaGuard`. `crates/server` wires the self-host defaults (PostgreSQL, `FISH_API_KEY`, local FS, in-memory WSS). `apps/web` adapts via `/api/v1/capabilities`.
- **Voice clone is the default recommended voice.** Onboarding captures user consent and clones a private voice via `POST /model` (`train_mode: "fast"`, `visibility: "private"`). Users can always switch to the neutral assistant voice per call or in settings.
- **Structured Profile only (no freeform Memory).** Encrypted `user_profiles` covers real US call verification fields (`full_name`, `dob`, `ssn_last4`, `address`, `zip_code`, `email`, `callback_phone`, custom `accounts`).
- **Keep prompt-injection handling pragmatic.** Wrap untrusted caller questions in `<caller_question>` tags and avoid overly permissive flags on unattended `fish-line listen` handlers.
- **Bilingual (US English + Spanish).** Voice onboarding runs on Fish `live3` (full-duplex); inbound and outbound calls run on `fish_tts` (`s3-pro`) with the user's cloned `voice_id` (or Clara default) and `asr.multilingual = true`.
- **CLI first.** `fish-line` (single static binary over outbound WSS) is the primary integration surface for Claude Code, Codex, and terminal workflows. Keep `--json` stdout clean and machine-readable.

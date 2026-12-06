# Fish Line: Onboarding, Voice Clone & Live Self-Test

## 1. Entry screen: choose your onboarding style

When a new user lands on `line.fish.audio`, they pick a conversational setup path (phone or browser):

```text
Welcome to Fish Line — Get your personal AI phone line in ~2 minutes.

  [ 📞 Call my phone ]        (Recommended — enter your phone #, pick up in 5s)
  [ 🌐 Talk in the browser ]  (Best voice clone quality — uses your mic directly)
  [ 📱 Call the setup line ]  (Optional when ONBOARDING_DIAL_IN_E164 is set — 6-digit pairing code)
```

### How each voice mode runs

| Mode | Fish API Call | How user audio is captured | Best for |
| --- | --- | --- | --- |
| **AI Calls User** | `POST /v1/agent/phone-calls` from the shared setup number (`ONBOARDING_FROM_NUMBER_ID`, or auto-provisioned line) to user's mobile | Fish records `role: "user"` track separately | Instant "wow" moment on real phone |
| **Web Dial-In** | `POST /v1/agent/sessions` -> browser joins LiveKit WebRTC room | Fish records `role: "user"` track in wideband (24k–48kHz) | Highest-fidelity voice clone & zero phone charge |
| **User Calls AI** | User dials Fish Line's shared onboarding DID; `conversation_init` matches caller phone (or 6-digit code) | Fish records `role: "user"` track separately | Users who prefer initiating the call |
| **Manual (API/CLI)** | `POST /api/v1/onboarding/voice/upload` (not shown in the web voice setup screen) | Direct uploaded WAV/MP3/M4A | Scripted / CLI voice uploads |

---

## 2. Inside the onboarding call

The `fish-line-onboarding` agent keeps the call warm, playful, and structured (~90–120 seconds total, with `phone_line` background ambience enabled so pauses never feel like dead air):

1. **Greeting & identity**:
   - *"Hey! Welcome to Fish Line. I can get your personal AI phone line set up in about two minutes — first, what name should I call you?"*
   - On outbound phone onboarding (`ai_calls_user`), the agent waits for the caller to speak first (`first_message_start: "wait_for_caller"`, 3s fallback) so the opener is never missed while lifting the handset.
2. **Optional mid-call US phone number selection (skipped if the user already owns a number)**:
   - The server injects `has_phone_number`, `existing_phone_number`, and `caller_area_code` as dynamic variables.
   - When `has_phone_number` is `false` (for example, dialing from the shared `ONBOARDING_FROM_NUMBER_ID` setup line), the agent offers to claim a personal US Fish Line number right on the call — proposing the caller's own `caller_area_code` first, another US city/area code, or skipping to pick one on the website later. Choosing an area invokes `claim_phone_number` (`POST /webhooks/fish/onboarding-number-tool`), which provisions and binds the number to the user's inbound agent immediately.
   - When `has_phone_number` is `true`, the agent skips number/area-code selection completely.
3. **Explicit voice-clone consent & guided mock roleplay (>= 20s voiced speech)**:
   - Instead of asking the caller to monologue for 20 seconds on the spot, the agent explains it can run a quick **mock food ordering call** and asks directly *"Is it okay if I clone your voice from this call?"*, saving name + consent via `save_onboarding_profile` before entering character as "Harbor Kitchen" (3–5 short open-ended questions one at a time).
   - If the caller gives brief answers and hasn't yet reached ~20 seconds of voiced speech (~65+ spoken words across the entire call), the agent bridges warmly into Scenario 2 (**mock flight booking** with "Pacific Air"), with a short hotel/dinner reservation backup if still needed.
4. **Polite wrap-up**:
   - Once ~20+ seconds of voiced speech is captured, the agent drops out of character warmly, summarizes what's ready (cloned voice + preview calls in ~1 minute, plus any claimed phone number), and always asks *"Is there anything else I can help you with before we wrap up?"* — waiting for the caller's response before invoking `hang_up_call`.
5. **Live UI sync & session resumption**:
   - As `save_onboarding_profile` and `claim_phone_number` fire, `crates/core` pushes SSE updates to the web UI. Navigating away and returning to `/app/voice` (or refreshing) calls `GET /api/v1/onboarding/latest` to resume active, cloning-in-progress, awaiting-preview, or recently failed sessions so users never lose track of cloning status.

> **Audio quality note**: PSTN phone calls are 8kHz narrowband, whereas Web Dial-In is wideband. We always pass `enhance_audio_quality: true` to Fish `POST /model` so phone-captured clones still sound crisp, and we offer a one-click *"Upgrade voice quality with browser mic"* option later in Settings if the user originally onboarded over PSTN.

---

## 3. Automated voice cloning pipeline (default recommended)

Triggered automatically when `post_call` arrives for an onboarding session where `voice_clone_consent = true`:

```mermaid
sequenceDiagram
  participant Fish as Fish Agent Platform
  participant Srv as crates/server
  participant Model as Fish Audio API (/model & /v1/tts)
  participant Web as apps/web (SSE)

  Fish->>Srv: POST /webhooks/fish/post-call (session_id)
  Srv->>Fish: GET /v1/agent/sessions/{session_id}/recording
  Note over Srv: Poll briefly until recording.status == "complete"
  Srv->>Srv: Pick track where role == "user", decode to 24kHz mono WAV, compact pauses to 350ms (<= 35s)
  Srv->>Model: POST /model (type=tts, train_mode=fast, visibility=private, enhance_audio_quality=true)
  Model-->>Srv: { _id: "voice_xyz" }
  Srv->>Srv: Save users.default_voice_id = "voice_xyz", voice_clone_enabled = true
  Srv->>Model: POST /v1/tts (generate 30s EN & ES dual-voice mock calls)
  Model-->>Srv: Audio segments -> stitch & cache 30s sample_en.mp3 + sample_es.mp3
  Srv-->>Web: SSE event: onboarding.voice_ready { voice_id, sample_en_url, sample_es_url }
```

- **Default policy**: Once `voice_id` is ready, **`use_cloned_voice = true` is the default recommended setting** for outbound calls. The UI shows a subtle toggle (`Using your voice [Switch to assistant voice]`) on every call launch and in Settings.

---

## 4. 30-second dual-voice mock call preview (`EN` + `ES`)

Right after cloning completes (~3–5 seconds), the user sees an interactive **30s Mock Call Player** showing **their own cloned voice talking with another AI voice** (no waiting for a real business call, 100% deterministic naturalness):

- **Scenario options** (personalized with the user's real name):
  - **Restaurant Booking** (~30s, 6–8 short natural turns with filler words, pauses, and a slight overlap)
  - **Order Cancellation** (~30s, asking to cancel an order and confirm refund)
- **Language switcher `[English | Español]`**:
  - **EN**: User's cloned `voice_id` + consistent assistant receptionist voice (`s3-pro`).
  - **ES**: Same cloned `voice_id` speaking natural Spanish + consistent receptionist voice (`s3-pro`) — instant "magic moment" showing bilingual capability.
- **Audio stitching in `crates/server`**:
  - Synthesize each turn via `POST /v1/tts` (parallel requests -> <3s total wall time).
  - Concatenate PCM/MP3 turns with 120–250ms natural turn-taking gaps (and subtle 80ms overlap on short acknowledgments like *"Yeah, sure"*), mixed with low-volume `phone_line` ambience (-26 dBFS).

---

## 5. Live self-test: "Try my voice right now" (Phone + Web Dial-In)

Right below the 30s player, give the user **two live interactive test buttons** using their brand-new cloned `voice_id` (both powered by Fish Agent Platform):

1. **📞 Call my phone with my voice** (`POST /api/v1/onboarding/test-call/phone`)
   - Calls `POST /v1/agent/phone-calls` to `user.personal_phone_e164` with `overrides.voice_id = user.default_voice_id`.
   - The user picks up their own cell phone and hears **their own voice** greet them live—and can roleplay as a restaurant host or customer service rep to test interruptions, turn-taking, and naturalness!
2. **🌐 Web Dial-In with my voice** (`POST /api/v1/onboarding/test-call/web`)
   - Calls `POST /v1/agent/sessions` with `overrides.voice_id = user.default_voice_id`.
   - Returns `{ livekit_url, token }` so the browser opens a live WebRTC call with their own cloned voice immediately—no carrier delay, works even without entering a phone number yet, and supports testing both `en` and `es` on `fish_tts` (`s3-pro`)!

---

## 6. Phase 1 Profile setup (no Memory yet)

Profile stays clean, structured, and directly usable for US identity verification:

| Group | Fields | Example |
| --- | --- | --- |
| **Identity** | `full_name`, `preferred_name`, `dob`, `ssn_last4` | `Alex Chen`, `Alex`, `1994-05-12`, `4829` |
| **Contact & Billing** | `address`, `city`, `state`, `zip_code`, `email`, `callback_phone` | `548 Market St, San Francisco, CA 94104` |
| **Preferences** | `preferred_language` (`en` \| `es`), `default_voice_mode` (`clone` \| `assistant`) | `en`, `clone` |
| **Custom Accounts** | Arbitrary `accounts` K/V map | `delta_skymiles: "9912345678"`, `xfinity_pin: "4421"`, `insurance_id: "UHC-8821"` |

All fields are optional and editable anytime in `apps/web` or via `fish-line profile set ...`. Freeform long-term Memory is intentionally deferred to Phase 2.

# Fish Line: CLI & Agent Skill (`fish-line`)

## 1. Command reference

All commands emit clean JSON to stdout when `--json` is passed (or when stdout is non-TTY, so coding agents always get structured output). Human-readable logs go to stderr.

### Authentication & Identity
```bash
fish-line login                         # Browser OAuth device flow; saves token to ~/.config/fish-line/credentials.json
fish-line whoami                        # Print user, active US number, cloned voice_id, server connection
```

### Onboarding & Live Self-Test
```bash
fish-line onboard --call-me +14155550199 # Have Fish Line AI call your mobile (auto-buys a US number if you have none)
fish-line onboard --web                  # Open Web Dial-In onboarding in browser
fish-line test-call --phone              # Have your cloned voice call your mobile (auto-buys a US number if you have none)
fish-line test-call --web [--lang es]    # Open Web Dial-In live test with your cloned voice
```

### Profile (Phase 1 — no Memory)
```bash
fish-line profile show
fish-line profile set name="Alex Chen" dob=1994-05-12 ssn_last4=4829 zip=94104
fish-line profile set account.delta_skymiles=9912345678
fish-line profile unset account.delta_skymiles
```

### Phone Numbers
```bash
fish-line numbers search --area 415      # Search available US local numbers
fish-line numbers buy +14155550123       # Purchase and bind to your inbound receptionist
fish-line numbers list
fish-line numbers release <number_id>
```

### Outbound Calls & Interactive Supervision (Mode A)
```bash
# 1. Start an autonomous outbound call (uses cloned voice + Profile by default)
fish-line call +18005550142 \
  --brief /tmp/rebook-flight.md \
  --lang en
# Opt-outs: --assistant-voice | --no-profile

# 2. Wait for the next call event over WSS (default 45s slice to stay inside agent tool timeouts)
fish-line wait <call_id> --timeout 45

# 3. Respond to a mid-call `consult` request
fish-line reply <request_id> "Accept Sunday 12pm for free; do not pay $180."
fish-line reply <request_id> --transfer-to-owner
fish-line reply <request_id> --hangup

# 4. End an active call early
fish-line end <call_id>
```

### Unattended Background Listener (Mode B)
```bash
# Keep an outbound WSS connection alive when no interactive session is waiting.
# Spawns headless Claude Code with read-only tools by default when a call asks a question.
fish-line listen --exec "claude -p --resume {call_id}"
```

### Inbound Context & Call History
```bash
fish-line context set --dnd false --vip "+14155550111:Mom" --note "In meetings until 3pm"
fish-line history --limit 20
fish-line transcript <call_id>
fish-line recording <call_id>            # Prints signed download URLs for agent & user tracks
```

---

## 2. `fish-line wait` JSON outputs & exit codes

| Exit code | Event JSON (`event`) | Meaning |
| --- | --- | --- |
| `0` | `consult` | Counterparty asked something needing your brain. Includes `request_id`, `question`, `context`, `transcript_tail`. Run `fish-line reply <request_id> ...`, then call `wait` again. |
| `0` | `ended` | Call finished. Includes `status`, `duration_ms`, `summary`, `transcript`. Done! |
| `0` | `still_running` | 45s wait window elapsed cleanly with no escalation. Includes `elapsed_s` and `transcript_tail`. Call `fish-line wait` again. |
| `1` | `error` | Auth failure, invalid ID, or call failed to dial (`dial_failed`, `busy`, `no_answer`). |

---

## 3. Claude Code `SKILL.md` (ready to install)

Drop this short skill into `~/.claude/skills/fish-line/SKILL.md` (or ship it via `fish-line skill install`):

```markdown
---
name: fish-line
description: Make real US phone calls (EN/ES) on the user's behalf via Fish Line (`fish-line` CLI), compiling a thorough call brief first and answering mid-call escalations live.
---

# Fish Line Skill

Use `fish-line` whenever the user asks you to make a phone call (book a restaurant, rebook a flight, cancel a subscription, call a clinic/business, check quotes) or check their call history.

## Workflow for placing an outbound call

1. **Gather context first**: check the user's profile (`fish-line profile show`) and any relevant local files, calendar, or emails (confirmation numbers, preferred slots, target phone number).
2. **Write a structured Call Brief** to a temp file (e.g. `/tmp/fish-line-brief-<slug>.md`, ~1,000–3,000 words as needed) covering:
   - Primary goal and required confirmation details to collect
   - Opening line and tone (natural, concise phone speech)
   - Decision tree & fallbacks (alternative times, fee limits, voicemail rule)
   - IVR/hold guidance (use `_press_keys` for menus, `_skip_turn` for hold music)
   - Exact escalation triggers (when to call `consult_personal_brain` vs decide autonomously)
3. **Confirm with the user before dialing** if the call involves money, cancellations, or non-trivial commitments (show target number, language, cloned vs assistant voice, and a 3-bullet summary of the brief).
4. **Dial**: run `fish-line call <E164> --brief <path> [--lang en|es]`. Record `call_id`.
5. **Supervise until completion**:
   - Loop `fish-line wait <call_id> --timeout 45`.
   - If `event == "still_running"`: briefly note progress if helpful and call `fish-line wait` again.
   - If `event == "consult"`: look up the answer using your available tools, or ask the user directly if it needs their decision. Send the answer with `fish-line reply <request_id> "<clear spoken instruction>"` (or `--transfer-to-owner`), then resume `fish-line wait`.
   - If `event == "ended"`: summarize the outcome, confirmation numbers, and any follow-ups for the user.
```

---

## 4. Pragmatic safety defaults for `fish-line listen`

- Keep interactive mode (`call` / `wait` / `reply`) completely unencumbered — the user's own Claude Code session already enforces normal tool permissions.
- For unattended `fish-line listen --exec ...`:
  - Wrap the counterparty's question in `<caller_question>...</caller_question>` before passing it to the handler.
  - Default handler runs `claude -p` without `--dangerously-skip-permissions` (read-only allowlist unless the user explicitly overrides it).
  - Do not build heavy prompt-injection classifiers or multi-stage guard LLMs.

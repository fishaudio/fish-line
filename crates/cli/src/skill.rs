use anyhow::Context;
use std::path::PathBuf;

pub const CLAUDE_SKILL_MD: &str = r#"---
name: fish-line
description: Make real US phone calls (EN/ES) on the user's behalf via Fish Line (`fish-line` CLI), compiling a thorough call brief first and answering mid-call escalations live.
---

# Fish Line Skill

Use `fish-line` whenever the user asks you to make a phone call (book a restaurant, rebook a flight, cancel a subscription, call a clinic/business, check quotes) or check their call history.

## Workflow for placing an outbound call

1. **Gather context first**: check the user's profile (`fish-line profile show --json`) and any relevant local files, calendar, or emails (confirmation numbers, preferred slots, target phone number).
2. **Write a structured Call Brief** to a temp file (e.g. `/tmp/fish-line-brief-<slug>.md`, ~1,000-3,000 words as needed) covering:
   - Primary goal and required confirmation details to collect
   - Opening line and tone (natural, concise phone speech)
   - Decision tree & fallbacks (alternative times, fee limits, voicemail rule)
   - IVR/hold guidance (use `_press_keys` for menus, `_skip_turn` for hold music)
   - Exact escalation triggers (when to call `consult_personal_brain` vs decide autonomously)
3. **Confirm with the user before dialing** if the call involves money, cancellations, or non-trivial commitments (show target number, language, cloned vs assistant voice, and a 3-bullet summary of the brief).
4. **Dial**: run `fish-line call <E164> --brief <path> [--lang en|es] --json`. Record `call_id`.
5. **Supervise until completion**:
   - Loop `fish-line wait <call_id> --timeout 45 --json`.
   - If `event == "still_running"`: briefly note progress if helpful and call `fish-line wait` again.
   - If `event == "consult"`: look up the answer using your available tools, or ask the user directly if it needs their decision. Send the answer with `fish-line reply <request_id> "<clear spoken instruction>"` (or `--transfer-to-owner`), then resume `fish-line wait`.
   - If `event == "ended"`: summarize the outcome, confirmation numbers, and any follow-ups for the user.
"#;

pub fn install_claude_skill() -> anyhow::Result<PathBuf> {
    let home = dirs::home_dir().context("unable to resolve home directory")?;
    let dir = home.join(".claude").join("skills").join("fish-line");
    std::fs::create_dir_all(&dir)?;
    let path = dir.join("SKILL.md");
    std::fs::write(&path, CLAUDE_SKILL_MD)?;
    Ok(path)
}

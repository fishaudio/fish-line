use crate::types::UserProfile;

/// Composes the final `overrides.system_prompt` sent to Fish Agent Platform on outbound calls.
pub fn compose_outbound_system_prompt(
    profile: Option<&UserProfile>,
    brief_markdown: &str,
) -> String {
    let mut out = String::new();
    out.push_str(
        "You are making a real phone call on behalf of the caller. Speak naturally, concisely, \
         and politely as on a live phone call. Use `_press_keys` for automated phone menus and \
         `_skip_turn` to stay silent during hold music or long menu prompts.\n\n",
    );

    if let Some(p) = profile {
        let mut lines = Vec::new();
        if let Some(name) = p.full_name.as_deref().filter(|s| !s.trim().is_empty()) {
            if let Some(pref) = p
                .preferred_name
                .as_deref()
                .filter(|s| !s.trim().is_empty() && *s != name)
            {
                lines.push(format!("- Name: {name} (preferred: {pref})"));
            } else {
                lines.push(format!("- Name: {name}"));
            }
        } else if let Some(pref) = p.preferred_name.as_deref().filter(|s| !s.trim().is_empty()) {
            lines.push(format!("- Name: {pref}"));
        }
        if let Some(dob) = p.dob.as_deref().filter(|s| !s.trim().is_empty()) {
            lines.push(format!("- DOB: {dob}"));
        }
        if let Some(ssn4) = p.ssn_last4.as_deref().filter(|s| !s.trim().is_empty()) {
            lines.push(format!("- SSN last 4: {ssn4}"));
        }

        let addr_parts: Vec<&str> = [
            p.address.as_deref(),
            p.city.as_deref(),
            p.state.as_deref(),
            p.zip_code.as_deref(),
        ]
        .into_iter()
        .flatten()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .collect();
        if !addr_parts.is_empty() {
            lines.push(format!("- Address: {}", addr_parts.join(", ")));
        }
        if let Some(email) = p.email.as_deref().filter(|s| !s.trim().is_empty()) {
            lines.push(format!("- Email: {email}"));
        }
        if let Some(phone) = p.callback_phone.as_deref().filter(|s| !s.trim().is_empty()) {
            lines.push(format!("- Callback phone: {phone}"));
        }
        if !p.accounts.is_empty() {
            let pairs: Vec<String> = p.accounts.iter().map(|(k, v)| format!("{k}={v}")).collect();
            lines.push(format!("- Accounts: {}", pairs.join(", ")));
        }

        if !lines.is_empty() {
            out.push_str(
                "## Caller Profile (share only when needed or asked to verify identity)\n",
            );
            for line in lines {
                out.push_str(&line);
                out.push('\n');
            }
            out.push('\n');
        }
    }

    out.push_str(
        "## Mid-Call Escalation\n\
         If the other party asks for information not listed above or requires a decision outside \
         your brief, call `consult_personal_brain` with a concise question and keep the \
         conversation polite while waiting.\n\n\
         ## Call Brief\n",
    );
    out.push_str(brief_markdown.trim());
    out.push('\n');
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    #[test]
    fn injects_profile_fields_and_brief() {
        let profile = UserProfile {
            full_name: Some("Alex Chen".into()),
            preferred_name: Some("Alex".into()),
            dob: Some("1994-05-12".into()),
            ssn_last4: Some("4829".into()),
            zip_code: Some("94104".into()),
            accounts: BTreeMap::from([("delta".into(), "991234".into())]),
            ..Default::default()
        };
        let prompt = compose_outbound_system_prompt(Some(&profile), "Book dinner for 2 at 7pm.");
        assert!(prompt.contains("Alex Chen (preferred: Alex)"));
        assert!(prompt.contains("DOB: 1994-05-12"));
        assert!(prompt.contains("SSN last 4: 4829"));
        assert!(prompt.contains("delta=991234"));
        assert!(prompt.contains("consult_personal_brain"));
        assert!(prompt.contains("Book dinner for 2 at 7pm."));
    }

    #[test]
    fn omits_profile_section_when_none() {
        let prompt = compose_outbound_system_prompt(None, "Ask opening hours.");
        assert!(!prompt.contains("## Caller Profile"));
        assert!(prompt.contains("Ask opening hours."));
    }
}

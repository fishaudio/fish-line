-- Additional onboarding session metadata for 4-mode onboarding, pairing codes, and diagnostics.

ALTER TABLE onboarding_sessions
  ADD COLUMN IF NOT EXISTS caller_phone_e164 TEXT,
  ADD COLUMN IF NOT EXISTS language TEXT NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS error_message TEXT;

CREATE INDEX IF NOT EXISTS idx_onboarding_fish_session
  ON onboarding_sessions(fish_session_id)
  WHERE fish_session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_onboarding_pairing_code
  ON onboarding_sessions(pairing_code)
  WHERE pairing_code IS NOT NULL;

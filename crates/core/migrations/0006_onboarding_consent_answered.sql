-- Track whether the user explicitly answered voice-clone consent (yes or no) during onboarding,
-- so early hang-ups before `save_onboarding_profile` runs are not misclassified as an opt-out.

ALTER TABLE onboarding_sessions
  ADD COLUMN IF NOT EXISTS voice_clone_consent_answered BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE onboarding_sessions
SET voice_clone_consent_answered = TRUE
WHERE voice_clone_consent = TRUE;

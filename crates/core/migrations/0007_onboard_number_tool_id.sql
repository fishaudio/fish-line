-- Dedicated Fish webhook tool ID for mid-call phone number claiming during voice onboarding.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS fish_onboard_number_tool_id TEXT;

-- Persist Fish webhook tool IDs incrementally so agent provisioning is idempotent
-- under concurrent requests and partial failures.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS fish_consult_tool_id TEXT,
  ADD COLUMN IF NOT EXISTS fish_onboard_tool_id TEXT;

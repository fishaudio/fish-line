-- Initial Phase 1 schema for Fish Line (PostgreSQL).

CREATE TABLE IF NOT EXISTS users (
  id                     TEXT PRIMARY KEY,
  fish_user_id           TEXT NOT NULL UNIQUE,
  email                  TEXT NOT NULL,
  display_name           TEXT,
  personal_phone_e164    TEXT,
  default_voice_id       TEXT,
  voice_clone_enabled    BOOLEAN NOT NULL DEFAULT TRUE,
  onboarding_status      TEXT NOT NULL DEFAULT 'pending',
  fish_inbound_agent_id  TEXT,
  fish_outbound_agent_id TEXT,
  fish_onboard_agent_id  TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id                TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  encrypted_payload      BYTEA NOT NULL,
  nonce                  BYTEA NOT NULL,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS phone_numbers (
  id                     TEXT PRIMARY KEY,
  user_id                TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fish_phone_number_id   TEXT NOT NULL UNIQUE,
  e164                   TEXT NOT NULL UNIQUE,
  country_code           TEXT NOT NULL DEFAULT 'US',
  area_code              TEXT,
  label                  TEXT,
  status                 TEXT NOT NULL DEFAULT 'active',
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS onboarding_sessions (
  id                     TEXT PRIMARY KEY,
  user_id                TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode                   TEXT NOT NULL,
  fish_session_id        TEXT,
  pairing_code           TEXT,
  voice_clone_consent    BOOLEAN NOT NULL DEFAULT FALSE,
  voice_clone_status     TEXT NOT NULL DEFAULT 'none',
  sample_en_key          TEXT,
  sample_es_key          TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS calls (
  id                     TEXT PRIMARY KEY,
  user_id                TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  phone_number_id        TEXT REFERENCES phone_numbers(id),
  fish_session_id        TEXT UNIQUE,
  direction              TEXT NOT NULL,
  purpose                TEXT NOT NULL,
  counterparty_e164      TEXT,
  language               TEXT NOT NULL DEFAULT 'en',
  used_cloned_voice      BOOLEAN NOT NULL DEFAULT FALSE,
  brief_markdown         TEXT,
  status                 TEXT NOT NULL DEFAULT 'queued',
  summary                TEXT,
  transcript_json        JSONB,
  analysis_json          JSONB,
  duration_ms            BIGINT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at               TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_calls_user_created ON calls(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS consult_requests (
  id                     TEXT PRIMARY KEY,
  call_id                TEXT NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
  question               TEXT NOT NULL,
  context                TEXT,
  transcript_tail_json   JSONB,
  routed_to              TEXT,
  reply_action           TEXT,
  reply_text             TEXT,
  status                 TEXT NOT NULL DEFAULT 'pending',
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at            TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS inbound_context (
  user_id                TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  dnd_enabled            BOOLEAN NOT NULL DEFAULT FALSE,
  vip_contacts_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
  custom_greeting_note   TEXT,
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cli_tokens (
  id                     TEXT PRIMARY KEY,
  user_id                TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash             TEXT NOT NULL UNIQUE,
  label                  TEXT,
  last_used_at           TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS device_codes (
  device_code            TEXT PRIMARY KEY,
  user_code              TEXT NOT NULL UNIQUE,
  status                 TEXT NOT NULL DEFAULT 'pending',
  approved_user_id       TEXT REFERENCES users(id) ON DELETE CASCADE,
  issued_token           TEXT,
  expires_at             TIMESTAMPTZ NOT NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS web_sessions (
  id                     TEXT PRIMARY KEY,
  user_id                TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash             TEXT NOT NULL UNIQUE,
  expires_at             TIMESTAMPTZ NOT NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Never store plaintext CLI bearer tokens in device_codes; tokens are minted once
-- on atomic claim during device/poll and stored hashed in cli_tokens.
ALTER TABLE device_codes DROP COLUMN IF EXISTS issued_token;

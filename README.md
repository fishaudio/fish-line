# Fish Line

A personal AI phone line in your own voice, built on [Fish Agent Platform](https://fish.audio) (`s3-pro` + Live 3, US English + Spanish).

- **Voice-first onboarding & instant voice clone**: Have AI call you, dial in by phone, or talk in the browser (LiveKit WebRTC) to clone your voice and preview a 30s EN/ES mock call.
- **Dedicated US phone number**: Screen inbound calls and warm-transfer important callers to your personal mobile.
- **Autonomous outbound calls**: Dispatch calls from the web UI or CLI with your encrypted caller profile (name, DOB, SSN last 4, address, account numbers) and cloned voice.
- **Real-time Claude Code / terminal bridge**: When a call hits an unexpected question, `fish-line` streams the escalation over an outbound WebSocket directly to your local terminal or coding agent — no public IP required.

## Quickstart (Self-Host)

New Fish Audio developer accounts include **$5 in free credit**, enough to run onboarding, voice cloning, previews, and live calls for free.

### 1. Deploy the server

> **Recommended region**: Deploy on **GCP `us-west1`** or **AWS `us-west-2`** (US West is closest to the Fish Agent Platform cluster for lowest webhook and WebSocket latency).

```bash
cp .env.example .env
# Set FISH_API_KEY from https://fish.audio and generate secrets with `openssl rand -hex 32`
docker compose up -d --build
```

Behind NAT or testing locally? Add the optional Cloudflare Tunnel profile so Fish can reach your webhooks:

```bash
docker compose --profile tunnel up -d
```

Prebuilt multi-arch images (`linux/amd64`, `linux/arm64`) are published to `ghcr.io/fishaudio/fish-line-server` (`:latest` on releases, `:edge` on `main`).

### 2. Open the web UI (or run in single-port dev mode)

`fish-line-server` serves both the API and the compiled Web UI on a single port (`http://localhost:8787`, bundled into `/app/web` in the Docker image — no Node or Vite runtime required in production).

For local frontend development with Vite HMR on the same single port, run Vite and pass `WEB_DEV_PROXY_URL`:

```bash
pnpm install && pnpm dev:web
WEB_DEV_PROXY_URL=http://127.0.0.1:5173 FISH_LINE_ALLOW_INSECURE_DEV=1 cargo run -p fish-line-server
```

If you expose your instance behind a reverse proxy or tunnel (for example `https://example.com` or `https://example.com/api`), set `FISH_LINE_ENDPOINT_URL` once for both the server and CLI.

### 3. Install the `fish-line` CLI

```bash
curl -fsSL https://raw.githubusercontent.com/fishaudio/fish-line/main/scripts/install.sh | sh
```

Or download a binary from [GitHub Releases](https://github.com/fishaudio/fish-line/releases), or build from source (`cargo build --release -p fish-line-cli`).

```bash
export FISH_LINE_ENDPOINT_URL=https://<your-endpoint>   # e.g. https://example.com or https://example.com/api
fish-line login --token "$FISH_LINE_ADMIN_TOKEN"
fish-line numbers search --area 415
fish-line numbers buy +14155550101
fish-line onboard --call-me +14155550199   # or --upload voice.wav
fish-line call +18005550199 --brief brief.md
fish-line listen --exec "claude -p"        # answer mid-call consults from your terminal
```

Install the Claude Code skill:

```bash
fish-line skill install
```

## Repository layout

```text
apps/web/           Thin self-host Vite + React 19 launcher (bundled into fish-line-server)
packages/           Shared frontend packages: `web-ui` (`@fish-line/web-ui` + modular i18n), `fish-design`, `fish-design-tokens`
crates/protocol/    Shared REST DTOs, WSS frames, Profile schema
crates/core/        Reusable Axum router, Fish API client, migrations, extension traits
crates/server/      Self-host single-port server binary (API + static Web UI + dev proxy)
crates/cli/         `fish-line` static CLI binary
docs/               Technical docs (architecture, onboarding, protocol, cli)
```

## Documentation

- [Architecture](docs/architecture.md) — system boundaries, Fish API mapping, extension traits, schema
- [Onboarding & Voice Clone](docs/onboarding.md) — 4-mode onboarding, auto cloning, 30s EN/ES previews, live self-test
- [Wire Protocol](docs/protocol.md) — REST endpoints, Fish webhooks, CLI WebSocket protocol
- [CLI Reference](docs/cli.md) — `fish-line` commands and Claude Code integration

## License

Apache-2.0

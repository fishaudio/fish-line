# `@fish-line/web`

The open-source self-host Fish Line web launcher: watch calls live, answer your agent's mid-call questions, review transcripts and recordings, and manage your voice, numbers, inbound screening, and profile vault.

Vite + React 19 + TypeScript, composed from the shared [`@fish-line/web-ui`](../../packages/web-ui) package and the Fish Audio design system (`@fishaudio/design` and `@fishaudio/design-tokens` in [`packages/`](../../packages)). In production, `pnpm build:web` compiles static assets into `apps/web/dist` and `fish-line-server` serves both the API and the compiled UI on a single port (`WEB_DIST_DIR`, zero Node/Vite runtime needed).

```bash
pnpm install
pnpm dev:web          # http://localhost:5173, proxies /api, /health, /ws to http://localhost:8787
pnpm typecheck:web
pnpm test:web
pnpm build:web        # apps/web/dist
```

Set `VITE_FISH_LINE_ENDPOINT_URL` (or `VITE_API_BASE_URL`) only if you deploy the compiled static bundle on a separate origin from `fish-line-server` (supports both root origins and `/api` subpaths). Leave both unset for single-port same-origin hosting.

## Routes

| Path | What it is |
| --- | --- |
| `/` | Self-hosted admin token sign-in screen (with the free $5 Fish Audio developer credit callout); redirects straight to `/app` once signed in. |
| `/app`, `/app/calls`, `/app/calls/:id`, `/app/calls/new` | Your calls, live monitoring, read-only listen-in, and mid-call questions. |
| `/app/voice`, `/app/numbers`, `/app/screening`, `/app/profile` | Voice setup, phone numbers, inbound screening, and encrypted profile vault. |
| `/device?code=...` | Approve a `fish-line login` from the terminal. |

Someone who is not signed in sees the admin token sign-in screen in place on any `/app` page and on `/device`, and returns to that page afterwards.

## Demo preview

`@fish-line/web-ui` ships with an in-memory demo backend and fictional `555-01xx` sample data so every screen can be explored without a live server:

```bash
pnpm dev:web:demo     # dev server with sample data
pnpm build:web:demo   # static, self-contained preview in apps/web/dist-demo
```

`dist-demo` uses relative asset URLs and keeps the route in the URL fragment (`index.html#/app/calls`). Add `?signedout=1` to preview the self-hosted admin token sign-in screen and `&theme=dark` to start in Dark mode.

## Layout

```text
apps/web/src/
├── app/SelfHostApp.tsx   Thin open-source self-host router and auth gate
├── index.css             Imports @fish-line/web-ui/styles/index.css
└── main.tsx              Mounts I18nextProvider, QueryClientProvider, and SelfHostApp

packages/web-ui/src/
├── app/                  Shared AppShell, SignedIn (with renderPage override hook), routes
├── components/           Shared building blocks on top of @fishaudio/design
├── i18n/                 Modular i18next setup and per-domain JSON bundles (messages/<locale>/<module>.json)
├── pages/                Screens: calls, voice, numbers, screening, profile, auth (LoginPage, DevicePage)
├── lib/                  API client, transport, queries, router, formatting, live audio
└── demo/                 In-memory backend and fictional sample data
```

Light is the default theme; Dark is the `semantic-v2` `.dark` class on the root element. Colours, type, and spacing come from `@fishaudio/design-tokens`: no raw hex values, no `dark:` variants.

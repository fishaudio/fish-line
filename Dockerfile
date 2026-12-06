# Multi-stage single-port self-host image for `fish-line-server` (API + compiled Web UI).
FROM node:24-slim AS web-builder

WORKDIR /web
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages ./packages
COPY apps/web ./apps/web
RUN pnpm install --frozen-lockfile && pnpm build:web

FROM rust:1-bookworm AS rust-builder

WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY crates ./crates

RUN cargo build --release --locked --bin fish-line-server

FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=rust-builder /app/target/release/fish-line-server /usr/local/bin/fish-line-server
COPY --from=web-builder /web/apps/web/dist /app/web

ENV BIND_ADDR=0.0.0.0:8787
ENV DATA_DIR=/data
ENV WEB_DIST_DIR=/app/web
VOLUME ["/data"]
EXPOSE 8787

ENTRYPOINT ["/usr/local/bin/fish-line-server"]

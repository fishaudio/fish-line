# `fish-line-server`

Self-host server binary (`axum` + `tokio` + PostgreSQL) wiring `fish-line-core` with local defaults (`LocalAuthProvider`, `StaticApiKeyProvider`, `InMemoryConsultBus`, `LocalFsStorage`, `NoopQuotaGuard`).

See [docs/architecture.md](../../docs/architecture.md).

use crate::error::AppResult;
use sqlx::{PgPool, postgres::PgPoolOptions};

#[derive(Clone)]
pub struct Db {
    pool: PgPool,
}

impl Db {
    pub async fn connect(database_url: &str) -> AppResult<Self> {
        let pool = PgPoolOptions::new()
            .max_connections(16)
            .connect(database_url)
            .await
            .map_err(|e| anyhow::anyhow!("failed to connect postgres: {e}"))?;

        let db = Self { pool };
        db.migrate().await?;
        Ok(db)
    }

    pub fn from_pool(pool: PgPool) -> Self {
        Self { pool }
    }

    pub async fn migrate(&self) -> AppResult<()> {
        sqlx::migrate!("./migrations")
            .run(&self.pool)
            .await
            .map_err(|e| anyhow::anyhow!("postgres migration failed: {e}"))?;
        Ok(())
    }

    pub fn pool(&self) -> &PgPool {
        &self.pool
    }
}

#[cfg(test)]
pub(crate) mod test_support {
    use super::*;
    use postgresql_embedded::PostgreSQL;
    use std::path::PathBuf;
    use std::sync::OnceLock;
    use tokio::sync::OnceCell;
    use uuid::Uuid;

    struct SharedPg {
        _embedded: Option<PostgreSQL>,
        base_url: String,
    }

    static SHARED_PG: OnceCell<SharedPg> = OnceCell::const_new();
    static CLEANUP_INFO: OnceLock<(PathBuf, PathBuf)> = OnceLock::new();

    extern "C" fn stop_embedded_pg_at_exit() {
        if let Some((pg_ctl, data_dir)) = CLEANUP_INFO.get() {
            let _ = std::process::Command::new(pg_ctl)
                .arg("-D")
                .arg(data_dir)
                .arg("-m")
                .arg("fast")
                .arg("stop")
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .status();
            let _ = std::fs::remove_dir_all(data_dir);
        }
    }

    unsafe extern "C" {
        fn atexit(cb: extern "C" fn()) -> std::ffi::c_int;
    }

    async fn shared_pg() -> &'static SharedPg {
        SHARED_PG
            .get_or_init(|| async {
                if let Ok(url) = std::env::var("TEST_DATABASE_URL")
                    && !url.trim().is_empty()
                {
                    return SharedPg {
                        _embedded: None,
                        base_url: url,
                    };
                }
                let settings = postgresql_embedded::Settings {
                    version: postgresql_embedded::VersionReq::parse("~17.4")
                        .expect("valid pg version req"),
                    ..Default::default()
                };
                let mut pg = PostgreSQL::new(settings);
                pg.setup().await.expect("setup embedded postgres");
                // Some prebuilt embedded PG archives strip timezone hardlinks (`UTC` -> `GMT+0`).
                let tz_dir = pg.settings().installation_dir.join("share/timezone");
                let utc_file = tz_dir.join("UTC");
                let gmt0_file = tz_dir.join("GMT+0");
                if !utc_file.exists() && gmt0_file.exists() {
                    let _ = std::fs::copy(&gmt0_file, &utc_file);
                }
                pg.start().await.expect("start embedded postgres");
                let pg_ctl = pg.settings().installation_dir.join("bin/pg_ctl");
                let data_dir = pg.settings().data_dir.clone();
                if CLEANUP_INFO.set((pg_ctl, data_dir)).is_ok() {
                    unsafe {
                        atexit(stop_embedded_pg_at_exit);
                    }
                }
                let base_url = pg.settings().url("postgres");
                SharedPg {
                    _embedded: Some(pg),
                    base_url,
                }
            })
            .await
    }

    /// Creates an isolated database inside the shared Postgres instance and runs all migrations.
    pub async fn isolated_test_db() -> Db {
        let shared = shared_pg().await;
        let admin_pool = PgPoolOptions::new()
            .max_connections(2)
            .connect(&shared.base_url)
            .await
            .expect("connect postgres admin");

        let db_name = format!("fl_test_{}", Uuid::now_v7().simple());
        sqlx::query(&format!("CREATE DATABASE \"{db_name}\""))
            .execute(&admin_pool)
            .await
            .expect("create isolated test database");

        let mut parsed =
            url::Url::parse(&shared.base_url).expect("parse postgres TEST_DATABASE_URL");
        parsed.set_path(&format!("/{db_name}"));
        Db::connect(parsed.as_str())
            .await
            .expect("connect and migrate isolated test db")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn postgres_migrations_apply_cleanly_and_idempotently() {
        let db = test_support::isolated_test_db().await;
        db.migrate().await.unwrap();

        let (count,): (i64,) = sqlx::query_as("SELECT COUNT(*) FROM users")
            .fetch_one(db.pool())
            .await
            .unwrap();
        assert_eq!(count, 0);
    }
}

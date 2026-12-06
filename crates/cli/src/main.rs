mod endpoint;
mod skill;
mod ws_client;

use endpoint::EndpointUrl;

use anyhow::{Context, bail};
use clap::{Parser, Subcommand};
use fish_line_protocol::{
    AvailablePhoneNumber, CallDetail, CallRecordingResponse, CallSummary, Capabilities,
    ConsultAction, ConsultReplyRequest, CreateCallRequest, CreateCallResponse, DevicePollRequest,
    DevicePollResponse, DeviceStartResponse, HealthResponse, InboundContext, Language, MeResponse,
    OnboardingMode, OnboardingStartRequest, OnboardingStartResponse, PhoneNumber,
    PurchaseNumberRequest, TestCallPhoneResponse, TestCallRequest, TestCallWebResponse,
    UserProfile, UserProfilePatch, VipContact, VoiceMode, VoiceUploadResponse,
};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, io::Read, path::PathBuf, time::Duration};

const DEFAULT_SERVER_URL: &str = "https://api.line.fish.audio";

#[derive(Debug, Parser)]
#[command(
    name = "fish-line",
    version,
    about = "Personal AI phone line CLI for humans and coding agents (Fish Agent Platform)"
)]
struct Cli {
    /// Fish Line endpoint URL (overrides saved default and FISH_LINE_ENDPOINT_URL)
    #[arg(
        long = "endpoint",
        alias = "server",
        env = "FISH_LINE_ENDPOINT_URL",
        global = true
    )]
    server: Option<String>,

    /// Emit machine-readable JSON on stdout
    #[arg(long, global = true)]
    json: bool,

    #[command(subcommand)]
    command: Commands,
}

#[derive(Debug, Subcommand)]
enum Commands {
    /// Check server health and deployment capabilities (self-host vs cloud)
    Status,
    /// Authenticate with a Fish Line server (OAuth device flow or --token for self-host)
    Login {
        /// Static bearer token for self-host servers (skips browser device flow)
        #[arg(long)]
        token: Option<String>,
    },
    /// Show currently authenticated user, voice clone status, and active numbers
    Whoami,
    /// View or edit your encrypted structured caller Profile (DOB, SSN last 4, address, accounts)
    Profile {
        #[command(subcommand)]
        action: ProfileAction,
    },
    /// Search, purchase, list, or release US phone numbers
    Numbers {
        #[command(subcommand)]
        action: NumbersAction,
    },
    /// Place an autonomous outbound call using a compiled Call Brief
    Call {
        /// Target phone number in E.164 format (e.g. +14155550199)
        to_e164: String,
        /// Path to Markdown Call Brief file, or `-` to read from stdin
        #[arg(long)]
        brief: String,
        /// Specific local phone_number_id to dial from (defaults to your first active number)
        #[arg(long)]
        from: Option<String>,
        /// Language: en or es (Fish TTS s3-pro)
        #[arg(long, default_value = "en")]
        lang: String,
        /// Use neutral assistant voice instead of your default cloned voice
        #[arg(long)]
        assistant_voice: bool,
        /// Force cloned voice (fails if no cloned voice exists)
        #[arg(long)]
        voice_clone: bool,
        /// Do not inject your structured Profile into the call prompt
        #[arg(long)]
        no_profile: bool,
    },
    /// Wait over WSS for the next mid-call `consult` or `ended` event on an active call
    Wait {
        call_id: String,
        /// Max wait slice in seconds before returning `still_running` (default 45s)
        #[arg(long, default_value_t = 45)]
        timeout: u64,
    },
    /// Reply to a pending mid-call `consult` request
    Reply {
        request_id: String,
        /// Spoken instruction for the phone agent
        text: Option<String>,
        /// Instruct the phone agent to warm-transfer the call to your personal mobile
        #[arg(long)]
        transfer_to_owner: bool,
        /// Instruct the phone agent to politely end the call
        #[arg(long)]
        hangup: bool,
    },
    /// End an active phone call immediately
    End { call_id: String },
    /// Run persistent outbound WSS listener for unattended calls (inbound or web-initiated)
    Listen {
        /// Shell command to answer consult requests (receives prompt on stdin & FISH_LINE_* env)
        #[arg(long, default_value = "claude -p")]
        exec: String,
    },
    /// View or update fast inbound receptionist context (DND, VIP contacts, greeting note)
    Context {
        #[command(subcommand)]
        action: ContextAction,
    },
    /// List recent inbound and outbound calls
    History {
        #[arg(long, default_value_t = 20)]
        limit: i64,
    },
    /// Show full call detail, transcript, and consult log
    Transcript { call_id: String },
    /// Fetch signed download URLs for per-speaker call recordings
    Recording { call_id: String },
    /// Run 4-mode voice onboarding or upload a local audio file for instant voice cloning
    Onboard {
        /// Have the onboarding AI call your mobile phone in E.164 format
        #[arg(long)]
        call_me: Option<String>,
        /// Start a browser Web Dial-In (LiveKit WebRTC) onboarding session
        #[arg(long)]
        web: bool,
        /// Start a user-dials-AI onboarding session and display dial-in number + pairing code
        #[arg(long)]
        dial_in: bool,
        /// Start a manual onboarding session
        #[arg(long)]
        manual: bool,
        /// Upload a local audio file (WAV/OGG/MP3) for instant voice cloning & 30s EN/ES previews
        #[arg(long)]
        upload: Option<PathBuf>,
        /// Existing onboarding session ID to attach an uploaded voice clip to
        #[arg(long)]
        onboarding_id: Option<String>,
        /// Optional phone number hint for --dial-in matching
        #[arg(long)]
        phone: Option<String>,
        /// Language: en or es
        #[arg(long, default_value = "en")]
        lang: String,
    },
    /// Run a live self-test call in your cloned voice (phone call or Web Dial-In)
    TestCall {
        /// Call your phone (optionally pass E.164 number; defaults to saved personal_phone_e164)
        #[arg(long, num_args = 0..=1, default_missing_value = "")]
        phone: Option<String>,
        /// Start a LiveKit Web Dial-In live self-test session
        #[arg(long)]
        web: bool,
        /// Language: en or es
        #[arg(long, default_value = "en")]
        lang: String,
        /// Test with the neutral assistant voice instead of your cloned voice
        #[arg(long)]
        assistant_voice: bool,
    },
    /// Install the official Claude Code SKILL.md into ~/.claude/skills/fish-line/SKILL.md
    Skill {
        #[command(subcommand)]
        action: SkillAction,
    },
}

#[derive(Debug, Subcommand)]
enum ProfileAction {
    Show,
    Set {
        #[arg(required = true)]
        pairs: Vec<String>,
    },
    Unset {
        #[arg(required = true)]
        keys: Vec<String>,
    },
}

#[derive(Debug, Subcommand)]
enum NumbersAction {
    Search {
        #[arg(long, default_value = "US")]
        country: String,
        #[arg(long)]
        area: Option<String>,
    },
    Buy {
        phone_number: String,
        #[arg(long)]
        label: Option<String>,
    },
    List,
    Release {
        number_id: String,
    },
}

#[derive(Debug, Subcommand)]
enum ContextAction {
    Show,
    Set {
        #[arg(long)]
        dnd: Option<bool>,
        /// VIP contact entry as `+14155550111:Mom` (repeatable)
        #[arg(long)]
        vip: Vec<String>,
        #[arg(long)]
        note: Option<String>,
    },
}

#[derive(Debug, Subcommand)]
enum SkillAction {
    Install,
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct CredentialsFile {
    default_server: Option<String>,
    #[serde(default)]
    servers: BTreeMap<String, String>,
}

fn credentials_path() -> anyhow::Result<PathBuf> {
    let base = dirs::config_dir().context("unable to resolve user config directory")?;
    Ok(base.join("fish-line").join("credentials.json"))
}

fn load_credentials_file() -> anyhow::Result<CredentialsFile> {
    let path = credentials_path()?;
    if !path.exists() {
        return Ok(CredentialsFile::default());
    }
    let raw = std::fs::read_to_string(&path)?;
    Ok(serde_json::from_str(&raw)?)
}

fn save_credentials_file(creds: &CredentialsFile) -> anyhow::Result<PathBuf> {
    let path = credentials_path()?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let body = serde_json::to_string_pretty(creds)?;
    std::fs::write(&path, body)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600))?;
    }
    Ok(path)
}

fn normalize_server(url: &str) -> String {
    url.trim().trim_end_matches('/').to_string()
}

/// Resolves the target server URL and returns the bearer token ONLY if it matches that exact server.
fn resolve_server_and_token(
    cli_server: Option<&str>,
    creds: &CredentialsFile,
) -> (String, Option<String>) {
    let server = cli_server
        .map(normalize_server)
        .or_else(|| creds.default_server.as_deref().map(normalize_server))
        .unwrap_or_else(|| DEFAULT_SERVER_URL.to_string());
    let token = creds.servers.get(&server).cloned();
    (server, token)
}

fn require_token<'a>(server: &str, token: &'a Option<String>) -> anyhow::Result<&'a str> {
    token.as_deref().ok_or_else(|| {
        anyhow::anyhow!("not logged in to {server}; run `fish-line --server {server} login` first")
    })
}

fn parse_lang(s: &str) -> anyhow::Result<Language> {
    match s.trim().to_lowercase().as_str() {
        "en" => Ok(Language::En),
        "es" => Ok(Language::Es),
        other => bail!("unsupported language `{other}` (use `en` or `es`)"),
    }
}

fn read_brief_arg(path: &str) -> anyhow::Result<String> {
    if path == "-" {
        let mut buf = String::new();
        std::io::stdin().read_to_string(&mut buf)?;
        Ok(buf)
    } else {
        std::fs::read_to_string(path).with_context(|| format!("failed to read brief file {path}"))
    }
}

fn parse_profile_set(pairs: &[String]) -> anyhow::Result<UserProfilePatch> {
    let mut patch = UserProfilePatch::default();
    let mut accounts: BTreeMap<String, Option<String>> = BTreeMap::new();

    for pair in pairs {
        let Some((k, v)) = pair.split_once('=') else {
            bail!("expected key=value pair, got `{pair}`");
        };
        let key = k.trim();
        let val = v.trim().to_string();
        if let Some(acct_key) = key.strip_prefix("account.") {
            if acct_key.is_empty() {
                bail!("account key cannot be empty in `{pair}`");
            }
            accounts.insert(acct_key.to_string(), Some(val));
            continue;
        }
        match key {
            "full_name" | "name" => patch.full_name = Some(Some(val)),
            "preferred_name" => patch.preferred_name = Some(Some(val)),
            "dob" => patch.dob = Some(Some(val)),
            "ssn_last4" => patch.ssn_last4 = Some(Some(val)),
            "address" => patch.address = Some(Some(val)),
            "city" => patch.city = Some(Some(val)),
            "state" => patch.state = Some(Some(val)),
            "zip_code" | "zip" => patch.zip_code = Some(Some(val)),
            "email" => patch.email = Some(Some(val)),
            "callback_phone" | "phone" => patch.callback_phone = Some(Some(val)),
            "preferred_language" | "language" | "lang" => {
                patch.preferred_language = Some(parse_lang(&val)?);
            }
            "use_cloned_voice_by_default" | "use_cloned_voice" => {
                patch.use_cloned_voice_by_default = Some(match val.to_lowercase().as_str() {
                    "true" | "1" | "yes" => true,
                    "false" | "0" | "no" => false,
                    other => bail!("expected boolean for `{key}`, got `{other}`"),
                });
            }
            other => bail!("unknown profile field `{other}` (prefix custom IDs with `account.`)"),
        }
    }

    if !accounts.is_empty() {
        patch.accounts = Some(accounts);
    }
    Ok(patch)
}

fn parse_profile_unset(keys: &[String]) -> anyhow::Result<UserProfilePatch> {
    let mut patch = UserProfilePatch::default();
    let mut accounts: BTreeMap<String, Option<String>> = BTreeMap::new();

    for raw in keys {
        let key = raw.trim();
        if let Some(acct_key) = key.strip_prefix("account.") {
            accounts.insert(acct_key.to_string(), None);
            continue;
        }
        match key {
            "full_name" | "name" => patch.full_name = Some(None),
            "preferred_name" => patch.preferred_name = Some(None),
            "dob" => patch.dob = Some(None),
            "ssn_last4" => patch.ssn_last4 = Some(None),
            "address" => patch.address = Some(None),
            "city" => patch.city = Some(None),
            "state" => patch.state = Some(None),
            "zip_code" | "zip" => patch.zip_code = Some(None),
            "email" => patch.email = Some(None),
            "callback_phone" | "phone" => patch.callback_phone = Some(None),
            other => bail!("unknown clearable profile field `{other}`"),
        }
    }

    if !accounts.is_empty() {
        patch.accounts = Some(accounts);
    }
    Ok(patch)
}

fn parse_vip_spec(raw: &str) -> anyhow::Result<VipContact> {
    let Some((phone, name)) = raw.split_once(':') else {
        bail!("VIP entry must be `<E164>:<Name>`, got `{raw}`");
    };
    Ok(VipContact {
        phone_e164: phone.trim().to_string(),
        name: name.trim().to_string(),
        notes: None,
    })
}

fn format_api_error(status: reqwest::StatusCode, body: &str) -> String {
    if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(body)
        && let Some(msg) = parsed.get("message").and_then(|v| v.as_str())
    {
        if let Some(code) = parsed.get("code").and_then(|v| v.as_str()) {
            return format!("server returned {status} ({code}): {msg}");
        }
        return format!("server returned {status}: {msg}");
    }
    let trimmed = body.trim();
    if trimmed.is_empty() {
        format!("server returned {status}")
    } else {
        format!("server returned {status}: {trimmed}")
    }
}

async fn ensure_success(resp: reqwest::Response) -> anyhow::Result<reqwest::Response> {
    if resp.status().is_success() {
        return Ok(resp);
    }
    let status = resp.status();
    let body = resp.text().await.unwrap_or_default();
    bail!("{}", format_api_error(status, &body));
}

async fn fetch_json<T: serde::de::DeserializeOwned>(resp: reqwest::Response) -> anyhow::Result<T> {
    Ok(ensure_success(resp).await?.json::<T>().await?)
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let cli = Cli::parse();
    let mut creds_file = load_credentials_file()?;
    let cli_endpoint = cli.server.clone().or_else(|| {
        std::env::var("FISH_LINE_SERVER_URL")
            .ok()
            .filter(|v| !v.trim().is_empty())
    });
    let (base, token) = resolve_server_and_token(cli_endpoint.as_deref(), &creds_file);
    let endpoint = EndpointUrl::new(&base);
    let client = reqwest::Client::new();

    match cli.command {
        Commands::Status => {
            let health_resp = client
                .get(endpoint.health_url())
                .send()
                .await
                .context("failed to reach /health")?;
            let health_resp = if health_resp.status() == reqwest::StatusCode::NOT_FOUND {
                client
                    .get(endpoint.legacy_healthz_url())
                    .send()
                    .await
                    .context("failed to reach /healthz")?
            } else {
                health_resp
            };
            let health: HealthResponse = fetch_json(health_resp).await?;
            let caps: Capabilities = fetch_json(
                client
                    .get(endpoint.api_url("/v1/capabilities"))
                    .send()
                    .await
                    .context("failed to reach /api/v1/capabilities")?,
            )
            .await?;

            if cli.json {
                println!(
                    "{}",
                    serde_json::to_string_pretty(&serde_json::json!({
                        "server": base,
                        "health": health,
                        "capabilities": caps,
                    }))?
                );
            } else {
                println!("server:       {base}");
                println!("health:       {} (v{})", health.status, health.version);
                println!("mode:         {:?}", caps.deployment_mode);
                println!("auth:         {:?}", caps.auth_mode);
                println!("onboarding #: {}", caps.has_onboarding_number);
            }
        }
        Commands::Login { token: direct_tok } => {
            let final_token = if let Some(tok) = direct_tok {
                let me: MeResponse = fetch_json(
                    client
                        .get(endpoint.api_url("/v1/me"))
                        .bearer_auth(&tok)
                        .send()
                        .await
                        .context("failed to verify token against /api/v1/me")?,
                )
                .await
                .context("server rejected token")?;
                if !cli.json {
                    eprintln!("Verified token for {}", me.user.email);
                }
                tok
            } else {
                let start: DeviceStartResponse = fetch_json(
                    client
                        .post(endpoint.api_url("/v1/auth/device/start"))
                        .header(reqwest::header::CONTENT_LENGTH, 0)
                        .send()
                        .await
                        .context("failed to start device login")?,
                )
                .await?;
                eprintln!("Open: {}", start.verification_url);
                eprintln!("Code: {}", start.user_code);
                eprintln!("Waiting for approval...");

                let interval = Duration::from_secs(start.interval_seconds.max(1));
                loop {
                    tokio::time::sleep(interval).await;
                    let poll: DevicePollResponse = fetch_json(
                        client
                            .post(endpoint.api_url("/v1/auth/device/poll"))
                            .json(&DevicePollRequest {
                                device_code: start.device_code.clone(),
                            })
                            .send()
                            .await?,
                    )
                    .await?;
                    match poll {
                        DevicePollResponse::Pending => continue,
                        DevicePollResponse::Expired => {
                            bail!("device login expired; run `fish-line login` again")
                        }
                        DevicePollResponse::Approved { token, user } => {
                            if !cli.json {
                                eprintln!("Approved as {}", user.email);
                            }
                            break token;
                        }
                    }
                }
            };

            creds_file.default_server = Some(base.clone());
            creds_file.servers.insert(base.clone(), final_token);
            let path = save_credentials_file(&creds_file)?;

            if cli.json {
                println!(
                    "{}",
                    serde_json::to_string_pretty(&serde_json::json!({
                        "status": "authenticated",
                        "server": base,
                        "credentials_path": path,
                    }))?
                );
            } else {
                println!("Logged in to {base} (saved to {})", path.display());
            }
        }
        Commands::Whoami => {
            let tok = require_token(&base, &token)?;
            let me: MeResponse = fetch_json(
                client
                    .get(endpoint.api_url("/v1/me"))
                    .bearer_auth(tok)
                    .send()
                    .await?,
            )
            .await?;
            if cli.json {
                println!("{}", serde_json::to_string_pretty(&me)?);
            } else {
                println!("server:       {base}");
                println!("user:         {} ({})", me.user.email, me.user.id);
                println!(
                    "voice clone:  {} (default={})",
                    me.user.default_voice_id.as_deref().unwrap_or("not set"),
                    me.user.voice_clone_enabled
                );
                println!("profile set:  {}", me.has_profile);
                println!("numbers:      {}", me.numbers.len());
                for n in &me.numbers {
                    println!(
                        "  - {} ({}, id={})",
                        n.e164,
                        n.label.as_deref().unwrap_or("active"),
                        n.id
                    );
                }
            }
        }
        Commands::Profile { action } => {
            let tok = require_token(&base, &token)?;
            let profile: UserProfile = match action {
                ProfileAction::Show => {
                    fetch_json(
                        client
                            .get(endpoint.api_url("/v1/profile"))
                            .bearer_auth(tok)
                            .send()
                            .await?,
                    )
                    .await?
                }
                ProfileAction::Set { pairs } => {
                    let patch = parse_profile_set(&pairs)?;
                    fetch_json(
                        client
                            .patch(endpoint.api_url("/v1/profile"))
                            .bearer_auth(tok)
                            .json(&patch)
                            .send()
                            .await?,
                    )
                    .await?
                }
                ProfileAction::Unset { keys } => {
                    let patch = parse_profile_unset(&keys)?;
                    fetch_json(
                        client
                            .patch(endpoint.api_url("/v1/profile"))
                            .bearer_auth(tok)
                            .json(&patch)
                            .send()
                            .await?,
                    )
                    .await?
                }
            };

            if cli.json {
                println!("{}", serde_json::to_string_pretty(&profile)?);
            } else {
                println!(
                    "name:         {}",
                    profile.full_name.as_deref().unwrap_or("-")
                );
                println!("dob:          {}", profile.dob.as_deref().unwrap_or("-"));
                println!(
                    "ssn_last4:    {}",
                    profile.ssn_last4.as_deref().unwrap_or("-")
                );
                println!(
                    "zip_code:     {}",
                    profile.zip_code.as_deref().unwrap_or("-")
                );
                println!("email:        {}", profile.email.as_deref().unwrap_or("-"));
                println!(
                    "callback:     {}",
                    profile.callback_phone.as_deref().unwrap_or("-")
                );
                println!("language:     {}", profile.preferred_language.as_str());
                println!("voice_clone:  {}", profile.use_cloned_voice_by_default);
                if !profile.accounts.is_empty() {
                    println!("accounts:");
                    for (k, v) in &profile.accounts {
                        println!("  - {k}: {v}");
                    }
                }
            }
        }
        Commands::Numbers { action } => {
            let tok = require_token(&base, &token)?;
            match action {
                NumbersAction::Search { country, area } => {
                    let mut req = client
                        .get(endpoint.api_url("/v1/numbers/available"))
                        .bearer_auth(tok)
                        .query(&[("country", country)]);
                    if let Some(ac) = area {
                        req = req.query(&[("area_code", ac)]);
                    }
                    let items: Vec<AvailablePhoneNumber> = fetch_json(req.send().await?).await?;
                    if cli.json {
                        println!("{}", serde_json::to_string_pretty(&items)?);
                    } else {
                        for n in &items {
                            println!(
                                "{}  ({}, {})",
                                n.e164,
                                n.locality.as_deref().unwrap_or("-"),
                                n.region.as_deref().unwrap_or("-")
                            );
                        }
                    }
                }
                NumbersAction::Buy {
                    phone_number,
                    label,
                } => {
                    let bought: PhoneNumber = fetch_json(
                        client
                            .post(endpoint.api_url("/v1/numbers"))
                            .bearer_auth(tok)
                            .json(&PurchaseNumberRequest {
                                phone_number,
                                label,
                            })
                            .send()
                            .await?,
                    )
                    .await?;
                    if cli.json {
                        println!("{}", serde_json::to_string_pretty(&bought)?);
                    } else {
                        println!("Purchased {} (id={})", bought.e164, bought.id);
                    }
                }
                NumbersAction::List => {
                    let nums: Vec<PhoneNumber> = fetch_json(
                        client
                            .get(endpoint.api_url("/v1/numbers"))
                            .bearer_auth(tok)
                            .send()
                            .await?,
                    )
                    .await?;
                    if cli.json {
                        println!("{}", serde_json::to_string_pretty(&nums)?);
                    } else if nums.is_empty() {
                        println!(
                            "No active phone numbers. Run `fish-line numbers search --area 415`."
                        );
                    } else {
                        for n in &nums {
                            println!(
                                "{}  id={}  label={}",
                                n.e164,
                                n.id,
                                n.label.as_deref().unwrap_or("-")
                            );
                        }
                    }
                }
                NumbersAction::Release { number_id } => {
                    ensure_success(
                        client
                            .delete(endpoint.api_url(&format!("/v1/numbers/{number_id}")))
                            .bearer_auth(tok)
                            .send()
                            .await?,
                    )
                    .await?;
                    if cli.json {
                        println!(r#"{{"status":"released"}}"#);
                    } else {
                        println!("Released number {number_id}");
                    }
                }
            }
        }
        Commands::Call {
            to_e164,
            brief,
            from,
            lang,
            assistant_voice,
            voice_clone,
            no_profile,
        } => {
            let tok = require_token(&base, &token)?;
            let brief_markdown = read_brief_arg(&brief)?;
            let voice_mode = if assistant_voice {
                VoiceMode::Assistant
            } else if voice_clone {
                VoiceMode::Clone
            } else {
                VoiceMode::Default
            };

            let req = CreateCallRequest {
                to_e164,
                from_number_id: from,
                brief_markdown,
                first_message: None,
                language: parse_lang(&lang)?,
                voice_mode,
                include_profile: !no_profile,
            };
            let created: CreateCallResponse = fetch_json(
                client
                    .post(endpoint.api_url("/v1/calls"))
                    .bearer_auth(tok)
                    .json(&req)
                    .send()
                    .await?,
            )
            .await?;
            if cli.json {
                println!("{}", serde_json::to_string_pretty(&created)?);
            } else {
                println!(
                    "Queued call {} (fish_session={}, cloned_voice={})",
                    created.call_id, created.fish_session_id, created.used_cloned_voice
                );
            }
        }
        Commands::Wait { call_id, timeout } => {
            let tok = require_token(&base, &token)?;
            let event = ws_client::wait_for_call_event(&base, tok, &call_id, timeout).await?;
            println!("{}", serde_json::to_string_pretty(&event)?);
        }
        Commands::Reply {
            request_id,
            text,
            transfer_to_owner,
            hangup,
        } => {
            let tok = require_token(&base, &token)?;
            let action = if transfer_to_owner {
                ConsultAction::TransferToOwner
            } else if hangup {
                ConsultAction::Hangup
            } else {
                ConsultAction::Reply
            };
            let body = ConsultReplyRequest {
                action,
                text: text.unwrap_or_default(),
            };
            ensure_success(
                client
                    .post(endpoint.api_url(&format!("/v1/consults/{request_id}/reply")))
                    .bearer_auth(tok)
                    .json(&body)
                    .send()
                    .await?,
            )
            .await?;
            if cli.json {
                println!(r#"{{"status":"replied"}}"#);
            } else {
                println!("Sent reply to consult {request_id}");
            }
        }
        Commands::End { call_id } => {
            let tok = require_token(&base, &token)?;
            ensure_success(
                client
                    .post(endpoint.api_url(&format!("/v1/calls/{call_id}/end")))
                    .bearer_auth(tok)
                    .header(reqwest::header::CONTENT_LENGTH, 0)
                    .send()
                    .await?,
            )
            .await?;
            if cli.json {
                println!(r#"{{"status":"ended"}}"#);
            } else {
                println!("Ended call {call_id}");
            }
        }
        Commands::Listen { exec } => {
            let tok = require_token(&base, &token)?;
            ws_client::run_daemon_listener(&base, tok, &exec).await?;
        }
        Commands::Context { action } => {
            let tok = require_token(&base, &token)?;
            let ctx: InboundContext = match action {
                ContextAction::Show => {
                    fetch_json(
                        client
                            .get(endpoint.api_url("/v1/inbound-context"))
                            .bearer_auth(tok)
                            .send()
                            .await?,
                    )
                    .await?
                }
                ContextAction::Set { dnd, vip, note } => {
                    let mut current: InboundContext = fetch_json(
                        client
                            .get(endpoint.api_url("/v1/inbound-context"))
                            .bearer_auth(tok)
                            .send()
                            .await?,
                    )
                    .await?;
                    if let Some(d) = dnd {
                        current.dnd_enabled = d;
                    }
                    if !vip.is_empty() {
                        current.vip_contacts = vip
                            .iter()
                            .map(|s| parse_vip_spec(s))
                            .collect::<anyhow::Result<_>>()?;
                    }
                    if let Some(n) = note {
                        current.custom_greeting_note =
                            if n.trim().is_empty() { None } else { Some(n) };
                    }
                    fetch_json(
                        client
                            .put(endpoint.api_url("/v1/inbound-context"))
                            .bearer_auth(tok)
                            .json(&current)
                            .send()
                            .await?,
                    )
                    .await?
                }
            };
            if cli.json {
                println!("{}", serde_json::to_string_pretty(&ctx)?);
            } else {
                println!("dnd:   {}", ctx.dnd_enabled);
                println!(
                    "note:  {}",
                    ctx.custom_greeting_note.as_deref().unwrap_or("-")
                );
                println!("vips:  {}", ctx.vip_contacts.len());
                for v in &ctx.vip_contacts {
                    println!("  - {} ({})", v.name, v.phone_e164);
                }
            }
        }
        Commands::History { limit } => {
            let tok = require_token(&base, &token)?;
            let calls: Vec<CallSummary> = fetch_json(
                client
                    .get(endpoint.api_url("/v1/calls"))
                    .bearer_auth(tok)
                    .query(&[("limit", limit)])
                    .send()
                    .await?,
            )
            .await?;
            if cli.json {
                println!("{}", serde_json::to_string_pretty(&calls)?);
            } else {
                for c in &calls {
                    println!(
                        "{}  {:?}  {:?}  {}  {}",
                        c.id,
                        c.direction,
                        c.status,
                        c.counterparty_e164.as_deref().unwrap_or("-"),
                        c.summary.as_deref().unwrap_or("")
                    );
                }
            }
        }
        Commands::Transcript { call_id } => {
            let tok = require_token(&base, &token)?;
            let detail: CallDetail = fetch_json(
                client
                    .get(endpoint.api_url(&format!("/v1/calls/{call_id}")))
                    .bearer_auth(tok)
                    .send()
                    .await?,
            )
            .await?;
            if cli.json {
                println!("{}", serde_json::to_string_pretty(&detail)?);
            } else {
                println!(
                    "Call {} ({:?}, {:?})",
                    detail.summary.id, detail.summary.direction, detail.summary.status
                );
                if let Some(s) = &detail.summary.summary {
                    println!("Summary: {s}");
                }
                for t in &detail.transcript {
                    println!("  [{}] {}", t.role, t.text);
                }
            }
        }
        Commands::Recording { call_id } => {
            let tok = require_token(&base, &token)?;
            let rec: CallRecordingResponse = fetch_json(
                client
                    .get(endpoint.api_url(&format!("/v1/calls/{call_id}/recording")))
                    .bearer_auth(tok)
                    .send()
                    .await?,
            )
            .await?;
            if cli.json {
                println!("{}", serde_json::to_string_pretty(&rec)?);
            } else {
                println!("Recording status: {}", rec.status);
                for t in &rec.tracks {
                    println!(
                        "  [{}] {}  {}",
                        t.role,
                        t.status,
                        t.url.as_deref().unwrap_or("(pending)")
                    );
                }
            }
        }
        Commands::Onboard {
            call_me,
            web,
            dial_in,
            manual,
            upload,
            onboarding_id,
            phone,
            lang,
        } => {
            let tok = require_token(&base, &token)?;
            if let Some(audio_path) = upload {
                let bytes = tokio::fs::read(&audio_path)
                    .await
                    .with_context(|| format!("failed to read {}", audio_path.display()))?;
                let fname = audio_path
                    .file_name()
                    .and_then(|s| s.to_str())
                    .unwrap_or("voice.wav")
                    .to_string();
                let part = reqwest::multipart::Part::bytes(bytes).file_name(fname);
                let mut form = reqwest::multipart::Form::new().part("audio", part);
                if let Some(oid) = onboarding_id {
                    form = form.text("onboarding_id", oid);
                }
                let res: VoiceUploadResponse = fetch_json(
                    client
                        .post(endpoint.api_url("/v1/onboarding/voice/upload"))
                        .bearer_auth(tok)
                        .multipart(form)
                        .send()
                        .await?,
                )
                .await?;
                if cli.json {
                    println!("{}", serde_json::to_string_pretty(&res)?);
                } else {
                    println!("Voice cloned: {}", res.voice_id);
                    println!("Onboarding ID: {}", res.onboarding_id);
                    if let Some(url) = &res.en_url {
                        println!("30s EN preview: {url}");
                    }
                    if let Some(url) = &res.es_url {
                        println!("30s ES preview: {url}");
                    }
                }
            } else {
                let (mode, phone_e164) = if let Some(num) = call_me {
                    (OnboardingMode::AiCallsUser, Some(num))
                } else if web {
                    (OnboardingMode::WebDialIn, None)
                } else if dial_in {
                    (OnboardingMode::UserCallsAi, phone)
                } else if manual {
                    (OnboardingMode::Manual, None)
                } else {
                    bail!(
                        "choose one onboarding mode: --call-me <E164>, --web, --dial-in, --manual, or --upload <FILE>"
                    );
                };

                let req = OnboardingStartRequest {
                    mode,
                    phone_e164,
                    language: parse_lang(&lang)?,
                };
                let res: OnboardingStartResponse = fetch_json(
                    client
                        .post(endpoint.api_url("/v1/onboarding/start"))
                        .bearer_auth(tok)
                        .json(&req)
                        .send()
                        .await?,
                )
                .await?;
                if cli.json {
                    println!("{}", serde_json::to_string_pretty(&res)?);
                } else {
                    println!("Onboarding started: {} ({:?})", res.onboarding_id, res.mode);
                    if let Some(sid) = &res.fish_session_id {
                        println!("Fish session: {sid}");
                    }
                    if let Some(url) = &res.livekit_url {
                        println!("LiveKit URL:  {url}");
                    }
                    if let Some(num) = &res.dial_in_number {
                        println!("Dial in to:   {num}");
                    }
                    if let Some(code) = &res.pairing_code {
                        println!("Pairing code: {code}");
                    }
                    if let Some(provisioned) = &res.provisioned_number_e164 {
                        println!("Provisioned line: {provisioned}");
                    }
                }
            }
        }
        Commands::TestCall {
            phone,
            web,
            lang,
            assistant_voice,
        } => {
            let tok = require_token(&base, &token)?;
            let language = parse_lang(&lang)?;
            let voice_mode = if assistant_voice {
                VoiceMode::Assistant
            } else {
                VoiceMode::Default
            };

            if web {
                let req = TestCallRequest {
                    phone_e164: None,
                    language,
                    voice_mode,
                };
                let res: TestCallWebResponse = fetch_json(
                    client
                        .post(endpoint.api_url("/v1/onboarding/test-call/web"))
                        .bearer_auth(tok)
                        .json(&req)
                        .send()
                        .await?,
                )
                .await?;
                if cli.json {
                    println!("{}", serde_json::to_string_pretty(&res)?);
                } else {
                    println!("Live Web Dial-In self-test ready (call {})", res.call_id);
                    println!("LiveKit URL:   {}", res.livekit_url);
                    println!("Cloned voice:  {}", res.used_cloned_voice);
                }
            } else if let Some(maybe_num) = phone {
                let phone_e164 = if maybe_num.trim().is_empty() {
                    None
                } else {
                    Some(maybe_num)
                };
                let req = TestCallRequest {
                    phone_e164,
                    language,
                    voice_mode,
                };
                let res: TestCallPhoneResponse = fetch_json(
                    client
                        .post(endpoint.api_url("/v1/onboarding/test-call/phone"))
                        .bearer_auth(tok)
                        .json(&req)
                        .send()
                        .await?,
                )
                .await?;
                if cli.json {
                    println!("{}", serde_json::to_string_pretty(&res)?);
                } else {
                    println!(
                        "Placing live self-test call to {} (call {})",
                        res.to_e164, res.call_id
                    );
                    println!("Cloned voice: {}", res.used_cloned_voice);
                    if let Some(provisioned) = &res.provisioned_number_e164 {
                        println!("Provisioned line: {provisioned}");
                    }
                }
            } else {
                bail!("choose --phone [<E164>] or --web for live self-test");
            }
        }
        Commands::Skill { action } => match action {
            SkillAction::Install => {
                let path = skill::install_claude_skill()?;
                if cli.json {
                    println!(
                        "{}",
                        serde_json::to_string_pretty(&serde_json::json!({
                            "installed": path,
                        }))?
                    );
                } else {
                    println!("Installed Claude Code skill to {}", path.display());
                }
            }
        },
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_token_strictly_for_matching_server() {
        let mut creds = CredentialsFile {
            default_server: Some("https://a.example.com".into()),
            servers: BTreeMap::new(),
        };
        creds
            .servers
            .insert("https://a.example.com".into(), "tok_a".into());

        let (srv, tok) = resolve_server_and_token(None, &creds);
        assert_eq!(srv, "https://a.example.com");
        assert_eq!(tok.as_deref(), Some("tok_a"));

        let (srv2, tok2) = resolve_server_and_token(Some("https://b.example.com/"), &creds);
        assert_eq!(srv2, "https://b.example.com");
        assert_eq!(tok2, None);
    }

    #[test]
    fn parses_profile_set_and_unset_pairs() {
        let patch = parse_profile_set(&[
            "name=Alex Chen".into(),
            "dob=1994-05-12".into(),
            "ssn_last4=4829".into(),
            "account.delta=991234".into(),
            "lang=es".into(),
        ])
        .unwrap();
        assert_eq!(patch.full_name, Some(Some("Alex Chen".into())));
        assert_eq!(patch.dob, Some(Some("1994-05-12".into())));
        assert_eq!(patch.preferred_language, Some(Language::Es));
        assert_eq!(
            patch.accounts.unwrap().get("delta"),
            Some(&Some("991234".into()))
        );

        let unset = parse_profile_unset(&["dob".into(), "account.delta".into()]).unwrap();
        assert_eq!(unset.dob, Some(None));
        assert_eq!(unset.accounts.unwrap().get("delta"), Some(&None));
    }

    #[test]
    fn builds_ws_url_from_http_and_https() {
        assert_eq!(
            ws_client::build_ws_url("https://api.line.fish.audio").unwrap(),
            "wss://api.line.fish.audio/ws/cli"
        );
        assert_eq!(
            ws_client::build_ws_url("http://127.0.0.1:8787").unwrap(),
            "ws://127.0.0.1:8787/ws/cli"
        );
    }

    #[test]
    fn formats_structured_and_plain_api_errors() {
        let formatted = format_api_error(
            reqwest::StatusCode::BAD_GATEWAY,
            r#"{"code":"upstream_error","message":"Platform-owned numbers cannot be dialed"}"#,
        );
        assert_eq!(
            formatted,
            "server returned 502 Bad Gateway (upstream_error): Platform-owned numbers cannot be dialed"
        );

        let plain = format_api_error(reqwest::StatusCode::INTERNAL_SERVER_ERROR, "boom");
        assert_eq!(plain, "server returned 500 Internal Server Error: boom");
    }
}

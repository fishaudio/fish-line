use crate::{
    error::{AppError, AppResult},
    provisioner::{AGENT_TTS_MODEL, DEFAULT_ASSISTANT_VOICE_ID},
    router::AppServices,
    traits::FishCredentials,
};
use futures_util::future::try_join_all;
use std::{f64::consts::PI, sync::Arc, time::Duration};
use tokio::{process::Command, sync::Semaphore};
use tracing::{info, warn};
use uuid::Uuid;

pub const SAMPLE_SCENARIO_TITLE: &str = "Restaurant reservation & confirmation (EN / ES)";
const TTS_MODEL: &str = AGENT_TTS_MODEL;
const TURN_GAP_MS: u32 = 220;
/// Fish pay-as-you-go / free-credit accounts allow 5 concurrent TTS requests; cap at 3.
const MAX_CONCURRENT_TTS: usize = 3;
const FFMPEG_TIMEOUT: Duration = Duration::from_secs(30);

const CLONE_SAMPLE_RATE: u32 = 24_000;
const FRAME_MS: usize = 10;
/// Bridge brief intra-word / inter-word voiceless gaps (e.g. plosive closures).
const BRIDGE_GAP_MS: usize = 150;
/// Drop isolated transient bursts (clicks, line pops, tiny breaths) shorter than this.
const MIN_ISLAND_MS: usize = 120;
/// Target maximum pause kept between utterances after silence compaction (350ms = 2 * 185ms - 20ms crossfade).
pub const TARGET_CLONE_PAUSE_MS: usize = 350;
const PAUSE_HALF_MS: usize = 185;
const CROSSFADE_MS: usize = 20;
const LEADING_PAD_MS: usize = 100;
const TRAILING_PAD_MS: usize = 150;
const EDGE_FADE_IN_MS: usize = 15;
const EDGE_FADE_OUT_MS: usize = 20;
const MAX_CLONE_AUDIO_MS: usize = 35_000;
const MIN_PEAK_DB: f64 = -50.0;

async fn run_ffmpeg_with_timeout(args: &[&str]) -> bool {
    let mut cmd = Command::new("ffmpeg");
    cmd.args(args).kill_on_drop(true);
    matches!(
        tokio::time::timeout(FFMPEG_TIMEOUT, cmd.output()).await,
        Ok(Ok(out)) if out.status.success()
    )
}

#[derive(Debug, Clone)]
pub struct GeneratedSamples {
    pub en_key: String,
    pub es_key: String,
    pub en_url: String,
    pub es_url: String,
}

#[derive(Debug, Clone)]
pub struct CompactedVoiceSample {
    pub wav_bytes: Vec<u8>,
    pub raw_ms: usize,
    pub voiced_ms: usize,
    pub output_ms: usize,
    pub islands_kept: usize,
    pub threshold_db: f64,
    pub noise_floor_db: f64,
}

#[derive(Debug, Clone)]
pub struct PreparedVoiceSample {
    pub bytes: Vec<u8>,
    pub filename: String,
    /// Measured voiced speech duration in milliseconds when the audio could be decoded to PCM
    /// (`Some(0)` for silent/speechless recordings; `None` if decoding fell back to raw bytes).
    pub voiced_ms: Option<usize>,
}

fn ms_to_samples(sample_rate: u32, ms: usize) -> usize {
    ((sample_rate as u64) * (ms as u64) / 1000) as usize
}

fn samples_to_ms(sample_rate: u32, count: usize) -> usize {
    if sample_rate == 0 {
        return 0;
    }
    ((count as u64) * 1000 / (sample_rate as u64)) as usize
}

fn percentile_sorted(sorted: &[f64], q: f64) -> f64 {
    if sorted.is_empty() {
        return -180.0;
    }
    let idx = ((sorted.len() - 1) as f64 * q.clamp(0.0, 1.0)).round() as usize;
    sorted[idx.min(sorted.len() - 1)]
}

fn encode_mono_i16_wav(sample_rate: u32, samples: &[i16]) -> Vec<u8> {
    let mut pcm = Vec::with_capacity(samples.len() * 2);
    for &s in samples {
        pcm.extend_from_slice(&s.to_le_bytes());
    }
    let fmt = WavFormat {
        channels: 1,
        sample_rate,
        bits_per_sample: 16,
    };
    encode_stitched_wav(fmt, &[&pcm], 0)
}

/// Trims leading/trailing silence and compacts long inter-utterance pauses down to
/// `TARGET_CLONE_PAUSE_MS` (350ms) using adaptive RMS speech detection and 20ms raised-cosine
/// crossfades over real room-tone edges, capped at `MAX_CLONE_AUDIO_MS` (35s).
///
/// Returns `None` if the signal is empty or effectively silent (`peak < -50 dBFS`) so callers
/// can fall back gracefully on synthetic/very-quiet test inputs.
pub fn compact_voice_sample_pcm(samples: &[i16], sample_rate: u32) -> Option<CompactedVoiceSample> {
    let frame_samples = ms_to_samples(sample_rate, FRAME_MS);
    if sample_rate == 0 || frame_samples == 0 || samples.len() < frame_samples {
        return None;
    }

    let raw_ms = samples_to_ms(sample_rate, samples.len());
    let num_frames = raw_ms / FRAME_MS;
    if num_frames == 0 {
        return None;
    }
    let mut frame_dbs = Vec::with_capacity(num_frames);

    for f in 0..num_frames {
        let start = ms_to_samples(sample_rate, f * FRAME_MS).min(samples.len());
        let end = ms_to_samples(sample_rate, (f + 1) * FRAME_MS).min(samples.len());
        if end <= start {
            break;
        }
        let slice = &samples[start..end];
        let mut sum_sq = 0.0f64;
        for &s in slice {
            let v = f64::from(s) / 32768.0;
            sum_sq += v * v;
        }
        let rms = (sum_sq / slice.len() as f64).sqrt();
        let db = 20.0 * rms.max(1e-9).log10();
        frame_dbs.push(db);
    }

    let mut sorted_dbs = frame_dbs.clone();
    sorted_dbs.sort_by(|a, b| a.total_cmp(b));
    let noise_floor_db = percentile_sorted(&sorted_dbs, 0.10);
    let peak_db = percentile_sorted(&sorted_dbs, 0.99);

    if peak_db < MIN_PEAK_DB {
        return None;
    }

    // When the clip has distinct speech and silence (dynamic range >= 15 dB), place the
    // voice-activity threshold 12 dB above the ambient floor (clamped to [-45, -24] dBFS)
    // and at least 12 dB below speech peaks. When the clip is already dense continuous speech
    // (dynamic range < 15 dB), keep a permissive floor so quiet syllables are never clipped.
    let threshold_db = if peak_db - noise_floor_db < 15.0 {
        (peak_db - 20.0).min(-35.0)
    } else {
        (noise_floor_db + 12.0)
            .clamp(-45.0, -24.0)
            .min(peak_db - 12.0)
    };

    // Collect contiguous active frame runs as (start_ms, end_ms).
    let mut raw_runs: Vec<(usize, usize)> = Vec::new();
    let mut i = 0usize;
    while i < frame_dbs.len() {
        if frame_dbs[i] >= threshold_db {
            let start = i;
            while i < frame_dbs.len() && frame_dbs[i] >= threshold_db {
                i += 1;
            }
            raw_runs.push((start * FRAME_MS, i * FRAME_MS));
        } else {
            i += 1;
        }
    }

    // Bridge short intra-word gaps (<= 150ms) and discard isolated short clicks (< 120ms).
    let mut bridged: Vec<(usize, usize)> = Vec::new();
    for (s, e) in raw_runs {
        if let Some(last) = bridged.last_mut()
            && s <= last.1 + BRIDGE_GAP_MS
        {
            last.1 = last.1.max(e);
        } else {
            bridged.push((s, e));
        }
    }
    let voiced_islands: Vec<(usize, usize)> = bridged
        .into_iter()
        .filter(|(s, e)| e.saturating_sub(*s) >= MIN_ISLAND_MS)
        .collect();

    if voiced_islands.is_empty() {
        return None;
    }

    struct SpeechGroup {
        start_ms: usize,
        end_ms: usize,
        islands: Vec<(usize, usize)>,
    }

    // Any natural pause <= 2 * PAUSE_HALF_MS (370ms) is preserved untouched verbatim;
    // pauses > 370ms are compacted to 185ms + 185ms - 20ms crossfade = 350ms.
    let min_cut_gap_ms = PAUSE_HALF_MS * 2;
    let mut groups: Vec<SpeechGroup> = Vec::new();
    for (s, e) in voiced_islands {
        if let Some(last) = groups.last_mut()
            && s <= last.end_ms + min_cut_gap_ms
        {
            last.end_ms = last.end_ms.max(e);
            last.islands.push((s, e));
        } else {
            groups.push(SpeechGroup {
                start_ms: s,
                end_ms: e,
                islands: vec![(s, e)],
            });
        }
    }

    let leading_pad = ms_to_samples(sample_rate, LEADING_PAD_MS);
    let trailing_pad = ms_to_samples(sample_rate, TRAILING_PAD_MS);
    let pause_half = ms_to_samples(sample_rate, PAUSE_HALF_MS);
    let crossfade = ms_to_samples(sample_rate, CROSSFADE_MS);
    let max_out_samples = ms_to_samples(sample_rate, MAX_CLONE_AUDIO_MS);

    let mut out: Vec<i16> = Vec::new();
    let mut voiced_ms_included = 0usize;
    let mut islands_kept = 0usize;

    for (idx, group) in groups.iter().enumerate() {
        let is_first = idx == 0;
        let is_last = idx + 1 == groups.len();

        let seg_start = if is_first {
            ms_to_samples(sample_rate, group.start_ms).saturating_sub(leading_pad)
        } else {
            ms_to_samples(sample_rate, group.start_ms).saturating_sub(pause_half)
        };
        let seg_end = if is_last {
            (ms_to_samples(sample_rate, group.end_ms) + trailing_pad).min(samples.len())
        } else {
            (ms_to_samples(sample_rate, group.end_ms) + pause_half).min(samples.len())
        };
        if seg_end <= seg_start {
            continue;
        }
        let seg = &samples[seg_start..seg_end];

        let seg_start_ms_in_src = samples_to_ms(sample_rate, seg_start);
        let cf = if out.is_empty() {
            0
        } else {
            crossfade.min(out.len()).min(seg.len())
        };

        let remaining_budget = max_out_samples.saturating_sub(out.len());
        if remaining_budget == 0 {
            break;
        }

        // Apply raised-cosine crossfade over the overlap window with the previous segment.
        let out_overlap_start = out.len() - cf;
        for k in 0..cf {
            let t = (k as f64 + 0.5) / (cf as f64);
            let fade_in = 0.5 * (1.0 - (PI * t).cos());
            let fade_out = 1.0 - fade_in;
            let blended =
                f64::from(out[out_overlap_start + k]) * fade_out + f64::from(seg[k]) * fade_in;
            out[out_overlap_start + k] = blended
                .round()
                .clamp(f64::from(i16::MIN), f64::from(i16::MAX))
                as i16;
        }

        let tail = &seg[cf..];
        let to_take = tail.len().min(remaining_budget);
        out.extend_from_slice(&tail[..to_take]);

        let kept_end_src_ms = seg_start_ms_in_src + samples_to_ms(sample_rate, cf + to_take);
        for &(is_s, is_e) in &group.islands {
            if is_s < kept_end_src_ms {
                let eff_end = is_e.min(kept_end_src_ms);
                if eff_end > is_s {
                    voiced_ms_included += eff_end - is_s;
                    islands_kept += 1;
                }
            }
        }

        if out.len() >= max_out_samples {
            break;
        }
    }

    if out.is_empty() {
        return None;
    }

    // Gentle fade-in and fade-out at clip edges to prevent clicks.
    let fade_in_n = ms_to_samples(sample_rate, EDGE_FADE_IN_MS).min(out.len());
    for (k, sample) in out[..fade_in_n].iter_mut().enumerate() {
        let t = (k as f64 + 0.5) / (fade_in_n as f64);
        let gain = 0.5 * (1.0 - (PI * t).cos());
        *sample = (f64::from(*sample) * gain).round() as i16;
    }
    let fade_out_n = ms_to_samples(sample_rate, EDGE_FADE_OUT_MS).min(out.len());
    let fade_out_start = out.len() - fade_out_n;
    for (k, sample) in out[fade_out_start..].iter_mut().enumerate() {
        let t = (k as f64 + 0.5) / (fade_out_n as f64);
        let gain = 0.5 * (1.0 + (PI * t).cos());
        *sample = (f64::from(*sample) * gain).round() as i16;
    }

    let output_ms = samples_to_ms(sample_rate, out.len());
    let wav_bytes = encode_mono_i16_wav(sample_rate, &out);

    Some(CompactedVoiceSample {
        wav_bytes,
        raw_ms,
        voiced_ms: voiced_ms_included,
        output_ms,
        islands_kept,
        threshold_db,
        noise_floor_db,
    })
}

fn decode_mono_i16_pcm_bytes(pcm: &[u8]) -> Vec<i16> {
    pcm.as_chunks::<2>()
        .0
        .iter()
        .map(|&b| i16::from_le_bytes(b))
        .collect()
}

fn cap_mono_i16_wav(fmt: WavFormat, pcm: &[u8], max_ms: usize) -> Vec<u8> {
    let max_samples = ms_to_samples(fmt.sample_rate, max_ms);
    let max_bytes = max_samples * 2;
    let slice = &pcm[..pcm.len().min(max_bytes)];
    encode_stitched_wav(fmt, &[slice], 0)
}

async fn decode_to_24k_mono_wav(raw: &[u8], ext: &str) -> Option<Vec<u8>> {
    let tmp_dir = std::env::temp_dir().join(format!("fish-line-audio-{}", Uuid::now_v7()));
    tokio::fs::create_dir_all(&tmp_dir).await.ok()?;
    let in_path = tmp_dir.join(format!("input.{ext}"));
    let out_path = tmp_dir.join("decoded.wav");

    let res = async {
        tokio::fs::write(&in_path, raw).await.ok()?;
        let in_str = in_path.to_string_lossy().to_string();
        let out_str = out_path.to_string_lossy().to_string();
        if !run_ffmpeg_with_timeout(&[
            "-y",
            "-v",
            "error",
            "-i",
            &in_str,
            "-ar",
            "24000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            "-f",
            "wav",
            &out_str,
        ])
        .await
        {
            return None;
        }
        tokio::fs::read(&out_path).await.ok()
    }
    .await;

    let _ = tokio::fs::remove_dir_all(&tmp_dir).await;
    res
}

/// Decodes arbitrary audio (OGG Opus from Fish session recordings, WebM/MP3/WAV from browser
/// uploads) into a 24kHz mono 16-bit PCM WAV, trims leading/trailing silence, and compacts
/// long inter-utterance pauses down to 350ms (capped to 35s) for optimal Fish instant voice
/// cloning (`POST /model`). Falls back gracefully if `ffmpeg` is absent or the clip is silent.
pub async fn prepare_voice_sample_for_cloning(
    raw_bytes: &[u8],
    original_filename: &str,
) -> PreparedVoiceSample {
    let ext = original_filename
        .rsplit('.')
        .next()
        .filter(|e| e.len() <= 8 && e.bytes().all(|b| b.is_ascii_alphanumeric()))
        .unwrap_or("ogg");

    // Fast path when already 24kHz mono 16-bit PCM WAV; otherwise decode with ffmpeg.
    let decoded_wav: Option<Vec<u8>> = match parse_wav_pcm(raw_bytes) {
        Some((fmt, _))
            if fmt.sample_rate == CLONE_SAMPLE_RATE
                && fmt.channels == 1
                && fmt.bits_per_sample == 16 =>
        {
            Some(raw_bytes.to_vec())
        }
        _ => match decode_to_24k_mono_wav(raw_bytes, ext).await {
            Some(wav) => Some(wav),
            None => {
                // If ffmpeg is unavailable but input is already mono 16-bit PCM WAV at another
                // sample rate, still compact silences directly in Rust.
                if let Some((fmt, _)) = parse_wav_pcm(raw_bytes)
                    && fmt.channels == 1
                    && fmt.bits_per_sample == 16
                {
                    Some(raw_bytes.to_vec())
                } else {
                    warn!(
                        filename = %original_filename,
                        "ffmpeg unavailable or failed decoding voice sample; sending raw bytes"
                    );
                    None
                }
            }
        },
    };

    let Some(wav_bytes) = decoded_wav else {
        return PreparedVoiceSample {
            bytes: raw_bytes.to_vec(),
            filename: original_filename.to_string(),
            voiced_ms: None,
        };
    };

    let Some((fmt, pcm)) = parse_wav_pcm(&wav_bytes) else {
        return PreparedVoiceSample {
            bytes: raw_bytes.to_vec(),
            filename: original_filename.to_string(),
            voiced_ms: None,
        };
    };
    if fmt.channels != 1 || fmt.bits_per_sample != 16 {
        return PreparedVoiceSample {
            bytes: raw_bytes.to_vec(),
            filename: original_filename.to_string(),
            voiced_ms: None,
        };
    }

    let samples = decode_mono_i16_pcm_bytes(pcm);
    if let Some(compacted) = compact_voice_sample_pcm(&samples, fmt.sample_rate) {
        info!(
            raw_ms = compacted.raw_ms,
            voiced_ms = compacted.voiced_ms,
            output_ms = compacted.output_ms,
            islands_kept = compacted.islands_kept,
            threshold_db = format!("{:.1}", compacted.threshold_db),
            noise_floor_db = format!("{:.1}", compacted.noise_floor_db),
            target_pause_ms = TARGET_CLONE_PAUSE_MS,
            "prepared silence-compacted voice clone sample"
        );
        return PreparedVoiceSample {
            bytes: compacted.wav_bytes,
            filename: "voice_sample.wav".to_string(),
            voiced_ms: Some(compacted.voiced_ms),
        };
    }

    // Fallback for silent/speechless clips: return decoded WAV capped at 35s with `voiced_ms = Some(0)`.
    let capped = cap_mono_i16_wav(fmt, pcm, MAX_CLONE_AUDIO_MS);
    if capped.len() > 44 {
        return PreparedVoiceSample {
            bytes: capped,
            filename: "voice_sample.wav".to_string(),
            voiced_ms: Some(0),
        };
    }
    PreparedVoiceSample {
        bytes: raw_bytes.to_vec(),
        filename: original_filename.to_string(),
        voiced_ms: Some(0),
    }
}

/// Synthesizes personalized 30-second dual-voice mock calls in both English and Spanish
/// (contrasting receptionist voice + the user's newly cloned `voice_id`), stitches each into
/// a clean playable WAV, and persists them through `SampleStorage`.
pub async fn generate_onboarding_samples(
    svc: &AppServices,
    creds: &FishCredentials,
    onboarding_id: &str,
    voice_id: &str,
    caller_name: &str,
) -> AppResult<GeneratedSamples> {
    let clean_name = caller_name
        .split_whitespace()
        .next()
        .filter(|s| !s.is_empty())
        .unwrap_or("Alex");

    let en_script: Vec<(bool, String)> = vec![
        (
            false,
            "Good evening, Harbor Bistro, how can I help you today?".into(),
        ),
        (
            true,
            format!(
                "Hi! This is {clean_name}. I'd like to move my Friday reservation for two from seven to eight thirty if you have a patio table."
            ),
        ),
        (
            false,
            format!(
                "Let me check for {clean_name}. Yes, I can move you to eight thirty on the patio. Any dietary notes?"
            ),
        ),
        (
            true,
            "Just no shellfish, please. Could you also text the confirmation to my Fish Line number?"
                .into(),
        ),
        (
            false,
            "All set for Friday at eight thirty, no shellfish, confirmation sent. Anything else?"
                .into(),
        ),
        (true, "That's everything. Thanks so much, see you Friday!".into()),
    ];

    let es_script: Vec<(bool, String)> = vec![
        (
            false,
            "Buenas tardes, Restaurante Mar Azul, ¿en qué puedo ayudarle?".into(),
        ),
        (
            true,
            format!(
                "Hola, habla {clean_name}. Quisiera cambiar mi reservación del viernes para dos personas de las siete a las ocho y media en la terraza."
            ),
        ),
        (
            false,
            format!(
                "Un momento, {clean_name}. Sí, tengo mesa disponible a las ocho y media en la terraza. ¿Alguna alergia alimentaria?"
            ),
        ),
        (
            true,
            "Sin mariscos, por favor. ¿Me puede enviar la confirmación a mi número de Fish Line?"
                .into(),
        ),
        (
            false,
            "Perfecto, quedó confirmada para el viernes a las ocho y media sin mariscos.".into(),
        ),
        (true, "Muchas gracias, nos vemos el viernes.".into()),
    ];

    // Share a single concurrency limiter across both languages so total in-flight TTS requests
    // stay within Fish's free/pay-as-you-go concurrency limit (5).
    let tts_sem = Arc::new(Semaphore::new(MAX_CONCURRENT_TTS));
    let (en_wav, es_wav) = tokio::try_join!(
        synthesize_dialogue(svc, creds, voice_id, &en_script, &tts_sem),
        synthesize_dialogue(svc, creds, voice_id, &es_script, &tts_sem),
    )?;

    let en_key = format!("onboarding-{onboarding_id}-en.wav");
    let es_key = format!("onboarding-{onboarding_id}-es.wav");

    svc.sample_storage
        .put_sample(&en_key, en_wav, "audio/wav")
        .await?;
    svc.sample_storage
        .put_sample(&es_key, es_wav, "audio/wav")
        .await?;

    let en_url = svc
        .sample_storage
        .public_url(&svc.config.public_base_url, &en_key);
    let es_url = svc
        .sample_storage
        .public_url(&svc.config.public_base_url, &es_key);

    Ok(GeneratedSamples {
        en_key,
        es_key,
        en_url,
        es_url,
    })
}

async fn synthesize_turn_with_retry(
    svc: &AppServices,
    creds: &FishCredentials,
    line: &str,
    ref_id: Option<&str>,
    sem: &Semaphore,
) -> AppResult<Vec<u8>> {
    let backoffs = [
        Duration::from_millis(500),
        Duration::from_millis(1_500),
        Duration::from_millis(3_000),
    ];
    let mut last_err = None;
    for attempt in 0..=backoffs.len() {
        let _permit = sem
            .acquire()
            .await
            .map_err(|_| AppError::Internal(anyhow::anyhow!("TTS semaphore closed")))?;
        match svc
            .fish
            .synthesize_tts(creds, line, ref_id, TTS_MODEL)
            .await
        {
            Ok(bytes) => return Ok(bytes),
            Err(err) => {
                drop(_permit);
                let msg = err.to_string();
                let retryable = msg.contains("429")
                    || msg.contains("500")
                    || msg.contains("502")
                    || msg.contains("503")
                    || msg.contains("504")
                    || msg.contains("timed out");
                last_err = Some(err);
                if retryable && attempt < backoffs.len() {
                    tokio::time::sleep(backoffs[attempt]).await;
                    continue;
                }
                break;
            }
        }
    }
    Err(last_err.unwrap_or_else(|| AppError::Upstream("TTS synthesis failed".into())))
}

async fn synthesize_dialogue(
    svc: &AppServices,
    creds: &FishCredentials,
    voice_id: &str,
    turns: &[(bool, String)],
    sem: &Semaphore,
) -> AppResult<Vec<u8>> {
    let futs = turns.iter().map(|(use_clone, line)| {
        let ref_id = if *use_clone {
            Some(voice_id)
        } else {
            Some(DEFAULT_ASSISTANT_VOICE_ID)
        };
        synthesize_turn_with_retry(svc, creds, line, ref_id, sem)
    });
    let clips = try_join_all(futs).await?;
    stitch_wav_turns(&clips, TURN_GAP_MS).await
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct WavFormat {
    channels: u16,
    sample_rate: u32,
    bits_per_sample: u16,
}

fn parse_wav_pcm(bytes: &[u8]) -> Option<(WavFormat, &[u8])> {
    if bytes.len() < 44 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return None;
    }

    let mut pos = 12usize;
    let mut fmt: Option<WavFormat> = None;
    let mut data: Option<&[u8]> = None;

    while pos + 8 <= bytes.len() {
        let chunk_id = &bytes[pos..pos + 4];
        let chunk_size = u32::from_le_bytes(bytes[pos + 4..pos + 8].try_into().ok()?) as usize;
        let payload_start = pos + 8;
        let payload_end = payload_start.checked_add(chunk_size)?.min(bytes.len());

        if chunk_id == b"fmt " && chunk_size >= 16 && payload_start + 16 <= bytes.len() {
            let audio_format =
                u16::from_le_bytes(bytes[payload_start..payload_start + 2].try_into().ok()?);
            if audio_format != 1 {
                return None; // Only linear PCM can be stitched directly without transcoding.
            }
            let channels = u16::from_le_bytes(
                bytes[payload_start + 2..payload_start + 4]
                    .try_into()
                    .ok()?,
            );
            let sample_rate = u32::from_le_bytes(
                bytes[payload_start + 4..payload_start + 8]
                    .try_into()
                    .ok()?,
            );
            let bits_per_sample = u16::from_le_bytes(
                bytes[payload_start + 14..payload_start + 16]
                    .try_into()
                    .ok()?,
            );
            if channels > 0 && sample_rate > 0 && bits_per_sample > 0 {
                fmt = Some(WavFormat {
                    channels,
                    sample_rate,
                    bits_per_sample,
                });
            }
        } else if chunk_id == b"data" {
            data = Some(&bytes[payload_start..payload_end]);
        }

        // RIFF chunks are padded to even byte boundaries.
        let padded = chunk_size + (chunk_size & 1);
        pos = payload_start.checked_add(padded)?;
        if fmt.is_some() && data.is_some() {
            break;
        }
    }

    Some((fmt?, data?))
}

async fn normalize_to_24k_mono_wav(raw: &[u8]) -> Option<Vec<u8>> {
    decode_to_24k_mono_wav(raw, "bin").await
}

/// Stitches multiple WAV clips together with `gap_ms` silence between turns.
/// If any clip uses a non-PCM codec or mismatched sample rate, clips are normalized to
/// 24kHz mono 16-bit PCM via `ffmpeg` before concatenation.
pub async fn stitch_wav_turns(clips: &[Vec<u8>], gap_ms: u32) -> AppResult<Vec<u8>> {
    if clips.is_empty() {
        return Err(AppError::Internal(anyhow::anyhow!(
            "cannot stitch zero audio clips"
        )));
    }

    let parsed: Vec<Option<(WavFormat, &[u8])>> = clips.iter().map(|c| parse_wav_pcm(c)).collect();
    let uniform_fmt = parsed
        .first()
        .and_then(|p| p.map(|(f, _)| f))
        .filter(|first| parsed.iter().all(|p| p.is_some_and(|(f, _)| f == *first)));

    if let Some(fmt) = uniform_fmt {
        let pcm_slices: Vec<&[u8]> = parsed
            .into_iter()
            .filter_map(|p| p.map(|(_, data)| data))
            .collect();
        return Ok(encode_stitched_wav(fmt, &pcm_slices, gap_ms));
    }

    // Heterogeneous sample rates or non-PCM clips: normalize all clips to 24kHz mono PCM WAV.
    let mut normalized = Vec::with_capacity(clips.len());
    for clip in clips {
        let wav = normalize_to_24k_mono_wav(clip).await.ok_or_else(|| {
            AppError::Upstream("failed to normalize synthesized TTS audio clip".into())
        })?;
        normalized.push(wav);
    }

    let norm_parsed: Vec<(WavFormat, &[u8])> = normalized
        .iter()
        .map(|b| parse_wav_pcm(b))
        .collect::<Option<Vec<_>>>()
        .ok_or_else(|| AppError::Internal(anyhow::anyhow!("normalized WAV unreadable")))?;
    let fmt = norm_parsed[0].0;
    let pcm_slices: Vec<&[u8]> = norm_parsed.into_iter().map(|(_, d)| d).collect();
    Ok(encode_stitched_wav(fmt, &pcm_slices, gap_ms))
}

fn encode_stitched_wav(fmt: WavFormat, pcm_slices: &[&[u8]], gap_ms: u32) -> Vec<u8> {
    let bytes_per_frame = (fmt.channels as usize) * (fmt.bits_per_sample as usize / 8);
    let gap_frames = ((fmt.sample_rate as u64) * (gap_ms as u64) / 1000) as usize;
    let gap_bytes = gap_frames * bytes_per_frame;

    let total_pcm: usize = pcm_slices.iter().map(|s| s.len()).sum::<usize>()
        + gap_bytes * pcm_slices.len().saturating_sub(1);

    let data_len = total_pcm.min(u32::MAX as usize - 36) as u32;
    let riff_size = 36u32.saturating_add(data_len);
    let byte_rate = fmt.sample_rate * (bytes_per_frame as u32);
    let block_align = bytes_per_frame as u16;

    let mut out = Vec::with_capacity(44 + data_len as usize);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&riff_size.to_le_bytes());
    out.extend_from_slice(b"WAVE");
    out.extend_from_slice(b"fmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes()); // PCM
    out.extend_from_slice(&fmt.channels.to_le_bytes());
    out.extend_from_slice(&fmt.sample_rate.to_le_bytes());
    out.extend_from_slice(&byte_rate.to_le_bytes());
    out.extend_from_slice(&block_align.to_le_bytes());
    out.extend_from_slice(&fmt.bits_per_sample.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data_len.to_le_bytes());

    for (idx, slice) in pcm_slices.iter().enumerate() {
        out.extend_from_slice(slice);
        if idx + 1 < pcm_slices.len() && gap_bytes > 0 {
            out.resize(out.len() + gap_bytes, 0);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fish::minimal_silent_wav;

    #[tokio::test]
    async fn stitches_uniform_wav_clips_with_turn_gaps() {
        let clip_a = minimal_silent_wav(16_000, 4_000); // 0.25s = 8000 bytes PCM
        let clip_b = minimal_silent_wav(16_000, 4_000); // 0.25s = 8000 bytes PCM
        let stitched = stitch_wav_turns(&[clip_a, clip_b], 250).await.unwrap();

        let (fmt, data) = parse_wav_pcm(&stitched).expect("valid stitched WAV");
        assert_eq!(fmt.sample_rate, 16_000);
        assert_eq!(fmt.channels, 1);
        assert_eq!(fmt.bits_per_sample, 16);
        // 4000 + 4000 (250ms gap) + 4000 = 12000 samples = 24000 bytes
        assert_eq!(data.len(), 24_000);
    }

    #[tokio::test]
    async fn prepare_voice_sample_handles_mock_wav_gracefully() {
        let mock_wav = minimal_silent_wav(16_000, 16_000);
        let prepared = prepare_voice_sample_for_cloning(&mock_wav, "user.wav").await;
        assert!(prepared.bytes.len() > 44);
        assert!(prepared.filename.ends_with(".wav"));
        assert_eq!(prepared.voiced_ms, Some(0));
    }

    fn push_tone(buf: &mut Vec<i16>, sr: u32, ms: usize, amp: f64, freq_hz: f64) {
        let n = ms_to_samples(sr, ms);
        for i in 0..n {
            let t = i as f64 / sr as f64;
            let v = (2.0 * PI * freq_hz * t).sin() * amp * 32767.0;
            buf.push(v.round().clamp(-32768.0, 32767.0) as i16);
        }
    }

    fn push_silence(buf: &mut Vec<i16>, sr: u32, ms: usize) {
        buf.resize(buf.len() + ms_to_samples(sr, ms), 0);
    }

    #[test]
    fn compacts_long_silences_to_350ms_and_strips_edges() {
        let sr = 24_000;
        let mut samples = Vec::new();
        push_silence(&mut samples, sr, 5_000); // 5s leading silence
        push_tone(&mut samples, sr, 1_200, 0.25, 220.0); // 1.2s voiced
        push_silence(&mut samples, sr, 4_000); // 4s silence -> compacted to 350ms
        push_tone(&mut samples, sr, 1_500, 0.25, 330.0); // 1.5s voiced
        push_silence(&mut samples, sr, 3_000); // 3s trailing silence

        let compacted = compact_voice_sample_pcm(&samples, sr).expect("compacted voice sample");
        assert_eq!(compacted.islands_kept, 2);
        assert!(
            (2_650..=2_750).contains(&compacted.voiced_ms),
            "expected ~2700ms voiced, got {}",
            compacted.voiced_ms
        );
        // Expected: 100ms leading + 1200ms + 350ms compacted pause + 1500ms + 150ms trailing = 3300ms
        assert!(
            (3_250..=3_350).contains(&compacted.output_ms),
            "expected ~3300ms output, got {}",
            compacted.output_ms
        );
        let (fmt, pcm) = parse_wav_pcm(&compacted.wav_bytes).expect("valid WAV output");
        assert_eq!(fmt.sample_rate, sr);
        assert_eq!(fmt.channels, 1);
        assert_eq!(fmt.bits_per_sample, 16);
        assert_eq!(samples_to_ms(sr, pcm.len() / 2), compacted.output_ms);
    }

    #[test]
    fn preserves_short_natural_pauses_and_drops_transient_clicks() {
        let sr = 24_000;
        let mut samples = Vec::new();
        push_silence(&mut samples, sr, 1_500);
        push_tone(&mut samples, sr, 800, 0.25, 220.0);
        push_silence(&mut samples, sr, 240); // short natural pause <= 370ms -> kept verbatim
        push_tone(&mut samples, sr, 800, 0.25, 260.0);
        push_silence(&mut samples, sr, 2_000);
        push_tone(&mut samples, sr, 40, 0.40, 800.0); // 40ms transient click -> dropped
        push_silence(&mut samples, sr, 2_000);
        push_tone(&mut samples, sr, 900, 0.25, 300.0);
        push_silence(&mut samples, sr, 1_000);

        let compacted = compact_voice_sample_pcm(&samples, sr).expect("compacted");
        // 3 real voiced islands; the 40ms click was discarded.
        assert_eq!(compacted.islands_kept, 3);
        // Expected: 100 + (800 + 240 + 800) + 350 + 900 + 150 = 3340ms
        assert!(
            (3_290..=3_390).contains(&compacted.output_ms),
            "expected ~3340ms output, got {}",
            compacted.output_ms
        );
    }

    #[test]
    fn adapts_to_noisy_line_floor_and_keeps_continuous_monologues() {
        let sr = 24_000;
        // 1) Noisy floor (-36 dBFS low hum) + loud speech (-12 dBFS) with a 3s pause.
        let mut noisy = Vec::new();
        push_tone(&mut noisy, sr, 2_000, 0.015, 120.0);
        push_tone(&mut noisy, sr, 1_000, 0.25, 240.0);
        push_tone(&mut noisy, sr, 3_000, 0.015, 120.0);
        push_tone(&mut noisy, sr, 1_000, 0.25, 280.0);
        push_tone(&mut noisy, sr, 2_000, 0.015, 120.0);

        let compacted = compact_voice_sample_pcm(&noisy, sr).expect("noisy compaction");
        assert!(
            compacted.output_ms < 3_000,
            "noisy 3s pause should compact below 3s, got {}ms",
            compacted.output_ms
        );

        // 2) Continuous 4s monologue with no silence: kept completely intact.
        let mut mono = Vec::new();
        push_tone(&mut mono, sr, 4_000, 0.20, 220.0);
        let mono_compacted = compact_voice_sample_pcm(&mono, sr).expect("monologue");
        assert!(
            (3_950..=4_000).contains(&mono_compacted.output_ms),
            "continuous monologue should stay intact, got {}ms",
            mono_compacted.output_ms
        );
    }

    #[test]
    fn caps_compacted_output_at_35_seconds() {
        let sr = 24_000;
        let mut long_speech = Vec::new();
        push_silence(&mut long_speech, sr, 500);
        push_tone(&mut long_speech, sr, 42_000, 0.25, 220.0);
        push_silence(&mut long_speech, sr, 500);

        let compacted = compact_voice_sample_pcm(&long_speech, sr).expect("capped");
        assert_eq!(compacted.output_ms, MAX_CLONE_AUDIO_MS);
    }

    #[tokio::test]
    async fn prepare_voice_sample_compacts_non_24k_wav_silences() {
        let sr = 16_000;
        let mut samples = Vec::new();
        push_silence(&mut samples, sr, 3_000);
        push_tone(&mut samples, sr, 1_000, 0.25, 220.0);
        push_silence(&mut samples, sr, 3_000);
        push_tone(&mut samples, sr, 1_000, 0.25, 300.0);
        push_silence(&mut samples, sr, 2_000);
        let input_wav = encode_mono_i16_wav(sr, &samples);

        let prepared = prepare_voice_sample_for_cloning(&input_wav, "user.wav").await;
        assert_eq!(prepared.filename, "voice_sample.wav");
        assert!(
            prepared
                .voiced_ms
                .is_some_and(|ms| (1_950..=2_050).contains(&ms)),
            "expected ~2000ms voiced, got {:?}",
            prepared.voiced_ms
        );
        let (fmt, pcm) = parse_wav_pcm(&prepared.bytes).expect("valid compacted WAV");
        assert_eq!(fmt.channels, 1);
        assert_eq!(fmt.bits_per_sample, 16);
        let out_ms = samples_to_ms(fmt.sample_rate, pcm.len() / 2);
        // Expected: ~100 + 1000 + 350 + 1000 + 150 = ~2600ms (down from 10000ms)
        assert!(
            (2_500..=2_700).contains(&out_ms),
            "expected ~2600ms compacted WAV, got {out_ms}ms"
        );
    }
}

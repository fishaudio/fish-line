/**
 * Synthesized stand-ins for call recordings and voice previews.
 *
 * Nothing is recorded or downloaded: each track is a soft, speech-like murmur
 * (a few harmonics shaped by vowel formants, one burst per syllable) rendered
 * into a small mono WAV. It follows the rhythm of the transcript, so players
 * and waveforms have something real to show.
 */
import type { CallDetail, Language, RecordingTrack } from "../lib/api";
import { hashString, seededRandom, timeOf } from "./util";

export interface AudioSegment {
  startMs: number;
  endMs: number;
  pitchHz: number;
}

export const SAMPLE_RATE = 8000;
export const MAX_TRACK_MS = 240_000;
export const PEAK_AMPLITUDE = 0.3;

export const CLONED_VOICE_HZ = 118;
export const ASSISTANT_VOICE_HZ = 150;
export const OTHER_PARTY_HZ = 205;
const PREVIEW_SECOND_VOICE_HZ = 190;
const PREVIEW_MS = 30_000;

const HARMONICS = 6;
/** First and second formant (Hz) of a few muffled vowels; syllables rotate through them. */
const VOWELS: readonly (readonly [number, number])[] = [
  [620, 1080],
  [330, 880],
  [480, 1240],
  [540, 800],
  [390, 1020],
];

/** Smooth attack and a longer decay, so a syllable never starts or stops with a click. */
function envelope(position: number): number {
  if (position < 0.22) return Math.sin((Math.PI / 2) * (position / 0.22)) ** 2;
  if (position > 0.5) return Math.cos((Math.PI / 2) * ((position - 0.5) / 0.5)) ** 2;
  return 1;
}

function harmonicWeight(frequency: number, [first, second]: readonly [number, number]): number {
  const peak = (center: number, width: number) => Math.exp(-(((frequency - center) / width) ** 2));
  const body = 0.3 / (1 + frequency / 400);
  return (body + peak(first, 170) + 0.5 * peak(second, 240)) / (1 + frequency / 1500);
}

function writeSyllable(
  out: Float32Array,
  startS: number,
  lengthS: number,
  pitchHz: number,
  glide: number,
  vowel: readonly [number, number],
  loudness: number,
): void {
  const first = Math.floor(startS * SAMPLE_RATE);
  const count = Math.min(Math.floor(lengthS * SAMPLE_RATE), out.length - first);
  if (count < 32) return;
  const weights: number[] = [];
  let weightSum = 0;
  for (let h = 1; h <= HARMONICS; h += 1) {
    const weight = harmonicWeight(h * pitchHz, vowel);
    weights.push(weight);
    weightSum += weight;
  }
  let phase = 0;
  for (let i = 0; i < count; i += 1) {
    const position = i / count;
    phase += (2 * Math.PI * pitchHz * (1 + glide * position)) / SAMPLE_RATE;
    let value = 0;
    for (let h = 0; h < HARMONICS; h += 1) value += weights[h] * Math.sin(phase * (h + 1));
    out[first + i] += (value / weightSum) * envelope(position) * loudness;
  }
}

/** Renders the murmur as floating-point samples; silence everywhere outside the segments. */
export function renderTrack(key: string, segments: AudioSegment[], totalMs: number): Float32Array {
  const total = Math.max(0, Math.min(totalMs, MAX_TRACK_MS));
  const out = new Float32Array(Math.ceil((total / 1000) * SAMPLE_RATE));
  const random = seededRandom(key);
  let vowel = 0;

  for (const segment of segments) {
    const start = Math.max(0, segment.startMs) / 1000;
    const end = Math.min(total, segment.endMs) / 1000;
    const span = end - start;
    let cursor = start;
    let leftInWord = 0;
    while (cursor < end - 0.09) {
      if (leftInWord === 0) {
        leftInWord = 1 + Math.floor(random() * 3);
        if (cursor > start) cursor += 0.05 + random() * 0.09;
      }
      const syllablesPerSecond = 3 + random() * 2;
      const slot = Math.min(1 / syllablesPerSecond, end - cursor);
      if (slot <= 0) break;
      // Pitch falls gently across a sentence, with a little wander per syllable.
      const progress = span > 0 ? (cursor - start) / span : 0;
      const pitch = segment.pitchHz * (1.04 - 0.08 * progress + (random() - 0.5) * 0.06);
      const glide = (random() - 0.5) * 0.06;
      const loudness = 0.55 + random() * 0.45;
      const voiced = slot * (0.8 + random() * 0.14);
      writeSyllable(out, cursor, voiced, pitch, glide, VOWELS[vowel % VOWELS.length], loudness);
      vowel += random() < 0.3 ? 2 : 1;
      cursor += slot;
      leftInWord -= 1;
    }
  }

  let loudest = 0;
  for (let i = 0; i < out.length; i += 1) loudest = Math.max(loudest, Math.abs(out[i]));
  if (loudest > 0) {
    const gain = PEAK_AMPLITUDE / loudest;
    for (let i = 0; i < out.length; i += 1) out[i] *= gain;
  }
  return out;
}

/** 16-bit mono PCM in a WAV container. */
export function encodeWav(samples: Float32Array): ArrayBuffer {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeTag = (offset: number, tag: string) => {
    for (let i = 0; i < tag.length; i += 1) view.setUint8(offset + i, tag.charCodeAt(i));
  };
  writeTag(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeTag(8, "WAVE");
  writeTag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per frame
  view.setUint16(34, 16, true); // bits per sample
  writeTag(36, "data");
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }
  return buffer;
}

const urlCache = new Map<string, string>();

/** A `blob:` URL for the rendered track, built once per key. */
export function buildTrackUrl(key: string, segments: AudioSegment[], totalMs: number): string {
  const cached = urlCache.get(key);
  if (cached) return cached;
  let url = `blob:demo/${key}`;
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    const wav = encodeWav(renderTrack(key, segments, totalMs));
    url = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
  }
  urlCache.set(key, url);
  return url;
}

function agentPitch(call: CallDetail): number {
  return call.used_cloned_voice ? CLONED_VOICE_HZ : ASSISTANT_VOICE_HZ;
}

/** Offsets of one role's turns from the start of the call (`created_at`). */
export function segmentsFor(call: CallDetail, role: string): AudioSegment[] {
  const startedAt = timeOf(call.created_at);
  const pitchHz =
    role === "user" ? OTHER_PARTY_HZ : role === "human" ? CLONED_VOICE_HZ : agentPitch(call);
  return call.transcript
    .filter((turn) => turn.role === role && turn.started_at && turn.ended_at)
    .map((turn) => ({
      startMs: timeOf(turn.started_at as string) - startedAt,
      endMs: timeOf(turn.ended_at as string) - startedAt,
      pitchHz,
    }));
}

/** One track per side of the call: the agent, the other party, and the owner after a transfer. */
export function buildRecordingTracks(call: CallDetail): RecordingTrack[] {
  const lastTurn = call.transcript.at(-1);
  const spanMs = lastTurn?.ended_at ? timeOf(lastTurn.ended_at) - timeOf(call.created_at) : 0;
  const totalMs = Math.min(MAX_TRACK_MS, call.duration_ms ?? spanMs);
  const roles = ["agent", "user"];
  if (call.transcript.some((turn) => turn.role === "human")) roles.push("human");
  return roles.map((role) => {
    const segments = segmentsFor(call, role);
    const fingerprint = hashString(JSON.stringify(segments)).toString(36);
    return {
      role,
      status: "ready",
      url: buildTrackUrl(`recording-${call.id}-${role}-${fingerprint}`, segments, totalMs),
      duration_ms: totalMs,
    };
  });
}

/** The 30-second two-voice preview: seven turns, the cloned voice first. */
export function previewSegments(language: Language): AudioSegment[] {
  const random = seededRandom(`preview-layout-${language}`);
  const turns = 7;
  const gapMs = 450;
  const leadMs = 300;
  const weights = Array.from({ length: turns }, () => 0.7 + random() * 0.6);
  const speechMs = PREVIEW_MS - 2 * leadMs - (turns - 1) * gapMs;
  const scale = speechMs / weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = leadMs;
  return weights.map((weight, index) => {
    const startMs = Math.round(cursor);
    const endMs = Math.round(cursor + weight * scale);
    cursor = endMs + gapMs;
    return { startMs, endMs, pitchHz: index % 2 === 0 ? CLONED_VOICE_HZ : PREVIEW_SECOND_VOICE_HZ };
  });
}

export function buildPreviewUrl(language: Language): string {
  return buildTrackUrl(`preview-${language}`, previewSegments(language), PREVIEW_MS);
}

import { useQuery } from "@tanstack/react-query";

import { resolveApiMediaUrl } from "./api";

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

/** Recordings above this size are not decoded for a waveform; the lane draws flat bars instead. */
const MAX_DECODE_BYTES = 48 * 1024 * 1024;

async function decodeBuffer(buffer: ArrayBuffer): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === "function") {
    try {
      const offline = new OfflineAudioContext(1, 1, 16_000);
      return await offline.decodeAudioData(buffer.slice(0));
    } catch {
      // Some engines refuse OfflineAudioContext decoding for certain codecs (e.g. Opus);
      // fall through to a regular AudioContext.
    }
  }
  const Ctor = audioContextCtor();
  if (!Ctor) return null;
  const context = new Ctor();
  try {
    return await context.decodeAudioData(buffer.slice(0));
  } finally {
    if ("close" in context && typeof context.close === "function") void context.close();
  }
}

function normalizePeaks(peaks: number[]): number[] {
  const top = Math.max(...peaks, 0.0001);
  // Mild perceptual gamma (0.7) keeps silence flat while making quieter speech clearly legible.
  return peaks.map((peak) => (peak <= 0 ? 0 : Math.pow(peak / top, 0.7)));
}

/**
 * Returns true when an un-normalised track is a steady low-level ambient bed
 * (for example the continuous `phone_line` background noise track published by
 * LiveKit alongside the agent's speech track) rather than speech with pauses.
 */
export function isSteadyAmbientTrack(rawPeaks: readonly number[]): boolean {
  if (rawPeaks.length === 0) return true;
  let top = 0;
  for (const peak of rawPeaks) if (peak > top) top = peak;
  if (top <= 0.0001) return true;
  if (top >= 0.08) return false;
  const sorted = [...rawPeaks].sort((a, b) => a - b);
  const p25 = sorted[Math.floor(sorted.length * 0.25)] ?? 0;
  return p25 / top > 0.25;
}

/**
 * Combines multiple raw peak arrays belonging to the same speaker role into a
 * single normalised waveform, ignoring steady ambient noise-bed tracks whenever
 * at least one speech track is present.
 */
export function mergeRawPeakTracks(rawTracks: readonly (readonly number[])[]): number[] | null {
  const valid = rawTracks.filter((track) => track.length > 0);
  if (valid.length === 0) return null;
  const speech = valid.length > 1 ? valid.filter((track) => !isSteadyAmbientTrack(track)) : valid;
  const chosen = speech.length > 0 ? speech : valid;
  const bars = Math.max(...chosen.map((track) => track.length));
  const merged = Array.from({ length: bars }, () => 0);
  for (const track of chosen) {
    for (let i = 0; i < track.length; i += 1) {
      if (track[i] > merged[i]) merged[i] = track[i];
    }
  }
  return normalizePeaks(merged);
}

/**
 * Decodes an audio URL and returns un-normalised linear peak amplitudes (0..1)
 * per bar, or `null` when decoding is unavailable or the file exceeds the size cap.
 */
export async function computeRawPeaks(url: string, bars = 72): Promise<number[] | null> {
  const target = resolveApiMediaUrl(url);
  const response = target.credentials
    ? await fetch(target.url, { credentials: "include" })
    : await fetch(target.url);
  if (!response.ok) return null;
  const buffer = await response.arrayBuffer();
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_DECODE_BYTES) return null;
  const audio = await decodeBuffer(buffer);
  if (!audio) return null;
  const data = audio.getChannelData(0);
  const block = Math.max(1, Math.floor(data.length / bars));
  const peaks: number[] = [];
  for (let i = 0; i < bars; i += 1) {
    let max = 0;
    const end = Math.min((i + 1) * block, data.length);
    for (let j = i * block; j < end; j += 1) max = Math.max(max, Math.abs(data[j]));
    peaks.push(max);
  }
  return peaks;
}

/**
 * Decodes an audio URL and reduces it to `bars` normalised peaks (0..1) for a
 * waveform. Resolves `null` where decoding is unavailable or the file is too
 * large to decode in the browser.
 */
export async function computePeaks(url: string, bars = 72): Promise<number[] | null> {
  const raw = await computeRawPeaks(url, bars);
  return raw ? normalizePeaks(raw) : null;
}

/**
 * Decodes one or more track URLs belonging to the same speaker and merges them
 * into a single normalised waveform, suppressing ambient background-sound beds
 * when a speech track is also present.
 */
export async function computeMergedPeaks(
  urls: readonly string[],
  bars = 72,
): Promise<number[] | null> {
  if (urls.length === 0) return null;
  if (urls.length === 1) return computePeaks(urls[0], bars);
  const results = await Promise.all(urls.map((url) => computeRawPeaks(url, bars).catch(() => null)));
  const decoded = results.filter((peaks): peaks is number[] => peaks !== null);
  return mergeRawPeakTracks(decoded);
}

/** Waveform peaks for an audio URL, cached per URL. `undefined` while loading or unavailable. */
export function useAudioPeaks(url: string | null | undefined, bars = 72): number[] | undefined {
  const query = useQuery({
    queryKey: ["audio-peaks", url, bars],
    queryFn: () => computePeaks(url as string, bars).catch(() => null),
    enabled: Boolean(url),
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: false,
  });
  return query.data ?? undefined;
}

/** Waveform peaks for one speaker lane that may span multiple underlying audio tracks. */
export function useMergedAudioPeaks(urls: readonly string[], bars = 72): number[] | undefined {
  const key = urls.join("\n");
  const query = useQuery({
    queryKey: ["audio-peaks-merged", key, bars],
    queryFn: () => computeMergedPeaks(urls, bars).catch(() => null),
    enabled: urls.length > 0,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: false,
  });
  return query.data ?? undefined;
}

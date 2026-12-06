import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildPreviewUrl,
  buildRecordingTracks,
  buildTrackUrl,
  encodeWav,
  MAX_TRACK_MS,
  previewSegments,
  renderTrack,
  SAMPLE_RATE,
  segmentsFor,
  type AudioSegment,
} from "./audio";
import { createDemoState } from "./fixtures";

const SEGMENTS: AudioSegment[] = [
  { startMs: 500, endMs: 3500, pitchHz: 118 },
  { startMs: 4200, endMs: 6000, pitchHz: 205 },
];

function peakOf(samples: Float32Array, fromMs = 0, toMs = Infinity): number {
  const from = Math.floor((fromMs / 1000) * SAMPLE_RATE);
  const to = Math.min(samples.length, Math.ceil((toMs / 1000) * SAMPLE_RATE));
  let peak = 0;
  for (let i = from; i < to; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
  return peak;
}

/** The shared test setup may stub object URLs; each test here decides for itself. */
const urlApi = URL as unknown as { createObjectURL?: (blob: Blob) => string };
const originalCreateObjectURL = urlApi.createObjectURL;

function stubObjectUrls(create?: (blob: Blob) => string): void {
  urlApi.createObjectURL = create;
}

afterEach(() => {
  urlApi.createObjectURL = originalCreateObjectURL;
});

describe("renderTrack", () => {
  const samples = renderTrack("test-track", SEGMENTS, 7000);

  it("is quiet speech inside the segments and silence outside them", () => {
    expect(samples).toHaveLength(7 * SAMPLE_RATE);
    expect(peakOf(samples)).toBeCloseTo(0.3, 5);
    expect(peakOf(samples, 0, 500)).toBe(0);
    expect(peakOf(samples, 3500, 4200)).toBe(0);
    expect(peakOf(samples, 6000)).toBe(0);
    expect(peakOf(samples, 500, 3500)).toBeGreaterThan(0.15);
    expect(peakOf(samples, 4200, 6000)).toBeGreaterThan(0.15);
  });

  it("never jumps: every burst is ramped in and out", () => {
    let steepest = 0;
    for (let i = 1; i < samples.length; i += 1) {
      steepest = Math.max(steepest, Math.abs(samples[i] - samples[i - 1]));
    }
    expect(steepest).toBeLessThan(0.2);
  });

  it("has three to five syllables a second, with gaps between them", () => {
    // Count bursts in the first, three-second segment from a 10 ms loudness envelope.
    const window = SAMPLE_RATE / 100;
    let bursts = 0;
    let voiced = false;
    for (let start = 0.5 * SAMPLE_RATE; start < 3.5 * SAMPLE_RATE; start += window) {
      let peak = 0;
      for (let i = start; i < start + window; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
      if (!voiced && peak > 0.08) {
        bursts += 1;
        voiced = true;
      } else if (voiced && peak < 0.04) {
        voiced = false;
      }
    }
    expect(bursts).toBeGreaterThanOrEqual(8);
    expect(bursts).toBeLessThanOrEqual(15);
  });

  it("is the same for the same key and different for another", () => {
    expect(renderTrack("test-track", SEGMENTS, 7000)).toEqual(samples);
    expect(renderTrack("other-track", SEGMENTS, 7000)).not.toEqual(samples);
  });

  it("caps the length at four minutes", () => {
    const long = renderTrack("long", [{ startMs: 0, endMs: 2000, pitchHz: 150 }], 600_000);
    expect(long).toHaveLength((MAX_TRACK_MS / 1000) * SAMPLE_RATE);
  });
});

describe("encodeWav", () => {
  it("writes 16-bit mono PCM at 8 kHz", () => {
    const view = new DataView(encodeWav(new Float32Array([0, 0.3, -0.3, 2])));
    const tag = (offset: number) =>
      String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(offset + i)));
    expect(view.byteLength).toBe(44 + 8);
    expect([tag(0), tag(8), tag(12), tag(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(8000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(8);
    expect(view.getInt16(46, true)).toBe(Math.round(0.3 * 32767));
    expect(view.getInt16(48, true)).toBe(-Math.round(0.3 * 32767));
    expect(view.getInt16(50, true)).toBe(32767);
  });
});

describe("track URLs", () => {
  it("falls back to a placeholder where object URLs do not exist", () => {
    stubObjectUrls();
    expect(buildTrackUrl("plain-key", SEGMENTS, 7000)).toBe("blob:demo/plain-key");
    expect(buildPreviewUrl("en")).toBe("blob:demo/preview-en");
    expect(buildPreviewUrl("es")).toBe("blob:demo/preview-es");
  });

  it("builds a WAV blob once per key where they do", () => {
    const createObjectURL = vi.fn((blob: Blob) => `blob:wav/${blob.size}`);
    stubObjectUrls(createObjectURL);
    const url = buildTrackUrl("real-key", SEGMENTS, 7000);
    expect(url).toBe(`blob:wav/${44 + 7 * SAMPLE_RATE * 2}`);
    expect(createObjectURL.mock.calls[0][0].type).toBe("audio/wav");
    expect(buildTrackUrl("real-key", SEGMENTS, 7000)).toBe(url);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
  });
});

describe("demo tracks", () => {
  const state = createDemoState(new Date("2026-12-04T18:00:00Z").getTime());
  const call = (id: string) => state.calls.find((item) => item.id === id)!;

  it("lays a call's turns out from the start of the call, one voice per side", () => {
    const mom = call("call_inbound_mom");
    const agent = segmentsFor(mom, "agent");
    const user = segmentsFor(mom, "user");
    const human = segmentsFor(mom, "human");
    expect(agent[0]).toMatchObject({ startMs: 0, pitchHz: 150 });
    expect(user.every((segment) => segment.pitchHz === 205)).toBe(true);
    expect(human.map((segment) => segment.pitchHz)).toEqual([118, 118]);
    expect(segmentsFor(call("call_xfinity_bill"), "agent")[0].pitchHz).toBe(118);
    expect(user.at(-1)?.endMs).toBe(mom.duration_ms);

    stubObjectUrls();
    const tracks = buildRecordingTracks(mom);
    expect(tracks.map((track) => track.role)).toEqual(["agent", "user", "human"]);
    expect(new Set(tracks.map((track) => track.url)).size).toBe(3);
    expect(tracks[0].url).toMatch(/^blob:demo\/recording-call_inbound_mom-agent-/);
    expect(tracks.every((track) => track.duration_ms === mom.duration_ms)).toBe(true);
  });

  it("fills thirty seconds of preview with seven turns of two voices", () => {
    for (const language of ["en", "es"] as const) {
      const segments = previewSegments(language);
      expect(segments).toHaveLength(7);
      const pitches = segments.map((segment) => segment.pitchHz);
      expect(pitches).toEqual([118, 190, 118, 190, 118, 190, 118]);
      expect(segments[0].startMs).toBe(300);
      expect(segments.at(-1)?.endMs).toBeLessThanOrEqual(30_000);
      expect(segments.at(-1)?.endMs).toBeGreaterThan(29_000);
      segments.slice(1).forEach((segment, index) => {
        expect(segment.startMs).toBeGreaterThan(segments[index].endMs);
      });
    }
    expect(previewSegments("en")).not.toEqual(previewSegments("es"));
  });
});

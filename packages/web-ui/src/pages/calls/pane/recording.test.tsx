import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../../lib/api";
import { fetchMe } from "../../../lib/api";
import { isSteadyAmbientTrack, mergeRawPeakTracks } from "../../../lib/audio";
import { enterDemo, leaveDemo, renderWithProviders } from "../../../test/render";
import { CallPane } from "../CallPane";
import { playableLanes } from "./Recording";

const CALL = "call_xfinity_bill";
const MINUTE = 60_000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  enterDemo(`/calls/${CALL}`);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  leaveDemo();
});

async function openRecording(): Promise<HTMLElement> {
  renderWithProviders(<CallPane callId={CALL} me={await fetchMe()} />);
  return screen.findByRole("button", { name: "Play recording" });
}

/** The browser refuses to play, as it does when a signed link has expired. */
function refusePlayback() {
  vi.spyOn(window.HTMLMediaElement.prototype, "play").mockRejectedValue(
    new DOMException("The media could not be loaded.", "NotSupportedError"),
  );
}

describe("the recording player", () => {
  it("reads the track links again when playback fails on links read a while ago", async () => {
    const getCallRecording = vi.spyOn(api, "getCallRecording");
    const play = await openRecording();
    expect(getCallRecording).toHaveBeenCalledTimes(1);

    // The pane stays open long enough for the signed links to run out.
    vi.setSystemTime(Date.now() + 6 * MINUTE);
    refusePlayback();
    fireEvent.click(play);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The recording could not be played. Try again.",
    );
    await waitFor(() => expect(getCallRecording).toHaveBeenCalledTimes(2));
  });

  it("does not re-read fresh links when a file simply cannot be played", async () => {
    const getCallRecording = vi.spyOn(api, "getCallRecording");
    const play = await openRecording();

    refusePlayback();
    fireEvent.click(play);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The recording could not be played. Try again.",
    );
    expect(await screen.findByRole("button", { name: "Play recording" })).toBeInTheDocument();
    expect(getCallRecording).toHaveBeenCalledTimes(1);
  });

  it("draws a long track without downloading it for a waveform", async () => {
    const long = "https://media.example/agent-long.wav";
    const short = "https://media.example/caller-short.wav";
    vi.spyOn(api, "getCallRecording").mockResolvedValue({
      call_id: CALL,
      status: "ready",
      tracks: [
        { role: "agent", status: "ready", url: long, duration_ms: 45 * MINUTE },
        { role: "user", status: "ready", url: short, duration_ms: 3 * MINUTE },
      ],
    });
    const fetched = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));

    await openRecording();
    // Both lanes are there and can be played; only the short one is decoded.
    expect(screen.getAllByRole("slider")).toHaveLength(2);
    await waitFor(() => expect(fetched).toHaveBeenCalledWith(short));
    expect(fetched).not.toHaveBeenCalledWith(long);
  });

  it("prefers proxy_url over raw url and fetches API recording tracks with session credentials", async () => {
    const signed = "https://r2.example.com/signed-agent.ogg";
    const proxied = `https://api.example.com/api/v1/calls/${CALL}/recording/tracks/0`;
    vi.spyOn(api, "getCallRecording").mockResolvedValue({
      call_id: CALL,
      status: "ready",
      tracks: [
        { role: "agent", status: "ready", url: signed, proxy_url: proxied, duration_ms: 18_000 },
      ],
    });
    const fetched = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));

    await openRecording();
    await waitFor(() =>
      expect(fetched).toHaveBeenCalledWith(`/api/v1/calls/${CALL}/recording/tracks/0`, {
        credentials: "include",
      }),
    );
    expect(fetched).not.toHaveBeenCalledWith(signed);
  });

  it("merges duplicate role tracks (speech + background sound) into one speaker lane and filters ambient bed peaks", async () => {
    const userUrl = `/api/v1/calls/${CALL}/recording/tracks/0`;
    const bedUrl = `/api/v1/calls/${CALL}/recording/tracks/1`;
    const speechUrl = `/api/v1/calls/${CALL}/recording/tracks/2`;
    const tracks: api.RecordingTrack[] = [
      { role: "user", status: "complete", url: null, proxy_url: userUrl, duration_ms: 160_000 },
      { role: "agent", status: "complete", url: null, proxy_url: bedUrl, duration_ms: 165_000 },
      { role: "agent", status: "complete", url: null, proxy_url: speechUrl, duration_ms: 166_000 },
    ];

    const lanes = playableLanes(tracks, "Caller");
    expect(lanes).toEqual([
      { role: "user", label: "Caller", urls: [userUrl], durationMs: 160_000 },
      { role: "agent", label: "Your agent", urls: [bedUrl, speechUrl], durationMs: 166_000 },
    ]);

    vi.spyOn(api, "getCallRecording").mockResolvedValue({
      call_id: CALL,
      status: "complete",
      tracks,
    });
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));

    await openRecording();
    // Only two speaker lanes appear (never a third duplicate "Your agent" lane).
    expect(screen.getAllByRole("slider")).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Mute Your agent" })).toHaveLength(1);

    // Steady low-level noise bed is excluded when merging raw peaks with real speech.
    const steadyBed = [0.009, 0.011, 0.01, 0.008, 0.01, 0.009, 0.011, 0.01];
    const speech = [0, 0, 0.65, 0.42, 0, 0, 0.8, 0];
    expect(isSteadyAmbientTrack(steadyBed)).toBe(true);
    expect(isSteadyAmbientTrack(speech)).toBe(false);
    const merged = mergeRawPeakTracks([steadyBed, speech]);
    expect(merged).not.toBeNull();
    expect(merged![0]).toBe(0);
    expect(merged![1]).toBe(0);
    expect(merged![6]).toBeCloseTo(1, 5);
  });
});

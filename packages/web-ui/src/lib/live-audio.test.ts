import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setDemoModeForTests } from "./demo-mode";
import {
  connectLiveAudio,
  LiveAudioAborted,
  type LiveAudioLevels,
  type LiveAudioStatus,
} from "./live-audio";

interface FakeRoom {
  localParticipant: {
    setMicrophoneEnabled: ReturnType<typeof vi.fn>;
    publishTrack: ReturnType<typeof vi.fn>;
  };
  canPlaybackAudio: boolean;
  connect: ReturnType<typeof vi.fn>;
  startAudio: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  emit(event: string, ...args: unknown[]): void;
}

const rooms = vi.hoisted(() => [] as FakeRoom[]);
const microphone = vi.hoisted(() => ({
  create: vi.fn(),
  tracks: [] as { stop: ReturnType<typeof vi.fn> }[],
}));

// The real LiveKit path, with the SDK replaced by a recording stand-in.
vi.mock("livekit-client", () => {
  class Room implements FakeRoom {
    private handlers = new Map<string, (...args: unknown[]) => void>();
    localParticipant = {
      setMicrophoneEnabled: vi.fn(async () => undefined),
      publishTrack: vi.fn(async () => undefined),
    };
    canPlaybackAudio = true;
    connect = vi.fn(async () => undefined);
    startAudio = vi.fn(async () => undefined);
    disconnect = vi.fn(async () => undefined);
    constructor() {
      rooms.push(this);
    }
    on(event: string, handler: (...args: unknown[]) => void) {
      this.handlers.set(event, handler);
      return this;
    }
    removeAllListeners() {
      this.handlers.clear();
    }
    emit(event: string, ...args: unknown[]) {
      this.handlers.get(event)?.(...args);
    }
  }
  return {
    Room,
    createLocalAudioTrack: microphone.create,
    RoomEvent: {
      TrackSubscribed: "trackSubscribed",
      TrackUnsubscribed: "trackUnsubscribed",
      ActiveSpeakersChanged: "activeSpeakersChanged",
      AudioPlaybackStatusChanged: "audioPlaybackChanged",
      Reconnecting: "reconnecting",
      Reconnected: "reconnected",
      Disconnected: "disconnected",
    },
    Track: { Kind: { Audio: "audio" } },
  };
});

function recorder() {
  const statuses: LiveAudioStatus[] = [];
  const levels: LiveAudioLevels[] = [];
  return {
    statuses,
    levels,
    handlers: {
      onStatus: (status: LiveAudioStatus) => statuses.push(status),
      onLevels: (next: LiveAudioLevels) => levels.push(next),
    },
  };
}

function audioTrack() {
  const element = document.createElement("audio");
  return { kind: "audio", attach: () => element, detach: () => [element], element };
}

const getUserMedia = vi.fn();

beforeEach(() => {
  rooms.length = 0;
  microphone.tracks.length = 0;
  microphone.create.mockReset();
  microphone.create.mockImplementation(async () => {
    const track = { stop: vi.fn() };
    microphone.tracks.push(track);
    return track;
  });
  getUserMedia.mockReset();
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  setDemoModeForTests(false);
});

afterEach(() => {
  setDemoModeForTests(null);
  document.querySelectorAll("[data-live-audio-sink]").forEach((node) => node.remove());
});

describe("connectLiveAudio over LiveKit", () => {
  it("listens read-only: joins the room without ever opening the microphone", async () => {
    const seen = recorder();
    const session = await connectLiveAudio(
      { mode: "listen", livekitUrl: "wss://livekit.example", token: "listen-token", callId: "c1" },
      seen.handlers,
    );
    const room = rooms[0];

    expect(room.connect).toHaveBeenCalledWith("wss://livekit.example", "listen-token", {
      autoSubscribe: true,
    });
    expect(microphone.create).not.toHaveBeenCalled();
    expect(room.localParticipant.publishTrack).not.toHaveBeenCalled();
    expect(room.localParticipant.setMicrophoneEnabled).not.toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(seen.statuses).toEqual(["connecting", "connected"]);

    // Muting silences playback on this device; it still does not touch the microphone.
    const track = audioTrack();
    room.emit("trackSubscribed", track);
    await session.setMuted(true);
    expect(track.element.muted).toBe(true);
    await session.setMuted(false);
    expect(track.element.muted).toBe(false);
    expect(room.localParticipant.setMicrophoneEnabled).not.toHaveBeenCalled();

    session.disconnect();
    expect(room.disconnect).toHaveBeenCalled();
    expect(seen.statuses.at(-1)).toBe("disconnected");
    expect(document.querySelector("[data-live-audio-sink]")).toBeNull();
  });

  it("talks two-way: publishes the microphone and mute stops sending it", async () => {
    const seen = recorder();
    const session = await connectLiveAudio(
      { mode: "talk", livekitUrl: "wss://livekit.example", token: "talk-token" },
      seen.handlers,
    );
    const room = rooms[0];

    // The microphone is opened first and published once the room is joined.
    expect(microphone.create).toHaveBeenCalledTimes(1);
    expect(room.localParticipant.publishTrack).toHaveBeenCalledWith(microphone.tracks[0]);
    expect(microphone.create.mock.invocationCallOrder[0]).toBeLessThan(
      room.connect.mock.invocationCallOrder[0],
    );
    await session.setMuted(true);
    expect(room.localParticipant.setMicrophoneEnabled).toHaveBeenLastCalledWith(false);
    session.disconnect();
    expect(microphone.tracks[0].stop).toHaveBeenCalled();
  });

  it("leaves for good when stopped while the microphone prompt is still open", async () => {
    const seen = recorder();
    const controller = new AbortController();
    let allow: (track: { stop: ReturnType<typeof vi.fn> }) => void = () => undefined;
    microphone.create.mockImplementation(
      () =>
        new Promise((resolve) => {
          allow = resolve;
        }),
    );
    const attempt = connectLiveAudio(
      { mode: "talk", livekitUrl: "wss://livekit.example", token: "t", signal: controller.signal },
      seen.handlers,
    );
    await vi.waitFor(() => expect(microphone.create).toHaveBeenCalled());

    controller.abort();
    const late = { stop: vi.fn() };
    allow(late);

    await expect(attempt).rejects.toBeInstanceOf(LiveAudioAborted);
    expect(rooms[0].connect).not.toHaveBeenCalled();
    expect(rooms[0].localParticipant.publishTrack).not.toHaveBeenCalled();
    expect(late.stop).toHaveBeenCalled();
    expect(document.querySelector("[data-live-audio-sink]")).toBeNull();
  });

  it("says when the browser is holding playback, and resumes on request", async () => {
    const blocked: boolean[] = [];
    const seen = recorder();
    const pending = connectLiveAudio(
      { mode: "listen", livekitUrl: "wss://livekit.example", token: "t" },
      {
        ...seen.handlers,
        onStatus: (status) => {
          seen.statuses.push(status);
          if (status === "connecting") {
            rooms[0].canPlaybackAudio = false;
            rooms[0].startAudio.mockRejectedValueOnce(new Error("NotAllowedError"));
          }
        },
        onPlaybackBlocked: (value) => blocked.push(value),
      },
    );
    const session = await pending;
    expect(blocked.at(-1)).toBe(true);

    rooms[0].canPlaybackAudio = true;
    await session.resumeAudio();
    expect(blocked.at(-1)).toBe(false);
    session.disconnect();
  });

  it("reports who is speaking and goes quiet when the room closes", async () => {
    const seen = recorder();
    await connectLiveAudio(
      { mode: "listen", livekitUrl: "wss://livekit.example", token: "t" },
      seen.handlers,
    );
    const room = rooms[0];

    room.emit("activeSpeakersChanged", [
      { isLocal: false, isAgent: true, identity: "agent-1", audioLevel: 0.6 },
      { isLocal: false, isAgent: false, identity: "sip_14155550100", audioLevel: 0.4 },
    ]);
    expect(seen.levels.at(-1)).toEqual({ agent: 0.6, caller: 0.4, you: 0 });

    room.emit("disconnected");
    expect(seen.levels.at(-1)).toEqual({ agent: 0, caller: 0, you: 0 });
    expect(seen.statuses.at(-1)).toBe("disconnected");
  });

  it("surfaces a failed join and leaves nothing behind", async () => {
    const seen = recorder();
    const attempt = connectLiveAudio(
      { mode: "listen", livekitUrl: "wss://livekit.example", token: "expired" },
      {
        ...seen.handlers,
        onStatus: (status) => {
          seen.statuses.push(status);
          // Fail the join once the stand-in room exists.
          if (status === "connecting") rooms[0].connect.mockRejectedValueOnce(new Error("token expired"));
        },
      },
    );

    await expect(attempt).rejects.toThrow("token expired");
    expect(seen.statuses).toEqual(["connecting", "error"]);
    expect(document.querySelector("[data-live-audio-sink]")).toBeNull();
  });
});

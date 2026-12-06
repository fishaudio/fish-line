import { isDemoMode } from "./demo-mode";

/**
 * Live call audio over LiveKit WebRTC.
 *
 * - `listen` joins an active call read-only: it subscribes to the audio tracks
 *   and never publishes anything, so the microphone is never requested.
 *   Muting silences playback on this device only.
 * - `talk` is a two-way browser conversation (voice setup and self-test): it
 *   publishes the microphone, and muting stops sending it.
 */
export type LiveAudioMode = "listen" | "talk";

export type LiveAudioStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

/** Speaking levels from 0 (silent) to 1, per side of the conversation. */
export interface LiveAudioLevels {
  /** The AI agent. */
  agent: number;
  /** The other party on the phone line. */
  caller: number;
  /** This browser's microphone (always 0 in `listen` mode). */
  you: number;
}

export const SILENT_LEVELS: LiveAudioLevels = { agent: 0, caller: 0, you: 0 };

export interface LiveAudioHandlers {
  onStatus(status: LiveAudioStatus, detail?: string): void;
  onLevels(levels: LiveAudioLevels): void;
  /**
   * Called when the browser refuses to play sound until the person interacts
   * with the page (`true`), and again once sound is playing (`false`).
   */
  onPlaybackBlocked?(blocked: boolean): void;
}

export interface LiveAudioOptions {
  livekitUrl: string;
  token: string;
  mode: LiveAudioMode;
  /** The call being listened to; the demo preview uses it to follow the simulated call. */
  callId?: string;
  /** Aborting leaves the room, also while the join is still in progress. */
  signal?: AbortSignal;
}

export interface LiveAudioSession {
  setMuted(muted: boolean): Promise<void>;
  /** Starts playback after the browser blocked it; call it from a click. */
  resumeAudio(): Promise<void>;
  disconnect(): void;
}

/** Thrown when a join was abandoned through `options.signal`. */
export class LiveAudioAborted extends Error {
  constructor() {
    super("Live audio was stopped before it connected.");
    this.name = "LiveAudioAborted";
  }
}

export async function connectLiveAudio(
  options: LiveAudioOptions,
  handlers: LiveAudioHandlers,
): Promise<LiveAudioSession> {
  if (isDemoMode()) {
    const demo = await import("../demo/live-audio");
    return demo.connectDemoLiveAudio(options, handlers);
  }
  return connectLiveKit(options, handlers);
}

async function connectLiveKit(
  options: LiveAudioOptions,
  handlers: LiveAudioHandlers,
): Promise<LiveAudioSession> {
  const { Room, RoomEvent, Track, createLocalAudioTrack } = await import("livekit-client");
  const { signal } = options;
  if (signal?.aborted) throw new LiveAudioAborted();

  const listenOnly = options.mode === "listen";
  const room = new Room({ adaptiveStream: true, dynacast: true });
  const sink = document.createElement("div");
  sink.hidden = true;
  sink.dataset.liveAudioSink = options.mode;
  document.body.appendChild(sink);

  let muted = false;
  let closed = false;
  let microphone: Awaited<ReturnType<typeof createLocalAudioTrack>> | null = null;

  const applyPlaybackMute = () => {
    for (const element of Array.from(sink.querySelectorAll("audio"))) {
      element.muted = listenOnly && muted;
    }
  };

  const cleanup = () => {
    if (closed) return;
    closed = true;
    signal?.removeEventListener("abort", onAbort);
    room.removeAllListeners();
    microphone?.stop();
    sink.remove();
  };

  // Leaving must work at any moment, including while the join or the
  // microphone prompt is still pending.
  function onAbort() {
    cleanup();
    void room.disconnect();
  }
  signal?.addEventListener("abort", onAbort, { once: true });

  const ensureActive = () => {
    if (signal?.aborted || closed) throw new LiveAudioAborted();
  };

  room.on(RoomEvent.TrackSubscribed, (track) => {
    if (track.kind !== Track.Kind.Audio) return;
    const element = track.attach();
    element.autoplay = true;
    sink.appendChild(element);
    applyPlaybackMute();
  });
  room.on(RoomEvent.TrackUnsubscribed, (track) => {
    if (track.kind !== Track.Kind.Audio) return;
    for (const element of track.detach()) element.remove();
  });
  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    const levels: LiveAudioLevels = { ...SILENT_LEVELS };
    for (const speaker of speakers) {
      const level = Math.max(0.15, Math.min(1, speaker.audioLevel ?? 0));
      if (speaker.isLocal) levels.you = Math.max(levels.you, level);
      else if (speaker.isAgent || /agent/i.test(speaker.identity)) {
        levels.agent = Math.max(levels.agent, level);
      } else levels.caller = Math.max(levels.caller, level);
    }
    handlers.onLevels(levels);
  });
  room.on(RoomEvent.AudioPlaybackStatusChanged, () => {
    handlers.onPlaybackBlocked?.(!room.canPlaybackAudio);
  });
  room.on(RoomEvent.Reconnecting, () => handlers.onStatus("reconnecting"));
  room.on(RoomEvent.Reconnected, () => handlers.onStatus("connected"));
  room.on(RoomEvent.Disconnected, () => {
    handlers.onLevels(SILENT_LEVELS);
    handlers.onStatus("disconnected");
    cleanup();
  });

  handlers.onStatus("connecting");
  try {
    // Two-way calls open the microphone before joining, so an unanswered or
    // refused permission prompt never leaves the agent talking in a room that
    // nobody can hang up. Read-only listening must never touch the microphone.
    if (!listenOnly) {
      microphone = await createLocalAudioTrack();
      ensureActive();
    }
    await room.connect(options.livekitUrl, options.token, { autoSubscribe: true });
    ensureActive();
    if (microphone) {
      await room.localParticipant.publishTrack(microphone);
      ensureActive();
    }
    // Browsers may hold playback until a click; the bar offers "Turn on sound" then.
    await room.startAudio().catch(() => undefined);
    handlers.onPlaybackBlocked?.(!room.canPlaybackAudio);
    handlers.onStatus("connected");
  } catch (error) {
    const aborted = error instanceof LiveAudioAborted || Boolean(signal?.aborted);
    // A microphone granted after leaving arrives when cleanup has already run.
    microphone?.stop();
    cleanup();
    void room.disconnect();
    if (aborted) throw new LiveAudioAborted();
    const detail = error instanceof Error ? error.message : "Unable to join the live audio room";
    handlers.onStatus("error", detail);
    throw error instanceof Error ? error : new Error(detail);
  }

  return {
    async setMuted(next: boolean) {
      muted = next;
      if (listenOnly) {
        applyPlaybackMute();
        return;
      }
      await room.localParticipant.setMicrophoneEnabled(!next);
    },
    async resumeAudio() {
      await room.startAudio();
      handlers.onPlaybackBlocked?.(!room.canPlaybackAudio);
    },
    disconnect() {
      if (closed) return;
      void room.disconnect();
      handlers.onLevels(SILENT_LEVELS);
      handlers.onStatus("disconnected");
      cleanup();
    },
  };
}

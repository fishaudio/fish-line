import { useCallback, useEffect, useRef, useState } from "react";

import {
  connectLiveAudio,
  LiveAudioAborted,
  SILENT_LEVELS,
  type LiveAudioLevels,
  type LiveAudioOptions,
  type LiveAudioSession,
  type LiveAudioStatus,
} from "./live-audio";

export interface LiveAudioState {
  /** `idle` until `start` is called; then the connection status. */
  status: "idle" | LiveAudioStatus;
  levels: LiveAudioLevels;
  muted: boolean;
  /** The browser is holding playback until a click; `resume` from a button starts it. */
  blocked: boolean;
  error: string | null;
}

const IDLE: LiveAudioState = {
  status: "idle",
  levels: SILENT_LEVELS,
  muted: false,
  blocked: false,
  error: null,
};

/**
 * One live audio connection for a component: `start` joins, `stop` leaves, and
 * the connection is closed automatically when the component unmounts. Leaving
 * also works while a join is still in progress.
 */
export function useLiveAudio(): LiveAudioState & {
  start(options: Omit<LiveAudioOptions, "signal">): Promise<void>;
  setMuted(muted: boolean): void;
  resume(): void;
  stop(): void;
} {
  const [state, setState] = useState<LiveAudioState>(IDLE);
  const sessionRef = useRef<LiveAudioSession | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // What the person last asked for; applied as soon as a session exists.
  const wantedMute = useRef(false);

  const leave = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    sessionRef.current?.disconnect();
    sessionRef.current = null;
  }, []);

  const stop = useCallback(() => {
    leave();
    setState((prev) =>
      prev.status === "idle" || prev.status === "error"
        ? prev
        : { ...prev, status: "disconnected", levels: SILENT_LEVELS, blocked: false },
    );
  }, [leave]);

  const start = useCallback(
    async (options: Omit<LiveAudioOptions, "signal">) => {
      leave();
      const controller = new AbortController();
      abortRef.current = controller;
      const current = () => abortRef.current === controller;
      wantedMute.current = false;
      setState({ ...IDLE, status: "connecting" });
      try {
        const session = await connectLiveAudio(
          { ...options, signal: controller.signal },
          {
            onStatus(status, detail) {
              if (!current()) return;
              setState((prev) => ({
                ...prev,
                status,
                error: status === "error" ? (detail ?? "The audio connection failed.") : prev.error,
                levels: status === "connected" ? prev.levels : SILENT_LEVELS,
              }));
            },
            onLevels(levels) {
              if (!current()) return;
              setState((prev) => (prev.status === "connected" ? { ...prev, levels } : prev));
            },
            onPlaybackBlocked(blocked) {
              if (!current()) return;
              setState((prev) => (prev.blocked === blocked ? prev : { ...prev, blocked }));
            },
          },
        );
        if (!current()) {
          session.disconnect();
          return;
        }
        sessionRef.current = session;
        // Mute pressed while connecting must hold once the audio arrives.
        if (wantedMute.current) void session.setMuted(true);
      } catch (error) {
        if (!current() || error instanceof LiveAudioAborted) return;
        setState({
          ...IDLE,
          status: "error",
          error: error instanceof Error ? error.message : "The audio connection failed.",
        });
      }
    },
    [leave],
  );

  const setMuted = useCallback((muted: boolean) => {
    wantedMute.current = muted;
    setState((prev) => ({ ...prev, muted }));
    void sessionRef.current?.setMuted(muted);
  }, []);

  const resume = useCallback(() => {
    void sessionRef.current?.resumeAudio().catch(() => undefined);
  }, []);

  useEffect(() => leave, [leave]);

  return { ...state, start, setMuted, resume, stop };
}

import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, listenToCall, type CallStatus } from "../../../lib/api";
import { errorMessage } from "../../../lib/format";
import type { LiveAudioLevels } from "../../../lib/live-audio";
import { useLiveAudio } from "../../../lib/use-live-audio";
import type { ListenPhase } from "./ListenBar";

const NO_LIVE_AUDIO = "This server cannot share live audio yet. Update the server to listen in.";
const AUDIO_STOPPED = "Live audio stopped. The call may have ended.";

export interface ListenLive {
  phase: ListenPhase;
  error: string | null;
  /** The server has no live audio to offer, so asking again cannot work. */
  unavailable: boolean;
  /** The browser is holding the sound back until a click. */
  soundBlocked: boolean;
  levels: LiveAudioLevels;
  muted: boolean;
  start(): void;
  stop(): void;
  setMuted(muted: boolean): void;
  /** Starts the held sound; call it from a click. */
  turnOnSound(): void;
}

/**
 * Listening in on a live call. It asks the server for a subscribe-only grant
 * and joins read-only, so the microphone is never requested. Listening ends by
 * itself when the call does, and when the pane goes away.
 */
export function useListenLive(callId: string, status: CallStatus): ListenLive {
  const audio = useLiveAudio();
  const { start: connect, stop: disconnect } = audio;
  const [wanted, setWanted] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [request, setRequest] = useState<{ pending: boolean; error: string | null }>({
    pending: false,
    error: null,
  });
  const generation = useRef(0);

  const stop = useCallback(() => {
    generation.current += 1;
    setWanted(false);
    setRequest({ pending: false, error: null });
    disconnect();
  }, [disconnect]);

  const start = useCallback(() => {
    generation.current += 1;
    const current = generation.current;
    setWanted(true);
    setRequest({ pending: true, error: null });
    void (async () => {
      try {
        const grant = await listenToCall(callId);
        if (generation.current !== current) return;
        setRequest({ pending: false, error: null });
        await connect({
          mode: "listen",
          livekitUrl: grant.livekit_url,
          token: grant.token,
          callId,
        });
      } catch (error) {
        if (generation.current !== current) return;
        // An older server has no such route at all.
        const missing = error instanceof ApiError && error.status === 404;
        if (missing) setUnavailable(true);
        setRequest({
          pending: false,
          error: missing
            ? NO_LIVE_AUDIO
            : errorMessage(error, "Could not start listening. Try again."),
        });
      }
    })();
  }, [callId, connect]);

  useEffect(() => {
    if (wanted && status !== "active") stop();
  }, [wanted, status, stop]);

  // A grant that arrives after the pane is gone must not open a connection.
  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );

  let phase: ListenPhase = "off";
  if (wanted) {
    // A new attempt shows as connecting even while the last one's failure is still held.
    if (request.pending) phase = "connecting";
    else if (request.error || audio.status === "error") phase = "error";
    else if (audio.status === "connecting" || audio.status === "idle") phase = "connecting";
    else if (audio.status === "connected") phase = "live";
    else if (audio.status === "reconnecting") phase = "reconnecting";
    // The room closed under a listener who did not ask it to: say so instead of going quiet.
    else phase = "error";
  }

  return {
    phase,
    error: phase === "error" ? (request.error ?? audio.error ?? AUDIO_STOPPED) : null,
    unavailable,
    soundBlocked: phase === "live" && audio.blocked,
    levels: audio.levels,
    muted: audio.muted,
    start,
    stop,
    setMuted: audio.setMuted,
    turnOnSound: audio.resume,
  };
}

/**
 * Live audio in the demo: no WebRTC room and no microphone, just speaking
 * levels that follow the simulated call so the meters and waveforms move.
 */
import {
  LiveAudioAborted,
  SILENT_LEVELS,
  type LiveAudioHandlers,
  type LiveAudioLevels,
  type LiveAudioOptions,
  type LiveAudioSession,
} from "../lib/live-audio";
import { getDemoSpeaker, isDemoCallActive } from "./backend";

const CONNECT_MS = 700;
const TICK_MS = 120;

/** Two-way test conversation: the agent talks, a pause, you talk, a pause. */
const AGENT_TALK_MS = 3500;
const YOU_TALK_MS = 2500;
const PAUSE_MS = 400;

type Side = keyof LiveAudioLevels;

/** A smooth, repeatable wobble between 0.35 and 0.95. */
function speakingLevel(elapsedMs: number): number {
  const t = elapsedMs / 1000;
  const wave = 0.5 + 0.3 * Math.sin(2 * Math.PI * 0.9 * t) + 0.2 * Math.sin(2 * Math.PI * 2.3 * t);
  return 0.35 + 0.6 * wave;
}

function talkSpeaker(elapsedMs: number): Side | null {
  const position = elapsedMs % (AGENT_TALK_MS + YOU_TALK_MS + 2 * PAUSE_MS);
  if (position < AGENT_TALK_MS) return "agent";
  if (position < AGENT_TALK_MS + PAUSE_MS) return null;
  if (position < AGENT_TALK_MS + PAUSE_MS + YOU_TALK_MS) return "you";
  return null;
}

export async function connectDemoLiveAudio(
  options: LiveAudioOptions,
  handlers: LiveAudioHandlers,
): Promise<LiveAudioSession> {
  const listening = options.mode === "listen";
  let muted = false;
  let closed = false;
  let ticker: ReturnType<typeof setInterval> | null = null;
  const levels: LiveAudioLevels = { ...SILENT_LEVELS };

  const finish = () => {
    if (closed) return;
    closed = true;
    if (ticker !== null) clearInterval(ticker);
    handlers.onLevels({ ...SILENT_LEVELS });
    handlers.onStatus("disconnected");
  };

  handlers.onStatus("connecting");
  await new Promise<void>((resolve) => {
    setTimeout(resolve, CONNECT_MS);
  });
  // Left while still connecting: nothing was started, nothing to stop.
  if (options.signal?.aborted) throw new LiveAudioAborted();
  options.signal?.addEventListener("abort", finish, { once: true });
  handlers.onStatus("connected");
  const connectedAt = Date.now();

  ticker = setInterval(() => {
    if (listening && !isDemoCallActive(options.callId)) {
      finish();
      return;
    }
    const elapsed = Date.now() - connectedAt;
    let speaker: Side | null;
    if (listening) {
      const current = getDemoSpeaker(options.callId);
      speaker = current === "none" ? null : current;
    } else {
      speaker = talkSpeaker(elapsed);
      if (speaker === "you" && muted) speaker = null;
    }
    for (const side of ["agent", "caller", "you"] as const) {
      if (side === speaker) {
        levels[side] = speakingLevel(elapsed);
      } else {
        // Whoever stopped talking fades out over a few ticks.
        const faded = levels[side] * 0.5;
        levels[side] = faded < 0.02 ? 0 : faded;
      }
    }
    // Your side is only ever the microphone: silent when listening or muted.
    if (listening || muted) levels.you = 0;
    handlers.onLevels({ ...levels });
  }, TICK_MS);

  return {
    async setMuted(next: boolean) {
      muted = next;
    },
    // Nothing plays in the demo, so playback is never blocked.
    async resumeAudio() {},
    disconnect: finish,
  };
}

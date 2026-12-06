import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LiveAudioLevels, LiveAudioStatus } from "../lib/live-audio";
import { handleDemoRequest, resetDemo } from "./backend";
import { connectDemoLiveAudio } from "./live-audio";

const NOW = new Date("2026-12-04T18:00:00Z").getTime();

function recorder() {
  const statuses: LiveAudioStatus[] = [];
  const levels: LiveAudioLevels[] = [];
  return {
    statuses,
    levels,
    handlers: {
      onStatus: (status: LiveAudioStatus) => void statuses.push(status),
      onLevels: (next: LiveAudioLevels) => void levels.push(next),
    },
  };
}

async function connect(mode: "listen" | "talk", callId?: string) {
  const record = recorder();
  const pending = connectDemoLiveAudio(
    { livekitUrl: "wss://demo.invalid", token: "demo", mode, callId },
    record.handlers,
  );
  expect(record.statuses).toEqual(["connecting"]);
  await vi.advanceTimersByTimeAsync(700);
  return { ...record, session: await pending };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  resetDemo();
  vi.stubGlobal("navigator", {
    ...navigator,
    get mediaDevices(): never {
      throw new Error("The demo must never ask for the microphone.");
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("connectDemoLiveAudio", () => {
  it("follows whoever is speaking on the live call", async () => {
    const { statuses, levels, session } = await connect("listen", "call_live_delta");
    expect(statuses).toEqual(["connecting", "connected"]);

    await vi.advanceTimersByTimeAsync(1200);
    expect(levels).toHaveLength(10);
    expect(levels.at(-1)).toEqual({ agent: 0, caller: 0, you: 0 });

    // The agent's next line starts 9 seconds after seeding.
    await vi.advanceTimersByTimeAsync(8000);
    const speaking = levels.at(-1) as LiveAudioLevels;
    expect(speaking.agent).toBeGreaterThanOrEqual(0.35);
    expect(speaking.agent).toBeLessThanOrEqual(0.95);
    expect(speaking).toMatchObject({ caller: 0, you: 0 });

    // Then the other side answers, and the agent's level fades away.
    await vi.advanceTimersByTimeAsync(9000);
    const answering = levels.at(-1) as LiveAudioLevels;
    expect(answering.caller).toBeGreaterThanOrEqual(0.35);
    expect(answering).toMatchObject({ agent: 0, you: 0 });

    session.disconnect();
    session.disconnect();
    expect(statuses).toEqual(["connecting", "connected", "disconnected"]);
    expect(levels.at(-1)).toEqual({ agent: 0, caller: 0, you: 0 });
    const count = levels.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(levels).toHaveLength(count);
  });

  it("hangs up when the call it is listening to ends", async () => {
    const { statuses, levels } = await connect("listen", "call_live_delta");
    await handleDemoRequest("/api/v1/calls/call_live_delta/end", { method: "POST" });
    await vi.advanceTimersByTimeAsync(240);
    expect(statuses).toEqual(["connecting", "connected", "disconnected"]);
    expect(levels.at(-1)).toEqual({ agent: 0, caller: 0, you: 0 });
    const count = levels.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(levels).toHaveLength(count);
  });

  it("takes turns with you in a two-way conversation, and respects mute", async () => {
    const { levels, session } = await connect("talk");
    const at = async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms);
      return levels.at(-1) as LiveAudioLevels;
    };

    const agentTurn = await at(1200);
    expect(agentTurn.agent).toBeGreaterThanOrEqual(0.35);
    expect(agentTurn).toMatchObject({ caller: 0, you: 0 });

    // 4.8 seconds in: the agent has stopped and it is your turn.
    const yourTurn = await at(3600);
    expect(yourTurn.you).toBeGreaterThanOrEqual(0.35);
    expect(yourTurn.agent).toBeLessThan(0.05);

    await expect(session.setMuted(true)).resolves.toBeUndefined();
    const muted = await at(120);
    expect(muted.you).toBe(0);

    await session.setMuted(false);
    // A full cycle later it is your turn again.
    const unmuted = await at(6800 - 120);
    expect(unmuted.you).toBeGreaterThanOrEqual(0.35);
    session.disconnect();
  });
});

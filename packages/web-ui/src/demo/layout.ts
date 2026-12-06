/** Turns a list of transcript lines into turns with a place on the clock. */
import type { TranscriptTurn } from "../lib/api";
import type { Line } from "./types";
import { iso, seededRandom, speakMs } from "./util";

export interface Layout {
  turns: { role: string; text: string; startMs: number; endMs: number }[];
  /** Start offsets of the lines that carry a `mark`. */
  marks: Record<string, number>;
  durationMs: number;
}

/**
 * Places lines back to back: speech is sized from its text, with a natural
 * 0.3-0.9s pause between turns. Offsets are relative to the start of the call.
 */
function layoutLines(key: string, lines: Line[], flexExtraMs = 0): Layout {
  const random = seededRandom(key);
  const turns: Layout["turns"] = [];
  const marks: Record<string, number> = {};
  let cursor = 0;
  lines.forEach((line, index) => {
    const naturalGap = 300 + Math.round(random() * 60) * 10;
    const gap = index === 0 ? 0 : (line.gapMs ?? naturalGap);
    const startMs = Math.max(cursor + gap, line.atMs ?? 0);
    const length = (line.ms ?? speakMs(line.text)) + (line.flex ? flexExtraMs : 0);
    if (line.mark) marks[line.mark] = startMs;
    turns.push({ role: line.role, text: line.text, startMs, endMs: startMs + length });
    cursor = startMs + length;
  });
  return { turns, marks, durationMs: cursor };
}

/** Lays a transcript out, stretching its `flex` line so the call lasts `targetMs`. */
export function layoutTranscript(key: string, lines: Line[], targetMs?: number): Layout {
  const natural = layoutLines(key, lines);
  if (targetMs === undefined || natural.durationMs >= targetMs) return natural;
  return layoutLines(key, lines, targetMs - natural.durationMs);
}

export function toTurns(layout: Layout, startedAt: number): TranscriptTurn[] {
  return layout.turns.map((turn) => ({
    role: turn.role,
    text: turn.text,
    started_at: iso(startedAt + turn.startMs),
    ended_at: iso(startedAt + turn.endMs),
  }));
}

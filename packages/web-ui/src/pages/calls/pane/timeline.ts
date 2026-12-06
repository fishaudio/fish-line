import type { CallDetail, ConsultRequestRecord } from "../../../lib/api";

export type Speaker = "agent" | "other" | "you";

export interface TimelineTurn {
  /** Position in `call.transcript`; stable while a live transcript grows. */
  index: number;
  text: string;
  /** Milliseconds from the start of the call, when the turn is timestamped. */
  offsetMs: number | null;
}

export type TimelineItem =
  | { kind: "run"; key: string; speaker: Speaker; offsetMs: number | null; turns: TimelineTurn[] }
  | { kind: "event"; key: string; turn: TimelineTurn }
  | { kind: "question"; key: string; consult: ConsultRequestRecord; offsetMs: number | null };

function timeOf(iso: string | null | undefined): number {
  return iso ? new Date(iso).getTime() : Number.NaN;
}

type Role = Speaker | "event";

function roleOf(role: string): Role {
  switch (role.toLowerCase()) {
    case "agent":
    case "assistant":
      return "agent";
    case "human":
    case "owner":
      return "you";
    case "tool":
    case "system":
    case "event":
      return "event";
    default:
      return "other";
  }
}

function offsetFrom(startedAt: number, time: number): number | null {
  if (!Number.isFinite(startedAt) || !Number.isFinite(time)) return null;
  return Math.max(0, time - startedAt);
}

/**
 * The call as one timeline: consecutive turns by a speaker are grouped into
 * runs, tool turns become system events, and each question is placed at the
 * moment it was asked (right after the line the agent was saying).
 */
export function buildTimeline(call: CallDetail): TimelineItem[] {
  const startedAt = timeOf(call.created_at);
  const questions = [...call.consults].sort(
    (a, b) => timeOf(a.created_at) - timeOf(b.created_at),
  );
  const items: TimelineItem[] = [];
  let next = 0;

  const pushQuestion = (consult: ConsultRequestRecord) => {
    items.push({
      kind: "question",
      key: `question-${consult.id}`,
      consult,
      offsetMs: offsetFrom(startedAt, timeOf(consult.created_at)),
    });
  };

  call.transcript.forEach((raw, index) => {
    const at = timeOf(raw.started_at);
    while (next < questions.length && timeOf(questions[next].created_at) < at) {
      pushQuestion(questions[next]);
      next += 1;
    }
    const turn: TimelineTurn = { index, text: raw.text, offsetMs: offsetFrom(startedAt, at) };
    const role = roleOf(raw.role);
    if (role === "event") {
      items.push({ kind: "event", key: `event-${index}`, turn });
      return;
    }
    const last = items[items.length - 1];
    if (last?.kind === "run" && last.speaker === role) {
      last.turns.push(turn);
      return;
    }
    items.push({
      kind: "run",
      key: `run-${index}`,
      speaker: role,
      offsetMs: turn.offsetMs,
      turns: [turn],
    });
  });

  while (next < questions.length) {
    pushQuestion(questions[next]);
    next += 1;
  }
  return items;
}

/** The turn being heard at `seconds` into the recording, or `null` before the first one. */
export function turnAt(call: CallDetail, seconds: number): number | null {
  const position = timeOf(call.created_at) + seconds * 1000;
  let active: number | null = null;
  for (let index = 0; index < call.transcript.length; index += 1) {
    const at = timeOf(call.transcript[index].started_at);
    if (Number.isFinite(at) && at <= position) active = index;
  }
  return active;
}

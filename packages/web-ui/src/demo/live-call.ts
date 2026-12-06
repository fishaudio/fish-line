/**
 * The simulated live calls.
 *
 * Nothing here runs on a timer. Each changing call owns a list of script steps
 * with absolute times; `advance` applies every step the clock has passed. It is
 * called at the start of each request, so the simulation is deterministic under
 * fake timers and catches up in one go after a throttled or sleeping tab.
 */
import type {
  CallDetail,
  CallDirection,
  CallPurpose,
  ConsultAction,
  ConsultRequestRecord,
  Language,
} from "../lib/api";
import { formatDuration } from "../lib/format";
import { HERO_CONSULT_ID } from "./constants";
import {
  analysisOf,
  heroReplySteps,
  heroTimeoutSteps,
  missionScript,
  selfTestScript,
} from "./scripts";
import type { CallAnalysis, DemoState, ScriptStep, TurnRole } from "./types";
import { iso, speakMs, timeOf } from "./util";

export function isLive(call: CallDetail): boolean {
  return call.status === "queued" || call.status === "active";
}

function byTime(a: ScriptStep, b: ScriptStep): number {
  return a.at - b.at;
}

/** Steps that only make sense while a question is still open. */
function isConsultWait(step: ScriptStep): boolean {
  return step.kind === "expire" || (step.kind === "turn" && step.filler === true);
}

// ---------------------------------------------------------------------------
// The clock
// ---------------------------------------------------------------------------

/** Whoever was still talking at `limit` is cut short there. */
function clampLastTurn(call: CallDetail, limit: number): void {
  const last = call.transcript.at(-1);
  if (!last?.started_at || !last.ended_at) return;
  if (timeOf(last.ended_at) > limit) {
    last.ended_at = iso(Math.max(timeOf(last.started_at), limit));
  }
}

/** A turn appears when it starts and takes as long as its text takes to say. */
function appendTurn(call: CallDetail, role: TurnRole, text: string, at: number): void {
  clampLastTurn(call, at - 100);
  call.transcript.push({ role, text, started_at: iso(at), ended_at: iso(at + speakMs(text)) });
}

function finishCall(call: CallDetail, at: number, summary: string, result: CallAnalysis): void {
  clampLastTurn(call, at);
  call.status = "completed";
  call.ended_at = iso(at);
  call.duration_ms = at - timeOf(call.created_at);
  call.summary = summary;
  call.analysis = result;
  for (const consult of call.consults) {
    if (consult.status === "pending") consult.status = "timed_out";
  }
}

function applyStep(call: CallDetail, script: ScriptStep[], step: ScriptStep): void {
  switch (step.kind) {
    case "activate":
      if (call.status === "queued") call.status = "active";
      return;
    case "turn":
      appendTurn(call, step.role, step.text, step.at);
      return;
    case "expire": {
      const consult = call.consults.find((item) => item.id === step.consultId);
      if (!consult || consult.status !== "pending") return;
      consult.status = "timed_out";
      consult.routed_to = "offline_fallback";
      const rest = script.filter((item) => !isConsultWait(item));
      script.splice(0, script.length, ...rest, ...heroTimeoutSteps(step.at));
      script.sort(byTime);
      return;
    }
    case "complete":
      script.length = 0;
      finishCall(call, step.at, step.summary, step.analysis);
      return;
  }
}

/** Brings every live call up to `now`. Cheap and idempotent; call it before any read. */
export function advance(state: DemoState, now: number): void {
  for (const call of state.calls) {
    const script = state.scripts[call.id];
    if (!script) continue;
    while (script.length > 0 && script[0].at <= now) {
      const step = script.shift() as ScriptStep;
      applyStep(call, script, step);
    }
    if (script.length === 0) delete state.scripts[call.id];
  }
}

/** Who is talking right now: the most recent turn, for as long as it takes to say. */
export function speakerOf(
  call: CallDetail | undefined,
  now: number,
): "agent" | "caller" | "none" {
  if (!call || call.status !== "active") return "none";
  const last = call.transcript.at(-1);
  if (!last?.started_at) return "none";
  const startedAt = timeOf(last.started_at);
  const spokenMs = last.ended_at ? timeOf(last.ended_at) - startedAt : speakMs(last.text);
  if (now < startedAt || now - startedAt >= spokenMs + 600) return "none";
  if (last.role === "agent") return "agent";
  if (last.role === "user" || last.role === "human") return "caller";
  return "none";
}

// ---------------------------------------------------------------------------
// The owner steps in
// ---------------------------------------------------------------------------

function ownerName(state: DemoState): string | null {
  return state.profile.preferred_name ?? state.user.display_name?.split(/\s+/)[0] ?? null;
}

/** Records the owner's answer and lets the call carry on from it. */
export function answerConsult(
  state: DemoState,
  consult: ConsultRequestRecord,
  action: ConsultAction,
  text: string,
  now: number,
): void {
  consult.status = "answered";
  consult.reply_action = action;
  consult.reply_text = text || null;
  consult.routed_to = "web_ui";
  consult.answered_at = iso(now);
  if (consult.id !== HERO_CONSULT_ID) return;
  const owner = { name: ownerName(state), phone: state.user.personal_phone_e164 };
  const waiting = state.scripts[consult.call_id] ?? [];
  state.scripts[consult.call_id] = [
    ...waiting.filter((step) => !isConsultWait(step)),
    ...heroReplySteps(action, text, now, owner),
  ].sort(byTime);
}

/** The owner pressed "End call". */
export function endCallEarly(state: DemoState, call: CallDetail, now: number): void {
  delete state.scripts[call.id];
  const elapsed = formatDuration(now - timeOf(call.created_at));
  const summary =
    call.status === "queued"
      ? "You ended this call early, before it connected. Nobody was reached."
      : `You ended this call early, ${elapsed} in. Nothing further was confirmed.`;
  finishCall(
    call,
    now,
    summary,
    analysisOf("partial", "neutral", ["Place the call again if the request is still open."], []),
  );
}

// ---------------------------------------------------------------------------
// Calls started from the app
// ---------------------------------------------------------------------------

interface NewCall {
  purpose: CallPurpose;
  direction: CallDirection;
  status: "queued" | "active";
  counterparty: string | null;
  numberId: string | null;
  language: Language;
  usedClonedVoice: boolean;
  brief: string | null;
}

function addCall(state: DemoState, spec: NewCall, now: number): CallDetail {
  const serial = state.nextId;
  state.nextId += 1;
  const call: CallDetail = {
    id: `call_demo_${serial}`,
    phone_number_id: spec.numberId,
    fish_session_id: `sess_demo_${serial}`,
    direction: spec.direction,
    purpose: spec.purpose,
    counterparty_e164: spec.counterparty,
    language: spec.language,
    used_cloned_voice: spec.usedClonedVoice,
    status: spec.status,
    summary: null,
    duration_ms: null,
    created_at: iso(now),
    ended_at: null,
    brief_markdown: spec.brief,
    transcript: [],
    analysis: null,
    consults: [],
  };
  state.calls.unshift(call);
  return call;
}

export interface MissionRequest {
  to: string;
  numberId: string | null;
  brief: string;
  language: Language;
  usedClonedVoice: boolean;
}

/** An outbound call with a brief: queued now, then played out by its script. */
export function startMissionCall(state: DemoState, req: MissionRequest, now: number): CallDetail {
  const call = addCall(
    state,
    {
      purpose: "mission",
      direction: "outbound",
      status: "queued",
      counterparty: req.to,
      numberId: req.numberId,
      language: req.language,
      usedClonedVoice: req.usedClonedVoice,
      brief: req.brief,
    },
    now,
  );
  state.scripts[call.id] = missionScript(now, req.language, ownerName(state), req.to);
  return call;
}

export interface SelfTestRequest {
  /** The phone to ring, or `null` for a test in the browser. */
  phone: string | null;
  language: Language;
  usedClonedVoice: boolean;
}

/** A test call to the owner's phone (queued first) or in the browser (live at once). */
export function startSelfTest(state: DemoState, req: SelfTestRequest, now: number): CallDetail {
  const onPhone = req.phone !== null;
  const call = addCall(
    state,
    {
      purpose: "self_test",
      direction: onPhone ? "outbound" : "web_dial_in",
      status: onPhone ? "queued" : "active",
      counterparty: req.phone,
      numberId: null,
      language: req.language,
      usedClonedVoice: req.usedClonedVoice,
      brief: null,
    },
    now,
  );
  state.scripts[call.id] = selfTestScript(now, onPhone, req.usedClonedVoice);
  return call;
}

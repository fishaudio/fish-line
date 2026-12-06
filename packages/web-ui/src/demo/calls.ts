/** Routes for calls, recordings, live listening, and mid-call questions. */
import type {
  CallDetail,
  CallListenResponse,
  CallRecordingResponse,
  CallSummary,
  ConsultAction,
  ConsultRequestRecord,
  CreateCallResponse,
  Language,
} from "../lib/api";
import { isValidE164 } from "../lib/format";
import { ApiError } from "../lib/transport";
import { buildRecordingTracks } from "./audio";
import { DEMO_LIVEKIT_URL, E164_HINT } from "./constants";
import { answerConsult, endCallEarly, isLive, startMissionCall } from "./live-call";
import { badRequest, readString, type DemoRequest } from "./request";
import type { DemoState } from "./types";

const CONSULT_ACTIONS: readonly ConsultAction[] = ["reply", "transfer_to_owner", "hangup"];

function toSummary(call: CallDetail): CallSummary {
  return {
    id: call.id,
    phone_number_id: call.phone_number_id,
    fish_session_id: call.fish_session_id,
    direction: call.direction,
    purpose: call.purpose,
    counterparty_e164: call.counterparty_e164,
    language: call.language,
    used_cloned_voice: call.used_cloned_voice,
    status: call.status,
    summary: call.summary,
    duration_ms: call.duration_ms,
    created_at: call.created_at,
    ended_at: call.ended_at,
  };
}

function callOf(state: DemoState, id: string): CallDetail {
  const call = state.calls.find((item) => item.id === id);
  if (!call) throw new ApiError(404, "call_not_found", "That call was not found.");
  return call;
}

export function listCalls({ state, query }: DemoRequest): CallSummary[] {
  const requested = Number.parseInt(query.get("limit") ?? "", 10);
  const limit = Number.isFinite(requested) ? Math.min(Math.max(requested, 1), 200) : 50;
  return [...state.calls]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit)
    .map(toSummary);
}

export function getCall({ state, params }: DemoRequest): CallDetail {
  return callOf(state, params[0]);
}

export function getRecording({ state, params }: DemoRequest): CallRecordingResponse {
  const call = callOf(state, params[0]);
  if (isLive(call)) {
    throw new ApiError(
      409,
      "recording_not_ready",
      "The recording is ready a few moments after the call ends.",
    );
  }
  if (call.status === "failed" || call.transcript.length === 0) {
    return { call_id: call.id, status: "unavailable", tracks: [] };
  }
  return { call_id: call.id, status: "ready", tracks: buildRecordingTracks(call) };
}

export function endCall({ state, params, now }: DemoRequest): void {
  const call = callOf(state, params[0]);
  if (!isLive(call)) {
    throw new ApiError(409, "call_not_active", "This call has already ended.");
  }
  endCallEarly(state, call, now);
}

export function listenToCall({ state, params }: DemoRequest): CallListenResponse {
  const call = callOf(state, params[0]);
  if (call.status !== "active") {
    throw new ApiError(409, "call_not_active", "This call is no longer live.");
  }
  return {
    call_id: call.id,
    fish_session_id: call.fish_session_id,
    room_name: `call-${call.id}`,
    livekit_url: DEMO_LIVEKIT_URL,
    token: "demo-listen-token",
    identity: "listener-web",
    expires_in_seconds: 600,
  };
}

function consultOf(state: DemoState, id: string): ConsultRequestRecord {
  for (const call of state.calls) {
    const consult = call.consults.find((item) => item.id === id);
    if (consult) return consult;
  }
  throw new ApiError(404, "consult_not_found", "That question was not found.");
}

export function replyToConsult({ state, params, body, now }: DemoRequest): void {
  const consult = consultOf(state, params[0]);
  if (consult.status !== "pending") {
    throw new ApiError(409, "consult_not_pending", "This question was already answered.");
  }
  const action = readString(body, "action") as ConsultAction | null | undefined;
  if (!action || !CONSULT_ACTIONS.includes(action)) {
    throw badRequest("Choose how to answer: reply, transfer, or hang up.", "invalid_action");
  }
  const text = (readString(body, "text") ?? "").trim();
  if (action === "reply" && !text) {
    throw badRequest("Type an answer for your agent.", "missing_text");
  }
  answerConsult(state, consult, action, text, now);
}

export function createCall({ state, body, now }: DemoRequest): CreateCallResponse {
  const to = readString(body, "to_e164") ?? "";
  if (!isValidE164(to)) throw badRequest(E164_HINT, "invalid_phone");
  const brief = (readString(body, "brief_markdown") ?? "").trim();
  if (!brief) {
    throw badRequest("Write a brief so your agent knows what to do.", "missing_brief");
  }

  const language = readString(body, "language") ?? "en";
  if (language !== "en" && language !== "es") {
    throw badRequest("Choose English or Spanish.", "unsupported_language");
  }
  const from = readString(body, "from_number_id");
  if (from && !state.numbers.some((number) => number.id === from)) {
    throw badRequest("Choose one of your numbers to call from.", "unknown_number");
  }

  const wantsClone = readString(body, "voice_mode") !== "assistant";
  const call = startMissionCall(
    state,
    {
      to,
      numberId: from || (state.numbers[0]?.id ?? null),
      brief,
      language: language satisfies Language,
      usedClonedVoice: wantsClone && state.user.voice_clone_enabled,
    },
    now,
  );
  return {
    call_id: call.id,
    fish_session_id: call.fish_session_id ?? "",
    status: call.status,
    used_cloned_voice: call.used_cloned_voice,
  };
}

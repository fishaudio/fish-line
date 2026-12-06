/**
 * Voice setup in the demo.
 *
 * A session's progress is a pure function of elapsed time (`timelineOf`), so
 * the REST status and the event stream can never disagree. The event stream is
 * the one place in the demo that uses timers: it schedules the same timeline
 * with `setTimeout`, and `close()` clears everything.
 */
import type {
  Language,
  OnboardingMode,
  OnboardingSamplesResponse,
  OnboardingSessionStatus,
  OnboardingSseEvent,
  OnboardingStartResponse,
  TestCallPhoneResponse,
  TestCallWebResponse,
  VoiceUploadResponse,
} from "../lib/api";
import { isValidE164 } from "../lib/format";
import { ApiError, type EventStream } from "../lib/transport";
import { buildPreviewUrl } from "./audio";
import { DEMO_LIVEKIT_URL, DEMO_VOICE_ID, E164_HINT, ONBOARDING_DIAL_IN } from "./constants";
import { startSelfTest } from "./live-call";
import { badRequest, readString, type DemoRequest } from "./request";
import type { DemoOnboarding, DemoState } from "./types";

const PAIRING_CODE = "482913";
const SAMPLE_SCENARIO = "Booking a table for four on Friday at 7:30 PM";

const MODES: readonly OnboardingMode[] = [
  "ai_calls_user",
  "user_calls_ai",
  "web_dial_in",
  "manual",
];

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------

type TimelineStep =
  | { at: number; kind: "profile"; fields: string[]; consent: boolean }
  | { at: number; kind: "pending" | "ready" | "samples" };

/**
 * What happens in a session, and when. After an upload the clone runs from the
 * upload; otherwise a setup conversation fills the profile first. A manual
 * session does nothing until a sample is uploaded.
 */
function timelineOf(session: DemoOnboarding): TimelineStep[] {
  if (session.uploadedAt !== null) {
    const t = session.uploadedAt;
    return [
      { at: t + 1000, kind: "pending" },
      { at: t + 5000, kind: "ready" },
      { at: t + 8000, kind: "samples" },
    ];
  }
  if (session.mode === "manual") return [];
  const t = session.startedAt;
  return [
    { at: t + 3000, kind: "profile", fields: ["full_name", "preferred_name"], consent: false },
    { at: t + 6000, kind: "profile", fields: ["dob", "zip_code"], consent: false },
    { at: t + 9000, kind: "profile", fields: ["callback_phone", "email"], consent: true },
    { at: t + 12_000, kind: "pending" },
    { at: t + 17_000, kind: "ready" },
    { at: t + 20_000, kind: "samples" },
  ];
}

function eventOf(session: DemoOnboarding, step: TimelineStep): OnboardingSseEvent {
  const onboarding_id = session.id;
  switch (step.kind) {
    case "profile":
      return {
        type: "profile_updated",
        onboarding_id,
        fields: step.fields,
        voice_clone_consent: step.consent,
      };
    case "pending":
      return { type: "voice_clone_pending", onboarding_id };
    case "ready":
      return { type: "voice_clone_ready", onboarding_id, voice_id: DEMO_VOICE_ID };
    case "samples":
      return {
        type: "samples_ready",
        onboarding_id,
        en_url: buildPreviewUrl("en"),
        es_url: buildPreviewUrl("es"),
      };
  }
}

/** The session as it stands at `now`: the timeline folded up to that moment. */
function statusAt(session: DemoOnboarding, now: number): OnboardingSessionStatus {
  const uploaded = session.uploadedAt !== null;
  const status: OnboardingSessionStatus = {
    onboarding_id: session.id,
    mode: session.mode,
    language: session.language,
    fish_session_id: session.fish_session_id,
    dial_in_number: session.dial_in_number,
    pairing_code: session.pairing_code,
    // Uploading a sample is itself the consent, and the clone starts right away.
    voice_clone_consent: uploaded,
    voice_clone_status: uploaded ? "pending" : "none",
    voice_id: null,
    sample_en_url: null,
    sample_es_url: null,
    error_message: null,
  };
  for (const step of timelineOf(session)) {
    if (step.at > now) break;
    if (step.kind === "profile") {
      status.voice_clone_consent = status.voice_clone_consent || step.consent;
    } else if (step.kind === "pending") {
      status.voice_clone_status = "pending";
    } else if (step.kind === "ready") {
      status.voice_clone_status = "ready";
      status.voice_id = DEMO_VOICE_ID;
    } else {
      status.sample_en_url = buildPreviewUrl("en");
      status.sample_es_url = buildPreviewUrl("es");
    }
  }
  return status;
}

function sessionOf(state: DemoState, id: string): DemoOnboarding {
  const session = state.onboarding[id];
  if (!session) {
    throw new ApiError(404, "onboarding_not_found", "That setup session was not found.");
  }
  return session;
}

function newSession(
  state: DemoState,
  mode: OnboardingMode,
  language: Language,
  now: number,
): DemoOnboarding {
  const serial = Object.keys(state.onboarding).length + 1;
  const hasSession = mode === "web_dial_in" || mode === "ai_calls_user";
  const session: DemoOnboarding = {
    id: `onb_demo_${serial}`,
    mode,
    language,
    startedAt: now,
    uploadedAt: null,
    fish_session_id: hasSession ? `sess_onb_demo_${serial}` : null,
    dial_in_number: mode === "user_calls_ai" ? ONBOARDING_DIAL_IN : null,
    pairing_code: mode === "user_calls_ai" ? PAIRING_CODE : null,
  };
  state.onboarding[session.id] = session;
  return session;
}

function readLanguage(req: DemoRequest): Language {
  const language = readString(req.body, "language");
  if (language === undefined || language === null) return req.state.profile.preferred_language;
  if (language !== "en" && language !== "es") {
    throw badRequest("Choose English or Spanish.", "unsupported_language");
  }
  return language;
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

export function startOnboarding(req: DemoRequest): OnboardingStartResponse {
  const mode = readString(req.body, "mode") as OnboardingMode | null | undefined;
  if (!mode || !MODES.includes(mode)) {
    throw badRequest("Choose how you would like to set up your voice.", "invalid_mode");
  }
  const phone = readString(req.body, "phone_e164");
  if (mode === "ai_calls_user" && (!phone || !isValidE164(phone))) {
    throw badRequest(E164_HINT, "invalid_phone");
  }
  let provisionedNumber: string | null = null;
  if (mode === "ai_calls_user" && req.state.numbers.length === 0) {
    const areaMatch = /^\+1(\d{3})\d{7}$/.exec(phone ?? "");
    const areaCode = areaMatch ? areaMatch[1] : "415";
    const e164 = `+1${areaCode}5550142`;
    const serial = req.state.nextId;
    req.state.nextId += 1;
    req.state.numbers.push({
      id: `num_demo_${serial}`,
      fish_phone_number_id: `pn_demo_${e164.slice(1)}`,
      e164,
      country_code: "US",
      area_code: areaCode,
      label: "Primary line",
      status: "active",
      created_at: new Date(req.now).toISOString(),
    });
    provisionedNumber = e164;
  }
  const session = newSession(req.state, mode, readLanguage(req), req.now);
  const inBrowser = mode === "web_dial_in";
  const response: OnboardingStartResponse = {
    onboarding_id: session.id,
    mode,
    fish_session_id: session.fish_session_id,
    livekit_url: inBrowser ? DEMO_LIVEKIT_URL : null,
    livekit_token: inBrowser ? "demo-onboarding-token" : null,
    dial_in_number: session.dial_in_number,
    pairing_code: session.pairing_code,
  };
  if (provisionedNumber) response.provisioned_number_e164 = provisionedNumber;
  return response;
}

export function getOnboarding(req: DemoRequest): OnboardingSessionStatus {
  return statusAt(sessionOf(req.state, req.params[0]), req.now);
}

export function getLatestOnboarding(req: DemoRequest): OnboardingSessionStatus {
  const sessions = Object.values(req.state.onboarding).sort((a, b) => b.startedAt - a.startedAt);
  const latest = sessions[0];
  if (!latest) {
    throw new ApiError(404, "onboarding_not_found", "No active setup session.");
  }
  const status = statusAt(latest, req.now);
  const ageMs = req.now - latest.startedAt;
  const resumable =
    status.voice_clone_status === "pending" ||
    status.voice_clone_status === "failed" ||
    (status.voice_clone_status === "none" && ageMs < 15 * 60_000) ||
    (status.voice_clone_status === "ready" && !status.sample_en_url && !status.sample_es_url);
  if (!resumable) {
    throw new ApiError(404, "onboarding_not_found", "No active setup session.");
  }
  return status;
}

export function getOnboardingSamples(req: DemoRequest): OnboardingSamplesResponse {
  const id = req.params[0];
  // "current" is the voice already on the account.
  const cloneStatus =
    id === "current" ? "ready" : statusAt(sessionOf(req.state, id), req.now).voice_clone_status;
  const ready = cloneStatus === "ready";
  return {
    onboarding_id: id,
    voice_clone_status: cloneStatus,
    voice_id: ready ? (req.state.user.default_voice_id ?? DEMO_VOICE_ID) : null,
    en_url: ready ? buildPreviewUrl("en") : null,
    es_url: ready ? buildPreviewUrl("es") : null,
    scenario: SAMPLE_SCENARIO,
  };
}

export function uploadVoice(req: DemoRequest): VoiceUploadResponse {
  const audio = req.form?.get("audio");
  if (!audio || typeof audio === "string" || audio.size === 0) {
    throw badRequest("Choose a recording of your voice to upload.", "missing_audio");
  }
  const given = req.form?.get("onboarding_id");
  const session =
    typeof given === "string" && given
      ? sessionOf(req.state, given)
      : newSession(req.state, "manual", req.state.profile.preferred_language, req.now);
  session.uploadedAt = req.now;
  for (const stream of openStreams) {
    if (stream.sessionId === session.id) stream.schedule();
  }
  return {
    onboarding_id: session.id,
    voice_id: DEMO_VOICE_ID,
    voice_clone_status: "pending",
    en_url: null,
    es_url: null,
  };
}

function usesClonedVoice(req: DemoRequest): boolean {
  const { user } = req.state;
  return readString(req.body, "voice_mode") !== "assistant" && user.voice_clone_enabled;
}

export function startPhoneTest(req: DemoRequest): TestCallPhoneResponse {
  const requested = readString(req.body, "phone_e164");
  if (requested && !isValidE164(requested)) throw badRequest(E164_HINT, "invalid_phone");
  const phone = requested || req.state.user.personal_phone_e164;
  if (!phone) {
    throw badRequest("Add your phone number first so the test call can reach you.", "no_phone");
  }
  const call = startSelfTest(
    req.state,
    { phone, language: readLanguage(req), usedClonedVoice: usesClonedVoice(req) },
    req.now,
  );
  return {
    call_id: call.id,
    fish_session_id: call.fish_session_id ?? "",
    to_e164: phone,
    used_cloned_voice: call.used_cloned_voice,
  };
}

export function startWebTest(req: DemoRequest): TestCallWebResponse {
  const call = startSelfTest(
    req.state,
    { phone: null, language: readLanguage(req), usedClonedVoice: usesClonedVoice(req) },
    req.now,
  );
  return {
    call_id: call.id,
    fish_session_id: call.fish_session_id ?? "",
    livekit_url: DEMO_LIVEKIT_URL,
    livekit_token: "demo-selftest-token",
    used_cloned_voice: call.used_cloned_voice,
  };
}

// ---------------------------------------------------------------------------
// Event stream
// ---------------------------------------------------------------------------

interface OpenStream {
  sessionId: string;
  /** (Re)schedules everything still ahead on the session's timeline. */
  schedule(): void;
  close(): void;
}

const openStreams = new Set<OpenStream>();

/** Drops every open stream, for when the demo is re-seeded. */
export function closeOnboardingStreams(): void {
  for (const stream of Array.from(openStreams)) stream.close();
}

/**
 * Emits a snapshot right away, then each remaining step of the timeline as its
 * moment arrives. Steps that already happened are covered by the snapshot.
 */
export function openOnboardingStream(
  getState: () => DemoState,
  sessionId: string,
  onEvent: (event: OnboardingSseEvent) => void,
): EventStream {
  let timers: ReturnType<typeof setTimeout>[] = [];
  const clearTimers = () => {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
  };

  const stream: OpenStream = {
    sessionId,
    schedule() {
      clearTimers();
      const session = getState().onboarding[sessionId];
      if (!session) return;
      const now = Date.now();
      for (const step of timelineOf(session)) {
        if (step.at <= now) continue;
        timers.push(
          setTimeout(() => {
            if (openStreams.has(stream)) onEvent(structuredClone(eventOf(session, step)));
          }, step.at - now),
        );
      }
    },
    close() {
      clearTimers();
      openStreams.delete(stream);
    },
  };

  const session = getState().onboarding[sessionId];
  if (!session) {
    onEvent({
      type: "failed",
      onboarding_id: sessionId,
      message: "That setup session was not found.",
    });
    return { close() {} };
  }
  openStreams.add(stream);
  onEvent({ type: "snapshot", ...statusAt(session, Date.now()) });
  stream.schedule();
  return { close: () => stream.close() };
}

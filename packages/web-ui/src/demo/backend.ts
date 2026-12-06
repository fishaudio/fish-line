/**
 * The demo backend: an in-memory stand-in for the Fish Line server.
 *
 * `transport.ts` routes every API request here in demo mode. State lives in
 * this module, is seeded on first use, and is brought up to date from the wall
 * clock at the start of each request (see `live-call.ts`).
 */
import { readUrlParams } from "../lib/demo-mode";
import { ApiError, type EventStream } from "../lib/transport";
import * as account from "./account";
import * as calls from "./calls";
import { createDemoState } from "./fixtures";
import { advance, speakerOf } from "./live-call";
import * as onboarding from "./onboarding";
import { badRequest, isJsonObject, type DemoRequest, type JsonObject } from "./request";
import type { DemoState } from "./types";

const API_PREFIX = "/api/v1";
const LATENCY_MS = 160;
const SLOW_LATENCY_MS = 500;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let state: DemoState | null = null;

/** A fresh preview. `?signedout=1` opens it signed out, to show the public pages as a visitor sees them. */
function seed(): DemoState {
  const fresh = createDemoState(Date.now());
  if (readUrlParams().get("signedout") === "1") fresh.signedIn = false;
  return fresh;
}

function currentState(): DemoState {
  if (!state) state = seed();
  return state;
}

/** Throws everything away and seeds the demo again, as of now. */
export function resetDemo(): void {
  onboarding.closeOnboardingStreams();
  state = seed();
}

function liveCall(callId: string | undefined) {
  const current = currentState();
  const now = Date.now();
  advance(current, now);
  // Without an id, follow whichever call is live.
  const call = callId
    ? current.calls.find((item) => item.id === callId)
    : current.calls.find((item) => item.status === "active");
  return { call, now };
}

/** Who is talking right now in a simulated live call; drives the demo audio levels. */
export function getDemoSpeaker(callId: string | undefined): "agent" | "caller" | "none" {
  const { call, now } = liveCall(callId);
  return speakerOf(call, now);
}

/** Whether that call is still in progress, so a listener knows when to hang up. */
export function isDemoCallActive(callId: string | undefined): boolean {
  return liveCall(callId).call?.status === "active";
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

interface Route {
  method: string;
  pattern: RegExp;
  handler: (req: DemoRequest) => unknown;
  /** Reachable without signing in. */
  open: boolean;
  latencyMs: number;
}

function route(
  method: string,
  path: string,
  handler: Route["handler"],
  options: { open?: boolean; latencyMs?: number } = {},
): Route {
  return {
    method,
    pattern: new RegExp(`^${path.replace(/:[a-z_]+/g, "([^/]+)")}$`),
    handler,
    open: options.open ?? false,
    latencyMs: options.latencyMs ?? LATENCY_MS,
  };
}

const ROUTES: Route[] = [
  route("GET", "/capabilities", account.getCapabilities, { open: true }),
  route("POST", "/auth/local-login", account.localLogin, { open: true }),
  route("POST", "/auth/oauth/callback", account.completeOAuthSignIn, { open: true }),
  route("POST", "/auth/logout", account.logout, { open: true }),
  route("POST", "/auth/device/approve", account.approveDevice),
  route("GET", "/me", account.getMe),
  route("PATCH", "/me", account.patchMe),
  route("GET", "/profile", account.getProfile),
  route("PATCH", "/profile", account.patchProfile),
  route("GET", "/numbers", account.listNumbers),
  route("GET", "/numbers/available", account.searchNumbers, { latencyMs: SLOW_LATENCY_MS }),
  route("POST", "/numbers", account.purchaseNumber),
  route("DELETE", "/numbers/:id", account.releaseNumber),
  route("GET", "/inbound-context", account.getInboundContext),
  route("PUT", "/inbound-context", account.putInboundContext),
  route("GET", "/presence", account.getPresence),

  route("GET", "/calls", calls.listCalls),
  route("POST", "/calls", calls.createCall),
  route("GET", "/calls/:id", calls.getCall),
  route("GET", "/calls/:id/recording", calls.getRecording),
  route("POST", "/calls/:id/end", calls.endCall),
  route("POST", "/calls/:id/listen", calls.listenToCall),
  route("POST", "/consults/:id/reply", calls.replyToConsult),

  route("POST", "/onboarding/start", onboarding.startOnboarding),
  route("POST", "/onboarding/voice/upload", onboarding.uploadVoice),
  route("POST", "/onboarding/test-call/phone", onboarding.startPhoneTest),
  route("POST", "/onboarding/test-call/web", onboarding.startWebTest),
  route("GET", "/onboarding/latest", onboarding.getLatestOnboarding),
  route("GET", "/onboarding/:id", onboarding.getOnboarding),
  route("GET", "/onboarding/:id/samples", onboarding.getOnboardingSamples),
];

function findRoute(method: string, pathname: string): { route: Route; params: string[] } | null {
  if (!pathname.startsWith(`${API_PREFIX}/`)) return null;
  const path = pathname.slice(API_PREFIX.length).replace(/\/+$/, "");
  for (const candidate of ROUTES) {
    if (candidate.method !== method) continue;
    const match = candidate.pattern.exec(path);
    if (match) return { route: candidate, params: match.slice(1).map(decodeURIComponent) };
  }
  return null;
}

function parseBody(body: RequestInit["body"]): { body: JsonObject; form: FormData | null } {
  if (typeof FormData !== "undefined" && body instanceof FormData) return { body: {}, form: body };
  if (typeof body !== "string" || body === "") return { body: {}, form: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw badRequest("That request could not be read.", "invalid_json");
  }
  if (!isJsonObject(parsed)) throw badRequest("That request could not be read.", "invalid_json");
  return { body: parsed, form: null };
}

function latency(ms: number): Promise<void> {
  if (import.meta.env.MODE === "test" || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function handleDemoRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const url = new URL(path, "http://demo.invalid");
  const match = findRoute(method, url.pathname);

  advance(currentState(), Date.now());
  await latency(match?.route.latencyMs ?? LATENCY_MS);
  if (!match) throw new ApiError(404, "not_found", "Not found");

  // The clock moved while the request was "in flight": catch up before answering.
  const current = currentState();
  const now = Date.now();
  advance(current, now);
  if (!match.route.open && !current.signedIn) {
    throw new ApiError(401, "unauthorized", "Sign in to continue.");
  }
  const result = match.route.handler({
    state: current,
    now,
    params: match.params,
    query: url.searchParams,
    ...parseBody(init.body),
  });
  // Callers get their own copy, so nothing they do can reach into the demo state.
  return (result === undefined ? undefined : structuredClone(result)) as T;
}

const ONBOARDING_EVENTS = new RegExp(`^${API_PREFIX}/onboarding/([^/]+)/events$`);

export function openDemoEventStream(path: string, onEvent: (event: unknown) => void): EventStream {
  const match = ONBOARDING_EVENTS.exec(new URL(path, "http://demo.invalid").pathname);
  if (!match) return { close() {} };
  return onboarding.openOnboardingStream(currentState, decodeURIComponent(match[1]), onEvent);
}

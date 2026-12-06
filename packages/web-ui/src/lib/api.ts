export type DeploymentMode = "self_host" | "cloud";
/**
 * `local_token` is a self-hosted server's admin token. `saas_auth` is the hosted
 * sign-in with a Fish Audio account (`fish_oauth` is accepted as another name for it).
 */
export type AuthMode = "local_token" | "saas_auth" | "fish_oauth";
export type Language = "en" | "es";
export type VoiceMode = "default" | "clone" | "assistant";
export type OnboardingStatus = "pending" | "in_progress" | "completed";
export type OnboardingMode = "ai_calls_user" | "user_calls_ai" | "web_dial_in" | "manual";
export type VoiceCloneStatus = "none" | "pending" | "ready" | "failed";
export type CallDirection = "inbound" | "outbound" | "web_dial_in";
export type CallPurpose = "mission" | "reception" | "onboarding" | "self_test";
export type CallStatus = "queued" | "active" | "completed" | "failed";
export type ConsultAction = "reply" | "transfer_to_owner" | "hangup";

export interface Capabilities {
  deployment_mode: DeploymentMode;
  auth_mode: AuthMode;
  has_onboarding_number: boolean;
  onboarding_dial_in_e164: string | null;
  billing_enabled: boolean;
  supported_languages: Language[];
}

/** Where the browser is sent to start the hosted sign-in (`?return_to=<in-app path>`). */
export const OAUTH_START_PATH = "/api/v1/auth/oauth/start";

/** The session the server opens once Fish Audio has confirmed who is signing in. */
export interface OAuthCallbackResponse {
  user_id: string;
  email: string;
  /** The in-app path the sign-in started from. */
  return_to?: string | null;
}

export interface UserSummary {
  id: string;
  email: string;
  display_name: string | null;
  personal_phone_e164: string | null;
  default_voice_id: string | null;
  voice_clone_enabled: boolean;
  onboarding_status: OnboardingStatus;
  created_at: string;
}

export interface PhoneNumber {
  id: string;
  fish_phone_number_id: string;
  e164: string;
  country_code: string;
  area_code: string | null;
  label: string | null;
  status: string;
  created_at: string;
}

export interface AvailablePhoneNumber {
  e164: string;
  region: string | null;
  locality: string | null;
}

export interface MeResponse {
  user: UserSummary;
  numbers: PhoneNumber[];
  has_profile: boolean;
}

export interface UpdateMeRequest {
  display_name?: string | null;
  personal_phone_e164?: string | null;
  voice_clone_enabled?: boolean;
}

export interface UserProfile {
  full_name: string | null;
  preferred_name: string | null;
  dob: string | null;
  ssn_last4: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  email: string | null;
  callback_phone: string | null;
  preferred_language: Language;
  use_cloned_voice_by_default: boolean;
  accounts: Record<string, string>;
  /** Free-form notes the AI may draw on (optional on older servers). */
  notes?: string | null;
}

export interface UserProfilePatch {
  full_name?: string | null;
  preferred_name?: string | null;
  dob?: string | null;
  ssn_last4?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip_code?: string | null;
  email?: string | null;
  callback_phone?: string | null;
  preferred_language?: Language;
  use_cloned_voice_by_default?: boolean;
  accounts?: Record<string, string | null>;
  notes?: string | null;
}

/** `agent` is your AI, `user` is the other party on the line, `human` is you after a warm transfer. */
export interface TranscriptTurn {
  role: string;
  text: string;
  started_at?: string | null;
  ended_at?: string | null;
}

/**
 * `status` is `pending`, `answered` or `timed_out`. `routed_to` records who answered:
 * `web_ui`, `interactive_cli`, `daemon_cli`, or `offline_fallback` when nobody was reachable.
 */
export interface ConsultRequestRecord {
  id: string;
  call_id: string;
  question: string;
  /** Extra context the agent attached to the question (optional on older servers). */
  context?: string | null;
  routed_to: string | null;
  reply_action: ConsultAction | null;
  reply_text: string | null;
  status: string;
  created_at: string;
  answered_at: string | null;
  /** When the agent stops waiting (optional; the UI estimates it from `created_at` otherwise). */
  expires_at?: string | null;
}

export interface CallSummary {
  id: string;
  phone_number_id: string | null;
  fish_session_id?: string | null;
  direction: CallDirection;
  purpose: CallPurpose;
  counterparty_e164: string | null;
  language: Language;
  used_cloned_voice: boolean;
  status: CallStatus;
  summary: string | null;
  duration_ms: number | null;
  created_at: string;
  ended_at: string | null;
}

export interface CallDetail extends CallSummary {
  brief_markdown: string | null;
  transcript: TranscriptTurn[];
  analysis: unknown;
  consults: ConsultRequestRecord[];
}

export interface RecordingTrack {
  role: string;
  status: string;
  url: string | null;
  /** Authenticated CORS/Range proxy URL returned by newer servers for browser playback & waveforms. */
  proxy_url?: string | null;
  duration_ms: number | null;
}

export interface CallRecordingResponse {
  call_id: string;
  status: string;
  tracks: RecordingTrack[];
}

/**
 * A short-lived, subscribe-only LiveKit grant for listening to an active call.
 * Field names differ between server versions, so both spellings are accepted.
 */
export interface CallListenResponse {
  call_id: string;
  livekit_url: string;
  token: string;
  fish_session_id?: string | null;
  session_id?: string | null;
  room_name?: string | null;
  identity?: string | null;
  transport?: string | null;
  expires_in_seconds?: number | null;
  expires_at?: string | null;
}

/** Who can answer a mid-call consult right now. */
export interface PresenceResponse {
  web_online: boolean;
  cli_interactive_online: boolean;
  cli_daemon_online: boolean;
}

export interface CreateCallRequest {
  to_e164: string;
  from_number_id?: string | null;
  brief_markdown: string;
  first_message?: string | null;
  language?: Language;
  voice_mode?: VoiceMode;
  include_profile?: boolean;
}

export interface CreateCallResponse {
  call_id: string;
  fish_session_id: string;
  status: CallStatus;
  used_cloned_voice: boolean;
}

export interface VipContact {
  phone_e164: string;
  name: string;
  notes?: string | null;
  /** Ring straight through to the owner, even during Do Not Disturb (optional on older servers). */
  ring_through?: boolean;
}

export interface InboundContext {
  dnd_enabled: boolean;
  vip_contacts: VipContact[];
  custom_greeting_note: string | null;
}

/**
 * Whether this server stores "ring through" per VIP contact. Servers that do
 * return the flag on every contact; older ones drop it, so the control stays
 * hidden rather than appearing to save a choice the agent never sees.
 */
export function supportsRingThrough(context: InboundContext): boolean {
  return context.vip_contacts.some((contact) => typeof contact.ring_through === "boolean");
}

/** Whether this server stores free-form profile notes (it returns the key, even when empty). */
export function supportsProfileNotes(profile: UserProfile): boolean {
  return "notes" in profile;
}

export interface OnboardingStartRequest {
  mode: OnboardingMode;
  phone_e164?: string | null;
  language?: Language;
}

export interface OnboardingStartResponse {
  onboarding_id: string;
  mode: OnboardingMode;
  fish_session_id: string | null;
  livekit_url: string | null;
  livekit_token: string | null;
  dial_in_number: string | null;
  pairing_code: string | null;
  provisioned_number_e164?: string | null;
}

export interface OnboardingSessionStatus {
  onboarding_id: string;
  mode: OnboardingMode;
  language: Language;
  fish_session_id: string | null;
  dial_in_number: string | null;
  pairing_code: string | null;
  voice_clone_consent: boolean;
  voice_clone_status: VoiceCloneStatus;
  voice_id: string | null;
  sample_en_url: string | null;
  sample_es_url: string | null;
  error_message: string | null;
}

export interface OnboardingSamplesResponse {
  onboarding_id: string;
  voice_clone_status: VoiceCloneStatus;
  voice_id: string | null;
  en_url: string | null;
  es_url: string | null;
  scenario: string;
}

export type OnboardingSseEvent =
  | ({ type: "snapshot" } & OnboardingSessionStatus)
  | {
      type: "profile_updated";
      onboarding_id: string;
      fields: string[];
      voice_clone_consent: boolean;
    }
  | { type: "voice_clone_pending"; onboarding_id: string }
  | { type: "voice_clone_ready"; onboarding_id: string; voice_id: string }
  | { type: "samples_ready"; onboarding_id: string; en_url: string; es_url: string }
  | { type: "failed"; onboarding_id: string; message: string };

export interface VoiceUploadResponse {
  onboarding_id: string;
  voice_id: string;
  voice_clone_status: VoiceCloneStatus;
  en_url: string | null;
  es_url: string | null;
}

export interface TestCallRequest {
  phone_e164?: string | null;
  language?: Language;
  voice_mode?: VoiceMode;
}

export interface TestCallPhoneResponse {
  call_id: string;
  fish_session_id: string;
  to_e164: string;
  used_cloned_voice: boolean;
  provisioned_number_e164?: string | null;
}

export interface TestCallWebResponse {
  call_id: string;
  fish_session_id: string;
  livekit_url: string;
  livekit_token: string;
  used_cloned_voice: boolean;
}

export { ApiError, API_BASE_URL, buildApiUrl } from "./transport";
import {
  ApiError,
  API_BASE_URL,
  apiRequest,
  buildApiUrl,
  openEventStream,
  type EventStream,
} from "./transport";

export function fetchCapabilities(): Promise<Capabilities> {
  return apiRequest<Capabilities>("/api/v1/capabilities");
}

export function fetchMe(): Promise<MeResponse> {
  return apiRequest<MeResponse>("/api/v1/me");
}

export function patchMe(body: UpdateMeRequest): Promise<UserSummary> {
  return apiRequest<UserSummary>("/api/v1/me", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function localLogin(token: string): Promise<UserSummary> {
  return apiRequest<UserSummary>("/api/v1/auth/local-login", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

/**
 * Finishes the hosted sign-in: exchanges the one-time `code` Fish Audio sent
 * the browser back with. The server answers with the session cookie.
 */
export function completeOAuthSignIn(code: string, state: string): Promise<OAuthCallbackResponse> {
  return apiRequest<OAuthCallbackResponse>("/api/v1/auth/oauth/callback", {
    method: "POST",
    body: JSON.stringify({ code, state }),
  });
}

export function logout(): Promise<void> {
  return apiRequest<void>("/api/v1/auth/logout", { method: "POST" });
}

export function approveDevice(user_code: string): Promise<void> {
  return apiRequest<void>("/api/v1/auth/device/approve", {
    method: "POST",
    body: JSON.stringify({ user_code }),
  });
}

export function fetchProfile(): Promise<UserProfile> {
  return apiRequest<UserProfile>("/api/v1/profile");
}

export function patchProfile(patch: UserProfilePatch): Promise<UserProfile> {
  return apiRequest<UserProfile>("/api/v1/profile", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function searchAvailableNumbers(
  areaCode?: string,
  country = "US",
  contains?: string,
): Promise<AvailablePhoneNumber[]> {
  const params = new URLSearchParams({ country });
  if (areaCode && areaCode.trim()) {
    params.set("area_code", areaCode.trim());
  }
  if (contains && contains.trim()) {
    params.set("contains", contains.trim());
  }
  return apiRequest<AvailablePhoneNumber[]>(`/api/v1/numbers/available?${params.toString()}`);
}

export function listNumbers(): Promise<PhoneNumber[]> {
  return apiRequest<PhoneNumber[]>("/api/v1/numbers");
}

export function purchaseNumber(phone_number: string, label?: string): Promise<PhoneNumber> {
  return apiRequest<PhoneNumber>("/api/v1/numbers", {
    method: "POST",
    body: JSON.stringify({ phone_number, label: label?.trim() || null }),
  });
}

export function releaseNumber(id: string): Promise<void> {
  return apiRequest<void>(`/api/v1/numbers/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function startOnboarding(req: OnboardingStartRequest): Promise<OnboardingStartResponse> {
  return apiRequest<OnboardingStartResponse>("/api/v1/onboarding/start", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export function getOnboarding(id: string): Promise<OnboardingSessionStatus> {
  return apiRequest<OnboardingSessionStatus>(`/api/v1/onboarding/${encodeURIComponent(id)}`);
}

/**
 * Returns the user's latest resumable onboarding session (active call, cloning
 * in progress, awaiting preview samples, or recently failed), or `null` when none exists.
 */
export async function getLatestOnboarding(): Promise<OnboardingSessionStatus | null> {
  try {
    return await apiRequest<OnboardingSessionStatus>("/api/v1/onboarding/latest");
  } catch (reason) {
    if (reason instanceof ApiError && reason.status === 404) return null;
    throw reason;
  }
}

export function getOnboardingSamples(id: string): Promise<OnboardingSamplesResponse> {
  return apiRequest<OnboardingSamplesResponse>(
    `/api/v1/onboarding/${encodeURIComponent(id)}/samples`,
  );
}

export function uploadOnboardingVoice(
  file: Blob,
  filename: string,
  onboardingId?: string | null,
  transcript?: string,
): Promise<VoiceUploadResponse> {
  const form = new FormData();
  form.append("audio", file, filename);
  if (onboardingId) form.append("onboarding_id", onboardingId);
  if (transcript && transcript.trim()) form.append("transcript", transcript.trim());
  return apiRequest<VoiceUploadResponse>("/api/v1/onboarding/voice/upload", {
    method: "POST",
    body: form,
  });
}

export function openOnboardingEvents(
  onboardingId: string,
  onEvent: (ev: OnboardingSseEvent) => void,
  onError?: () => void,
): EventStream {
  return openEventStream<OnboardingSseEvent>(
    `/api/v1/onboarding/${encodeURIComponent(onboardingId)}/events`,
    onEvent,
    onError,
  );
}

const API_MEDIA_PATH_RE = /^\/(?:api\/)?v1\/(samples\/.+|calls\/[^/]+\/recording\/tracks\/\d+)$/;

/**
 * Resolves a media URL returned by the server. API-hosted audio paths (30s samples
 * and proxied call recording tracks) are routed through `API_BASE_URL` and fetched
 * with session credentials; external URLs (blob:, data:, third-party storage) are
 * left untouched without credentials.
 */
export function resolveApiMediaUrl(rawUrl: string): { url: string; credentials: boolean } {
  if (!rawUrl || rawUrl.startsWith("blob:") || rawUrl.startsWith("data:")) {
    return { url: rawUrl, credentials: false };
  }
  try {
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost";
    const parsed = new URL(rawUrl, origin);
    const match = API_MEDIA_PATH_RE.exec(parsed.pathname);
    if (match) {
      return { url: buildApiUrl(API_BASE_URL, `/api/v1/${match[1]}`), credentials: true };
    }
  } catch {
    // Fall through to raw URL if unparseable.
  }
  return { url: rawUrl, credentials: false };
}

/**
 * Fetches an authenticated `/api/v1/samples/{key}` WAV using cookies and returns a local Blob URL
 * so HTML5 `<audio>` works seamlessly across cross-origin Vercel + API deployments.
 */
export async function fetchAuthenticatedAudioBlobUrl(sampleUrl: string): Promise<string> {
  // Already a local object or data URL (for example the demo preview): nothing to fetch.
  if (sampleUrl.startsWith("blob:") || sampleUrl.startsWith("data:")) return sampleUrl;
  const { url: targetUrl } = resolveApiMediaUrl(sampleUrl);
  const res = await fetch(targetUrl, { credentials: "include" });
  if (!res.ok) {
    throw new Error(`Failed to load sample audio (${res.status})`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export function startTestCallPhone(req: TestCallRequest): Promise<TestCallPhoneResponse> {
  return apiRequest<TestCallPhoneResponse>("/api/v1/onboarding/test-call/phone", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export function startTestCallWeb(req: TestCallRequest): Promise<TestCallWebResponse> {
  return apiRequest<TestCallWebResponse>("/api/v1/onboarding/test-call/web", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export function listCalls(limit = 50): Promise<CallSummary[]> {
  return apiRequest<CallSummary[]>(`/api/v1/calls?limit=${limit}`);
}

export function getCallDetail(id: string): Promise<CallDetail> {
  return apiRequest<CallDetail>(`/api/v1/calls/${encodeURIComponent(id)}`);
}

export function createCall(req: CreateCallRequest): Promise<CreateCallResponse> {
  return apiRequest<CreateCallResponse>("/api/v1/calls", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export function endCall(id: string): Promise<void> {
  return apiRequest<void>(`/api/v1/calls/${encodeURIComponent(id)}/end`, {
    method: "POST",
  });
}

export function getCallRecording(id: string): Promise<CallRecordingResponse> {
  return apiRequest<CallRecordingResponse>(`/api/v1/calls/${encodeURIComponent(id)}/recording`);
}

/** Requests a read-only (subscribe-only) LiveKit token for listening to an active call. */
export function listenToCall(id: string): Promise<CallListenResponse> {
  return apiRequest<CallListenResponse>(`/api/v1/calls/${encodeURIComponent(id)}/listen`, {
    method: "POST",
  });
}

/** Online consult responders. Older servers do not expose this and answer 404. */
export function fetchPresence(): Promise<PresenceResponse> {
  return apiRequest<PresenceResponse>("/api/v1/presence");
}

export function replyConsult(
  requestId: string,
  action: ConsultAction,
  text: string,
): Promise<void> {
  return apiRequest<void>(`/api/v1/consults/${encodeURIComponent(requestId)}/reply`, {
    method: "POST",
    body: JSON.stringify({ action, text }),
  });
}

export function getInboundContext(): Promise<InboundContext> {
  return apiRequest<InboundContext>("/api/v1/inbound-context");
}

export function putInboundContext(ctx: InboundContext): Promise<InboundContext> {
  return apiRequest<InboundContext>("/api/v1/inbound-context", {
    method: "PUT",
    body: JSON.stringify(ctx),
  });
}

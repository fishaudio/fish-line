/** Routes for the account: sign-in, profile, phone numbers, and inbound rules. */
import type {
  AvailablePhoneNumber,
  Capabilities,
  InboundContext,
  MeResponse,
  OAuthCallbackResponse,
  PhoneNumber,
  PresenceResponse,
  UserProfile,
  UserSummary,
  VipContact,
} from "../lib/api";
import { readUrlParams } from "../lib/demo-mode";
import { isValidE164 } from "../lib/format";
import { ApiError } from "../lib/transport";
import { E164_HINT, ONBOARDING_DIAL_IN } from "./constants";
import {
  badRequest,
  isJsonObject,
  readBoolean,
  readString,
  type DemoRequest,
  type JsonObject,
} from "./request";
import type { DemoState } from "./types";
import { iso, seededRandom } from "./util";

// ---------------------------------------------------------------------------
// Capabilities and sign-in
// ---------------------------------------------------------------------------

export function getCapabilities({ state }: DemoRequest): Capabilities {
  const base = {
    has_onboarding_number: true,
    onboarding_dial_in_e164: ONBOARDING_DIAL_IN,
    billing_enabled: false,
    supported_languages: ["en", "es"],
  } satisfies Partial<Capabilities>;
  // The preview shows the hosted product. `?auth=local_token` switches it to a
  // self-hosted server (token sign-in, the short home page) and
  // `?auth=saas_auth` switches back; the choice holds while the page is open.
  const preview = readUrlParams().get("auth");
  if (preview === "local_token") state.selfHosted = true;
  else if (preview === "saas_auth" || preview === "fish_oauth") state.selfHosted = false;
  return state.selfHosted
    ? { ...base, deployment_mode: "self_host", auth_mode: "local_token" }
    : { ...base, deployment_mode: "cloud", auth_mode: "saas_auth" };
}

export function getMe({ state }: DemoRequest): MeResponse {
  return { user: state.user, numbers: state.numbers, has_profile: true };
}

export function patchMe({ state, body }: DemoRequest): UserSummary {
  const name = readString(body, "display_name");
  const phone = readString(body, "personal_phone_e164");
  const cloneEnabled = readBoolean(body, "voice_clone_enabled");
  if (phone && !isValidE164(phone)) throw badRequest(E164_HINT, "invalid_phone");
  if (name !== undefined) state.user.display_name = name?.trim() || null;
  if (phone !== undefined) state.user.personal_phone_e164 = phone || null;
  if (cloneEnabled !== undefined) state.user.voice_clone_enabled = cloneEnabled;
  return state.user;
}

export function localLogin({ state, body }: DemoRequest): UserSummary {
  const token = readString(body, "token")?.trim();
  if (!token) throw badRequest("Enter your access token.", "missing_token");
  if (token === "wrong") {
    throw new ApiError(401, "invalid_token", "That token does not match this server.");
  }
  state.signedIn = true;
  return state.user;
}

/**
 * The return leg of the hosted sign-in. The preview has no identity provider:
 * any code opens the sample account, except `expired`, which is refused the
 * way a reused or stale code would be.
 */
export function completeOAuthSignIn({ state, body }: DemoRequest): OAuthCallbackResponse {
  const code = readString(body, "code")?.trim();
  if (!code || !readString(body, "state")) {
    throw badRequest("This sign-in link is incomplete.", "invalid_request");
  }
  if (code === "expired") {
    throw badRequest("This sign-in expired. Start again.", "invalid_grant");
  }
  state.signedIn = true;
  return { user_id: state.user.id, email: state.user.email, return_to: "/app" };
}

export function logout({ state }: DemoRequest): void {
  state.signedIn = false;
}

export function approveDevice({ body }: DemoRequest): void {
  const code = (readString(body, "user_code") ?? "").trim().toUpperCase();
  const valid = /^[A-Z0-9]{4}-?[A-Z0-9]{4}$/.test(code) && code.replace("-", "") !== "EXPIRED0";
  if (!valid) {
    throw new ApiError(
      404,
      "device_code_not_found",
      "That code was not found or has expired. Run fish-line login again.",
    );
  }
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

const PROFILE_TEXT_FIELDS = [
  "full_name",
  "preferred_name",
  "dob",
  "ssn_last4",
  "address",
  "city",
  "state",
  "zip_code",
  "email",
  "callback_phone",
  "notes",
] as const;

export function getProfile({ state }: DemoRequest): UserProfile {
  return state.profile;
}

/** Merges the patch: `null` clears a field, and a `null` account value removes that account. */
export function patchProfile({ state, body }: DemoRequest): UserProfile {
  const { profile } = state;
  for (const field of PROFILE_TEXT_FIELDS) {
    const value = readString(body, field);
    if (value !== undefined) profile[field] = value === null || value.trim() === "" ? null : value;
  }
  const language = readString(body, "preferred_language");
  if (language !== undefined) {
    if (language !== "en" && language !== "es") {
      throw badRequest("Choose English or Spanish.", "unsupported_language");
    }
    profile.preferred_language = language;
  }
  const useClone = readBoolean(body, "use_cloned_voice_by_default");
  if (useClone !== undefined) profile.use_cloned_voice_by_default = useClone;

  const accounts = body.accounts;
  if (accounts !== undefined) {
    if (!isJsonObject(accounts)) throw badRequest("Accounts must be a list of names and values.");
    for (const [name, value] of Object.entries(accounts)) {
      if (value === null) delete profile.accounts[name];
      else if (typeof value === "string") profile.accounts[name] = value;
      else throw badRequest(`The value for ${name} must be text.`);
    }
  }
  return profile;
}

// ---------------------------------------------------------------------------
// Phone numbers
// ---------------------------------------------------------------------------

const LOCALITIES: Record<string, readonly [locality: string, region: string]> = {
  "415": ["San Francisco", "CA"],
  "212": ["New York", "NY"],
  "305": ["Miami", "FL"],
  "512": ["Austin", "TX"],
  "206": ["Seattle", "WA"],
  "312": ["Chicago", "IL"],
  "617": ["Boston", "MA"],
  "213": ["Los Angeles", "CA"],
  "646": ["New York", "NY"],
  "628": ["San Francisco", "CA"],
};

const SEARCH_RESULTS = 8;

/** The hundred fictional 555-01xx numbers of an area code, in a fixed shuffled order. */
function fictionalNumbers(areaCode: string): string[] {
  const random = seededRandom(`numbers-${areaCode}`);
  const suffixes = Array.from({ length: 100 }, (_, index) => String(index).padStart(2, "0"));
  for (let i = suffixes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [suffixes[i], suffixes[j]] = [suffixes[j], suffixes[i]];
  }
  return suffixes.map((suffix) => `+1${areaCode}55501${suffix}`);
}

/** Numbers that already mean something in the demo and should not be offered for sale. */
function numbersInUse(state: DemoState): Set<string> {
  const inUse = new Set<string>([ONBOARDING_DIAL_IN]);
  for (const number of state.numbers) inUse.add(number.e164);
  for (const contact of state.inbound.vip_contacts) inUse.add(contact.phone_e164);
  for (const call of state.calls) {
    if (call.counterparty_e164) inUse.add(call.counterparty_e164);
  }
  if (state.user.personal_phone_e164) inUse.add(state.user.personal_phone_e164);
  return inUse;
}

export function listNumbers({ state }: DemoRequest): PhoneNumber[] {
  return state.numbers;
}

export function searchNumbers({ state, query }: DemoRequest): AvailablePhoneNumber[] {
  const requested = (query.get("area_code") ?? "").trim();
  if (requested && !/^\d{3}$/.test(requested)) {
    throw new ApiError(400, "invalid_area_code", "Area codes have three digits.");
  }
  const country = (query.get("country") ?? "US").toUpperCase();
  const contains = (query.get("contains") ?? "").trim();
  const digits = contains.replace(/\D/g, "");
  if (country !== "US" || (contains && !digits)) return [];

  const areaCode = requested || "415";
  const [locality, region] = LOCALITIES[areaCode] ?? [null, null];
  const inUse = numbersInUse(state);
  return fictionalNumbers(areaCode)
    .filter((e164) => !inUse.has(e164) && e164.slice(1).includes(digits))
    .slice(0, SEARCH_RESULTS)
    .map((e164) => ({ e164, region, locality }));
}

export function purchaseNumber({ state, body, now }: DemoRequest): PhoneNumber {
  const e164 = readString(body, "phone_number") ?? "";
  if (!isValidE164(e164)) throw badRequest(E164_HINT, "invalid_phone");
  if (state.numbers.some((number) => number.e164 === e164)) {
    throw new ApiError(409, "number_already_owned", "That number is already on your account.");
  }
  const serial = state.nextId;
  state.nextId += 1;
  const us = /^\+1(\d{3})\d{7}$/.exec(e164);
  const number: PhoneNumber = {
    id: `num_demo_${serial}`,
    fish_phone_number_id: `pn_demo_${e164.slice(1)}`,
    e164,
    country_code: "US",
    area_code: us ? us[1] : null,
    label: readString(body, "label")?.trim() || null,
    status: "active",
    created_at: iso(now),
  };
  state.numbers.push(number);
  return number;
}

export function releaseNumber({ state, params }: DemoRequest): void {
  const index = state.numbers.findIndex((number) => number.id === params[0]);
  if (index < 0) throw new ApiError(404, "number_not_found", "That number was not found.");
  state.numbers.splice(index, 1);
}

// ---------------------------------------------------------------------------
// Inbound rules and presence
// ---------------------------------------------------------------------------

export function getInboundContext({ state }: DemoRequest): InboundContext {
  return state.inbound;
}

function readContact(value: unknown): VipContact {
  if (!isJsonObject(value)) throw badRequest("Each contact needs a name and a phone number.");
  const contact: JsonObject = value;
  const name = readString(contact, "name")?.trim();
  const phone = readString(contact, "phone_e164") ?? "";
  if (!name) throw badRequest("Each contact needs a name.", "invalid_contact");
  if (!isValidE164(phone)) throw badRequest(E164_HINT, "invalid_phone");
  return {
    name,
    phone_e164: phone,
    notes: readString(contact, "notes")?.trim() || null,
    ring_through: readBoolean(contact, "ring_through") ?? false,
  };
}

export function putInboundContext({ state, body }: DemoRequest): InboundContext {
  const contacts = body.vip_contacts ?? [];
  if (!Array.isArray(contacts)) throw badRequest("Contacts must be a list.");
  state.inbound = {
    dnd_enabled: readBoolean(body, "dnd_enabled") ?? false,
    vip_contacts: contacts.map(readContact),
    custom_greeting_note: readString(body, "custom_greeting_note")?.trim() || null,
  };
  return state.inbound;
}

export function getPresence(): PresenceResponse {
  return { web_online: true, cli_interactive_online: false, cli_daemon_online: true };
}

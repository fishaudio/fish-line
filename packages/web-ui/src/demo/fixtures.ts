/**
 * Seed data for the demo. Every timestamp is derived from the moment of
 * seeding, so the sample account always looks like it was used today.
 */
import type { InboundContext, PhoneNumber, UserProfile, UserSummary } from "../lib/api";
import { demoCalls } from "./call-fixtures";
import {
  DEMO_VOICE_ID,
  HERO_CALL_ID,
  HERO_CONSULT_ID,
  MAIN_NUMBER_ID,
  NYC_NUMBER_ID,
  PHARMACY_CALL_ID,
} from "./constants";
import { heroScript, pharmacyScript } from "./scripts";
import type { DemoState } from "./types";
import { DAY, iso, timeOf } from "./util";

export type { DemoState } from "./types";

// ---------------------------------------------------------------------------
// Account
// ---------------------------------------------------------------------------

function demoUser(now: number): UserSummary {
  return {
    id: "usr_demo_alex",
    email: "alex@example.com",
    display_name: "Alex Chen",
    personal_phone_e164: "+14155550199",
    default_voice_id: DEMO_VOICE_ID,
    voice_clone_enabled: true,
    onboarding_status: "completed",
    created_at: iso(now - 41 * DAY),
  };
}

function demoProfile(): UserProfile {
  return {
    full_name: "Alex Chen",
    preferred_name: "Alex",
    dob: "1994-05-12",
    ssn_last4: "4829",
    address: "548 Market St",
    city: "San Francisco",
    state: "CA",
    zip_code: "94104",
    email: "alex@example.com",
    callback_phone: "+14155550199",
    preferred_language: "en",
    use_cloned_voice_by_default: true,
    accounts: {
      delta_skymiles: "9912345678",
      insurance_member_id: "UHC-88210",
      xfinity_account: "8155 30 004 1187342",
    },
    notes:
      "Prefers morning appointments. Never agree to upsells or new contracts " +
      "without checking with me first.",
  };
}

function demoNumbers(now: number): PhoneNumber[] {
  const number = (id: string, e164: string, label: string, daysAgo: number): PhoneNumber => ({
    id,
    fish_phone_number_id: `pn_demo_${e164.slice(2)}`,
    e164,
    country_code: "US",
    area_code: e164.slice(2, 5),
    label,
    status: "active",
    created_at: iso(now - daysAgo * DAY),
  });
  return [
    number(MAIN_NUMBER_ID, "+14155550101", "Main line", 41),
    number(NYC_NUMBER_ID, "+12125550147", "NYC clients", 9),
  ];
}

function demoInboundContext(): InboundContext {
  return {
    dnd_enabled: false,
    custom_greeting_note: "In meetings most afternoons. Take a message and text me a summary.",
    vip_contacts: [
      {
        name: "Mom",
        phone_e164: "+14155550111",
        notes: "Always put her through.",
        ring_through: true,
      },
      {
        name: "Dr. Patel's office",
        phone_e164: "+14155550162",
        notes: "Dentist. Appointment changes are fine to confirm.",
        ring_through: false,
      },
      {
        name: "Jordan (landlord)",
        phone_e164: "+15105550134",
        notes: "Urgent building issues only.",
        ring_through: true,
      },
      { name: "Maya Chen", phone_e164: "+12125550190", notes: "Sister.", ring_through: true },
    ],
  };
}

export function createDemoState(now: number): DemoState {
  const calls = demoCalls(now);
  const pending = calls
    .find((call) => call.id === HERO_CALL_ID)
    ?.consults.find((consult) => consult.id === HERO_CONSULT_ID);
  const expiresAt = pending?.expires_at ? timeOf(pending.expires_at) : now;
  return {
    seededAt: now,
    signedIn: true,
    selfHosted: false,
    user: demoUser(now),
    profile: demoProfile(),
    numbers: demoNumbers(now),
    inbound: demoInboundContext(),
    calls,
    scripts: {
      [HERO_CALL_ID]: heroScript(now, expiresAt),
      [PHARMACY_CALL_ID]: pharmacyScript(now),
    },
    onboarding: {},
    nextId: 1,
  };
}

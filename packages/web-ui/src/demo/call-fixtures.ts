/** The ten sample calls. Every timestamp is relative to the moment of seeding. */
import type {
  CallDetail,
  CallDirection,
  CallPurpose,
  ConsultRequestRecord,
  Language,
} from "../lib/api";
import {
  CONSULT_WAIT_MS,
  HERO_CALL_ID,
  HERO_CONSULT_ID,
  MAIN_NUMBER_ID,
  NYC_NUMBER_ID,
  PHARMACY_CALL_ID,
} from "./constants";
import { layoutTranscript, toTurns } from "./layout";
import {
  COURIER_LINES,
  DELTA_BRIEF,
  DELTA_LINES,
  DENTIST_BRIEF,
  DENTIST_LINES,
  DMV_BRIEF,
  MOM_LINES,
  PHARMACY_BRIEF,
  SELF_TEST_LINES,
  SPAM_LINES,
  TAQUERIA_BRIEF,
  TAQUERIA_LINES,
  XFINITY_BRIEF,
  XFINITY_LINES,
} from "./transcripts";
import type { CallAnalysis, Line } from "./types";
import { HOUR, iso, localTime } from "./util";

// ---------------------------------------------------------------------------
// Call builders
// ---------------------------------------------------------------------------

interface CallSeed {
  id: string;
  direction: CallDirection;
  purpose: CallPurpose;
  counterparty: string | null;
  numberId: string | null;
  language?: Language;
  cloned: boolean;
  brief: string | null;
}

function baseCall(seed: CallSeed, createdAt: number): CallDetail {
  return {
    id: seed.id,
    phone_number_id: seed.numberId,
    fish_session_id: `sess_${seed.id.replace(/^call_/, "")}`,
    direction: seed.direction,
    purpose: seed.purpose,
    counterparty_e164: seed.counterparty,
    language: seed.language ?? "en",
    used_cloned_voice: seed.cloned,
    status: "queued",
    summary: null,
    duration_ms: null,
    created_at: iso(createdAt),
    ended_at: null,
    brief_markdown: seed.brief,
    transcript: [],
    analysis: null,
    consults: [],
  };
}

interface Outcome {
  lines: Line[];
  targetMs?: number;
  summary: string;
  analysis: CallAnalysis;
  /** Consults pinned to marked lines of the transcript. */
  consults?: (marks: Record<string, number>, createdAt: number) => ConsultRequestRecord[];
}

/** A finished call. The first turn starts at `created_at`; the last one ends the call. */
function completedCall(seed: CallSeed, endedAt: number, outcome: Outcome): CallDetail {
  const layout = layoutTranscript(seed.id, outcome.lines, outcome.targetMs);
  const createdAt = endedAt - layout.durationMs;
  return {
    ...baseCall(seed, createdAt),
    status: "completed",
    summary: outcome.summary,
    duration_ms: layout.durationMs,
    ended_at: iso(endedAt),
    transcript: toTurns(layout, createdAt),
    analysis: outcome.analysis,
    consults: outcome.consults?.(layout.marks, createdAt) ?? [],
  };
}

function consult(
  id: string,
  callId: string,
  createdAt: number,
  fields: Pick<ConsultRequestRecord, "question" | "context" | "status"> &
    Partial<ConsultRequestRecord>,
): ConsultRequestRecord {
  return {
    id,
    call_id: callId,
    routed_to: null,
    reply_action: null,
    reply_text: null,
    created_at: iso(createdAt),
    answered_at: null,
    expires_at: iso(createdAt + CONSULT_WAIT_MS),
    ...fields,
  };
}

function facts(...pairs: [label: string, value: string][]): CallAnalysis["key_facts"] {
  return pairs.map(([label, value]) => ({ label, value }));
}

// ---------------------------------------------------------------------------
// The ten calls
// ---------------------------------------------------------------------------

function heroCall(now: number): CallDetail {
  const createdAt = now - 130_000;
  const layout = layoutTranscript(HERO_CALL_ID, DELTA_LINES);
  const askedAt = createdAt + layout.marks.skymiles;
  const pendingAt = now - 22_000;
  return {
    ...baseCall(
      {
        id: HERO_CALL_ID,
        direction: "outbound",
        purpose: "mission",
        counterparty: "+18005550142",
        numberId: MAIN_NUMBER_ID,
        cloned: true,
        brief: DELTA_BRIEF,
      },
      createdAt,
    ),
    status: "active",
    transcript: toTurns(layout, createdAt),
    consults: [
      consult("req_live_skymiles", HERO_CALL_ID, askedAt, {
        question:
          "The agent is asking for the SkyMiles number to pull up the booking. " +
          "It is not in the brief.",
        context: "Identity check before changing the reservation.",
        status: "answered",
        routed_to: "daemon_cli",
        reply_action: "reply",
        reply_text: "SkyMiles 9912345678 — it is also saved in the profile under delta_skymiles.",
        answered_at: iso(askedAt + 9000),
      }),
      consult(HERO_CONSULT_ID, HERO_CALL_ID, pendingAt, {
        question:
          "Saturday has a $180 fare difference; Sunday at 12:00 PM is free. " +
          "Which one should I take?",
        context:
          "Renee checked PA402 availability. Original flight: Friday 6:15 PM, SFO to JFK. " +
          "The brief allows up to $75 without asking.",
        status: "pending",
      }),
    ],
  };
}

function pharmacyCall(now: number): CallDetail {
  return baseCall(
    {
      id: PHARMACY_CALL_ID,
      direction: "outbound",
      purpose: "mission",
      counterparty: "+14155550173",
      numberId: MAIN_NUMBER_ID,
      cloned: false,
      brief: PHARMACY_BRIEF,
    },
    now - 6000,
  );
}

function xfinityCall(now: number): CallDetail {
  const id = "call_xfinity_bill";
  return completedCall(
    {
      id,
      direction: "outbound",
      purpose: "mission",
      counterparty: "+18005550188",
      numberId: MAIN_NUMBER_ID,
      cloned: true,
      brief: XFINITY_BRIEF,
    },
    now - 3 * HOUR,
    {
      lines: XFINITY_LINES,
      targetMs: 190_000,
      summary:
        "Lowered your Bay Fiber internet bill from $89.99 to $64.99 a month for 12 months, " +
        "with no contract and no early termination fee. The new rate starts on the next " +
        "billing cycle (the 18th); reference XF-7731942.",
      analysis: {
        outcome: "success",
        sentiment: "positive",
        follow_ups: [
          "Check that the first bill after the 18th shows $64.99.",
          "The price lock ends in 12 months. Call again before the rate goes back up.",
        ],
        key_facts: facts(
          ["New rate", "$64.99 a month"],
          ["Previous rate", "$89.99 a month"],
          ["Term", "12-month price lock, no contract"],
          ["Early termination fee", "None"],
          ["Starts", "Next billing cycle (the 18th)"],
          ["Reference", "XF-7731942"],
        ),
      },
      consults: (marks, createdAt) => [
        consult("req_xfinity_lock", id, createdAt + marks.consult, {
          question:
            "They are offering $64.99 a month if I agree to a 12-month price lock " +
            "with no contract. Should I accept?",
          context: "Marcus in billing checked the loyalty offers. The plan stays at 400 Mbps.",
          status: "answered",
          routed_to: "web_ui",
          reply_action: "reply",
          reply_text:
            "Yes — take it as long as there is no early termination fee. " +
            "Ask them to confirm that on the call.",
          answered_at: iso(createdAt + marks.consult + 14_000),
        }),
      ],
    },
  );
}

function momCall(now: number): CallDetail {
  return completedCall(
    {
      id: "call_inbound_mom",
      direction: "inbound",
      purpose: "reception",
      counterparty: "+14155550111",
      numberId: MAIN_NUMBER_ID,
      cloned: false,
      brief: null,
    },
    now - 5 * HOUR,
    {
      lines: MOM_LINES,
      summary:
        "Your mom called about dinner on Sunday. She is on your VIP list, so the call was " +
        "warm-transferred to your phone. You told her you will be there around 5:00 PM " +
        "with the wine.",
      analysis: {
        outcome: "transferred",
        sentiment: "positive",
        follow_ups: ["Dinner at Mom's on Sunday, around 5:00 PM. Bring the wine."],
        key_facts: facts(
          ["Caller", "Mom (VIP)"],
          ["Reason", "Head count for Sunday dinner"],
          ["Transferred to", "(415) 555-0199"],
        ),
      },
    },
  );
}

function dentistCall(now: number): CallDetail {
  return completedCall(
    {
      id: "call_dentist_reschedule",
      direction: "outbound",
      purpose: "mission",
      counterparty: "+14155550162",
      numberId: MAIN_NUMBER_ID,
      cloned: true,
      brief: DENTIST_BRIEF,
    },
    localTime(now, 1, 14, 42),
    {
      lines: DENTIST_LINES,
      targetMs: 110_000,
      summary:
        "Moved your cleaning with Dr. Patel from Thursday at 3:00 PM to next Tuesday at " +
        "9:30 AM. There is no rescheduling fee, and a confirmation is on its way to " +
        "alex@example.com.",
      analysis: {
        outcome: "success",
        sentiment: "positive",
        follow_ups: ["Add the cleaning to your calendar: next Tuesday at 9:30 AM."],
        key_facts: facts(
          ["New appointment", "Next Tuesday, 9:30 AM"],
          ["Previous appointment", "Thursday, 3:00 PM"],
          ["Dentist", "Dr. Patel"],
          ["Rescheduling fee", "None"],
        ),
      },
    },
  );
}

function courierCall(now: number): CallDetail {
  const id = "call_inbound_courier";
  return completedCall(
    {
      id,
      direction: "inbound",
      purpose: "reception",
      counterparty: "+16505550128",
      numberId: MAIN_NUMBER_ID,
      cloned: false,
      brief: null,
    },
    localTime(now, 1, 9, 17),
    {
      lines: COURIER_LINES,
      summary:
        "Dan from Bay Parcel asked for the building gate code to drop off a package. You " +
        "could not be reached, so the code was not shared. He left a notice on the gate: " +
        "pick it up at the Bryant Street depot after 5:00 PM or schedule a redelivery " +
        "(tracking ends in 4471).",
      analysis: {
        outcome: "partial",
        sentiment: "neutral",
        follow_ups: [
          "Pick up the package at the Bryant Street depot after 5:00 PM, or schedule a redelivery.",
          "Decide whether couriers may be given the gate code next time.",
        ],
        key_facts: facts(
          ["Caller", "Dan, Bay Parcel"],
          ["Gate code", "Not shared"],
          ["Tracking", "Ends in 4471"],
        ),
      },
      consults: (marks, createdAt) => [
        consult("req_courier_gate", id, createdAt + marks.consult, {
          question:
            "A courier is asking for the building gate code to leave a package. " +
            "Can I share it?",
          context: "Dan from Bay Parcel is at 548 Market St and says he cannot wait long.",
          status: "timed_out",
          routed_to: "offline_fallback",
          // Nobody was online, so the agent stopped waiting after the short grace window.
          expires_at: iso(createdAt + marks.consult + 8000),
        }),
      ],
    },
  );
}

function taqueriaCall(now: number): CallDetail {
  return completedCall(
    {
      id: "call_taqueria_es",
      direction: "outbound",
      purpose: "mission",
      counterparty: "+14155550186",
      numberId: MAIN_NUMBER_ID,
      language: "es",
      cloned: true,
      brief: TAQUERIA_BRIEF,
    },
    localTime(now, 2, 17, 24),
    {
      lines: TAQUERIA_LINES,
      summary:
        "Booked a table for four at Taqueria La Paloma this Friday at 7:30 PM, under the " +
        "name Alex. It is an indoor table by the window, vegetarian options are confirmed, " +
        "and they hold the table for 15 minutes.",
      analysis: {
        outcome: "success",
        sentiment: "positive",
        follow_ups: ["Arrive by 7:45 PM on Friday; the table is held for 15 minutes."],
        key_facts: facts(
          ["Reservation", "Friday, 7:30 PM"],
          ["Party", "4, under the name Alex"],
          ["Table", "Inside, by the window"],
          ["Vegetarian options", "Mushroom, nopales, and rajas tacos; quesadillas"],
        ),
      },
    },
  );
}

function dmvCall(now: number): CallDetail {
  const createdAt = localTime(now, 2, 10, 6);
  return {
    ...baseCall(
      {
        id: "call_failed_dmv",
        direction: "outbound",
        purpose: "mission",
        counterparty: "+18005550133",
        numberId: MAIN_NUMBER_ID,
        cloned: false,
        brief: DMV_BRIEF,
      },
      createdAt,
    ),
    status: "failed",
    ended_at: iso(createdAt + 45_000),
    summary:
      "No answer after 45 seconds. The line rang out without reaching a person or voicemail.",
    analysis: {
      outcome: "no_answer",
      sentiment: "neutral",
      follow_ups: ["Try again on a weekday morning, when the phone lines are quieter."],
      key_facts: facts(["Rang for", "45 seconds"], ["Voicemail", "None"]),
    },
  };
}

function spamCall(now: number): CallDetail {
  return completedCall(
    {
      id: "call_inbound_spam",
      direction: "inbound",
      purpose: "reception",
      counterparty: "+18885550142",
      numberId: NYC_NUMBER_ID,
      cloned: false,
      brief: null,
    },
    localTime(now, 3, 13, 31),
    {
      lines: SPAM_LINES,
      summary:
        "A recorded car-warranty pitch. The call was screened, declined politely, and " +
        "ended without being forwarded to you.",
      analysis: {
        outcome: "screened",
        sentiment: "neutral",
        follow_ups: [],
        key_facts: facts(["Caller", "Automated warranty pitch"], ["Forwarded to you", "No"]),
      },
    },
  );
}

function selfTestCall(now: number): CallDetail {
  return completedCall(
    {
      id: "call_self_test",
      direction: "web_dial_in",
      purpose: "self_test",
      counterparty: null,
      numberId: null,
      cloned: true,
      brief: null,
    },
    localTime(now, 6, 20, 12),
    {
      lines: SELF_TEST_LINES,
      summary:
        "A test in the browser. Your agent spoke in your cloned voice, and the audio " +
        "was clear in both directions.",
      analysis: {
        outcome: "success",
        sentiment: "positive",
        follow_ups: [],
        key_facts: facts(["Voice", "Your cloned voice"], ["Audio", "Clear in both directions"]),
      },
    },
  );
}

/** Newest first. */
export function demoCalls(now: number): CallDetail[] {
  const calls = [
    heroCall(now),
    pharmacyCall(now),
    xfinityCall(now),
    momCall(now),
    dentistCall(now),
    courierCall(now),
    taqueriaCall(now),
    dmvCall(now),
    spamCall(now),
    selfTestCall(now),
  ];
  return calls.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

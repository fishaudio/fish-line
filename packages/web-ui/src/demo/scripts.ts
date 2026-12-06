/**
 * What gets said on the simulated live calls, as timed script steps. The clock
 * that applies them lives in `live-call.ts`.
 */
import type { ConsultAction, Language } from "../lib/api";
import { formatPhone } from "../lib/format";
import { HERO_CONSULT_ID } from "./constants";
import type { CallAnalysis, ScriptStep, TurnRole } from "./types";
import { speakMs } from "./util";

type ScriptLine = readonly [role: TurnRole, text: string];

const HERO_FILLER_EVERY_MS = 9000;
const HERO_FILLERS: readonly ScriptLine[] = [
  ["agent", "Still with you — just confirming one detail on my end."],
  ["user", "No problem, take your time."],
  ["agent", "Thanks for your patience, Renee. I should have an answer shortly."],
  ["user", "That's fine. Both options are still showing as available."],
  ["agent", "Good to know. I'm just waiting on a quick confirmation."],
  ["user", "Sure thing. I'm here whenever you're ready."],
  ["agent", "I appreciate you holding. It should only be another moment."],
  ["user", "No rush at all."],
];

const PHARMACY_LINES: readonly ScriptLine[] = [
  ["user", "Thanks for calling Mission Street Pharmacy. How can I help?"],
  ["agent", "Hi, I'm calling for Alex Chen to check on a prescription refill."],
  ["user", "Sure. Can you confirm the date of birth?"],
  ["agent", "It's May 12th, 1994."],
  ["user", "Thanks. It's being filled now and will be ready after 3:00 PM."],
  ["agent", "Great. How late is the pickup counter open, and what is the copay?"],
  ["user", "We're open until 8:00 PM, and the copay is $10."],
  ["agent", "Perfect, thank you. Have a good day!"],
];

/** Written to make sense after any brief. */
function missionLines(language: Language, owner: string | null): ScriptLine[] {
  if (language === "es") {
    return [
      ["user", "Hola, gracias por llamar. ¿En qué le puedo ayudar?"],
      ["agent", `Hola. Llamo de parte de ${owner ?? "mi cliente"} con una solicitud rápida.`],
      ["user", "Claro que sí. ¿Qué necesita?"],
      ["agent", "Tengo aquí todos los detalles, así que no le quito mucho tiempo."],
      ["user", "Entiendo. Permítame un momento para atenderlo."],
      ["agent", "Muchas gracias, se lo agradezco."],
      ["user", "Listo, ya quedó. Todo está confirmado de nuestra parte."],
      ["agent", "Perfecto, eso es todo. Gracias por su ayuda. ¡Que tenga buen día!"],
    ];
  }
  return [
    ["user", "Hello, thanks for calling. How can I help you today?"],
    ["agent", `Hi there. I'm calling on behalf of ${owner ?? "my client"} with a quick request.`],
    ["user", "Of course. What can I do for you?"],
    ["agent", "I have all the details here, so this should only take a minute."],
    ["user", "Okay, I see. Give me one moment to take care of that."],
    ["agent", "Thank you, I appreciate it."],
    ["user", "All right, that's all set. I've confirmed everything on our end."],
    ["agent", "Perfect, that's everything. Thanks for your help, and have a great day!"],
  ];
}

const PHONE_TEST_LINES: readonly ScriptLine[] = [
  ["agent", "Hi, this is your Fish Line assistant calling for a quick test."],
  ["user", "Hey, I can hear you. This is just a test."],
  ["agent", "Great. I can hear you clearly too, so your line is ready."],
  ["user", "Sounds good. Thanks!"],
  ["agent", "You're welcome. Goodbye!"],
];

const WEB_TEST_LINES: readonly ScriptLine[] = [
  ["agent", "Hi, this is your Fish Line assistant. Can you hear me all right?"],
  ["user", "Yes, I can hear you fine."],
  ["agent", "Wonderful. Say anything you like and I will answer, just like on a real call."],
  ["user", "Okay. What can you help me with?"],
  ["agent", "I can place calls for you, answer your line, and check with you on decisions."],
  ["user", "Got it. That's all I wanted to test."],
  ["agent", "Sounds good. You can end the test whenever you're ready."],
];

/** Lays lines out back to back from `startAt`, each sized from its text. */
function scheduleTurns(
  startAt: number,
  lines: readonly ScriptLine[],
  gapMs: number,
): ScriptStep[] {
  let cursor = startAt;
  return lines.map(([role, text]) => {
    const step: ScriptStep = { at: cursor, kind: "turn", role, text };
    cursor += speakMs(text) + gapMs;
    return step;
  });
}

export function analysisOf(
  outcome: CallAnalysis["outcome"],
  sentiment: CallAnalysis["sentiment"],
  follow_ups: string[],
  key_facts: [label: string, value: string][],
): CallAnalysis {
  return {
    outcome,
    sentiment,
    follow_ups,
    key_facts: key_facts.map(([label, value]) => ({ label, value })),
  };
}

// ---------------------------------------------------------------------------
// Seeded calls
// ---------------------------------------------------------------------------

/** Small talk while the fare question is pending, then the moment the agent stops waiting. */
export function heroScript(seededAt: number, expiresAt: number): ScriptStep[] {
  const fillers = HERO_FILLERS.map(
    ([role, text], index): ScriptStep => ({
      at: seededAt + (index + 1) * HERO_FILLER_EVERY_MS,
      kind: "turn",
      role,
      text,
      filler: true,
    }),
  );
  return [...fillers, { at: expiresAt, kind: "expire", consultId: HERO_CONSULT_ID }];
}

/** Queued for 20 seconds, then a slow conversation that wraps up 50 seconds later. */
export function pharmacyScript(seededAt: number): ScriptStep[] {
  const activeAt = seededAt + 20_000;
  return [
    { at: activeAt, kind: "activate" },
    ...scheduleTurns(activeAt + 1500, PHARMACY_LINES, 2200),
    {
      at: activeAt + 50_000,
      kind: "complete",
      summary:
        "Your refill will be ready for pickup today after 3:00 PM. " +
        "The counter is open until 8:00 PM and the copay is $10.00.",
      analysis: analysisOf(
        "success",
        "positive",
        ["Pick up the refill today between 3:00 PM and 8:00 PM."],
        [
          ["Ready", "Today after 3:00 PM"],
          ["Counter closes", "8:00 PM"],
          ["Copay", "$10.00"],
        ],
      ),
    },
  ];
}

// ---------------------------------------------------------------------------
// The hero call, once its fare question is settled
// ---------------------------------------------------------------------------

const FARE_OPTIONS = "Saturday at 8:40 AM for $180 more, or Sunday at 12:00 PM at no charge";

/** Nobody answered in time: the agent excuses itself and the call ends unchanged. */
export function heroTimeoutSteps(at: number): ScriptStep[] {
  return [
    {
      at: at + 2000,
      kind: "turn",
      role: "agent",
      text: "I need to confirm with Alex and call you back. Thank you!",
    },
    {
      at: at + 6000,
      kind: "complete",
      summary:
        "You could not be reached in time to choose between the two options Renee offered " +
        `(${FARE_OPTIONS}), so nothing was changed. PA402 on Friday at 6:15 PM is still ` +
        "booked under HX4PQL, and Renee was told we would call back.",
      analysis: analysisOf(
        "partial",
        "neutral",
        ["Call Pacific Air again to pick Saturday ($180 more) or Sunday (no charge)."],
        [
          ["Reservation", "Unchanged — PA402, Friday 6:15 PM"],
          ["Option A", "Saturday 8:40 AM, $180 fare difference"],
          ["Option B", "Sunday 12:00 PM, no change in fare"],
        ],
      ),
    },
  ];
}

export interface Owner {
  name: string | null;
  phone: string | null;
}

/** How the call plays out after the owner answers at `now`. */
export function heroReplySteps(
  action: ConsultAction,
  text: string,
  now: number,
  owner: Owner,
): ScriptStep[] {
  const turn = (afterMs: number, role: TurnRole, line: string): ScriptStep => ({
    at: now + afterMs,
    kind: "turn",
    role,
    text: line,
  });

  if (action === "transfer_to_owner") {
    const target = owner.phone ? formatPhone(owner.phone) : "your phone";
    const greeting = `Hi Renee, this is ${owner.name ?? "Alex"}.`;
    return [
      turn(2000, "tool", `Warm transfer to ${target} — ringing`),
      turn(6000, "tool", "Connected. You are on the line with Renee."),
      turn(9000, "human", `${greeting} Thanks for holding — I can take it from here.`),
      {
        at: now + 14_000,
        kind: "complete",
        summary:
          `Warm-transferred the call to you at ${target} so you could choose between the ` +
          `options Renee offered: ${FARE_OPTIONS}. You took it from there.`,
        analysis: analysisOf(
          "transferred",
          "neutral",
          ["Note the new confirmation code from your conversation with Renee."],
          [
            ["Transferred to", target],
            ["Option A", "Saturday 8:40 AM, $180 fare difference"],
            ["Option B", "Sunday 12:00 PM, no change in fare"],
          ],
        ),
      },
    ];
  }

  if (action === "hangup") {
    return [
      turn(2000, "agent", "Thanks for your help, Renee. We will call back."),
      {
        at: now + 5000,
        kind: "complete",
        summary:
          "Ended the call at your request without changing the reservation. " +
          "PA402 on Friday at 6:15 PM is still booked under HX4PQL.",
        analysis: analysisOf(
          "partial",
          "neutral",
          ["Call Pacific Air again if you still want to move the flight."],
          [["Reservation", "Unchanged — PA402, Friday 6:15 PM"]],
        ),
      },
    ];
  }

  return [
    turn(2000, "agent", `Thanks for holding, Renee. Here is what we would like to do: ${text}`),
    turn(7000, "user", "All set. Confirmation code GK7H2Q, and you keep seat 14C on the aisle."),
    turn(12_000, "agent", "Perfect. Thank you so much, Renee."),
    turn(15_000, "user", "You're welcome. Goodbye!"),
    {
      at: now + 17_000,
      kind: "complete",
      summary:
        `Rebooked with Renee following your instruction: "${text}" — new confirmation ` +
        "code GK7H2Q, seat 14C on the aisle, checked bag carried over.",
      analysis: analysisOf(
        "success",
        "positive",
        ["Watch for the updated itinerary email from Pacific Air."],
        [
          ["Confirmation", "GK7H2Q"],
          ["Seat", "14C (aisle)"],
          ["Checked bag", "Carried over"],
          ["Your instruction", text],
        ],
      ),
    },
  ];
}

// ---------------------------------------------------------------------------
// Calls started from the app
// ---------------------------------------------------------------------------

/** Queued, connected after 4 seconds, done 40 seconds after that. */
export function missionScript(
  now: number,
  language: Language,
  owner: string | null,
  to: string,
): ScriptStep[] {
  const activeAt = now + 4000;
  return [
    { at: activeAt, kind: "activate" },
    ...scheduleTurns(activeAt + 800, missionLines(language, owner), 600),
    {
      at: activeAt + 40_000,
      kind: "complete",
      summary:
        `Reached ${formatPhone(to)} and walked them through your brief. ` +
        "They confirmed the request on the call and no follow-up is needed.",
      analysis: analysisOf(
        "success",
        "positive",
        [],
        [["Result", "Request confirmed on the call"]],
      ),
    },
  ];
}

/** Phone tests ring after 3 seconds and last 25; browser tests start at once and last 60. */
export function selfTestScript(now: number, onPhone: boolean, cloned: boolean): ScriptStep[] {
  const activeAt = onPhone ? now + 3000 : now;
  const voice = cloned ? "your cloned voice" : "the standard assistant voice";
  const steps: ScriptStep[] = onPhone
    ? [{ at: activeAt, kind: "activate" }, ...scheduleTurns(activeAt + 800, PHONE_TEST_LINES, 800)]
    : scheduleTurns(activeAt + 1500, WEB_TEST_LINES, 3000);
  return [
    ...steps,
    {
      at: activeAt + (onPhone ? 25_000 : 60_000),
      kind: "complete",
      summary:
        `Test call ${onPhone ? "to your phone" : "in the browser"} completed. Your agent ` +
        `spoke in ${voice} and the audio was clear in both directions.`,
      analysis: analysisOf("success", "positive", [], [["Voice", voice]]),
    },
  ];
}

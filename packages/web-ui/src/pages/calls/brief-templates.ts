export interface BriefTemplate {
  id: string;
  /** The chip label. */
  label: string;
  /** A starting brief. The parts in [brackets] are for the owner to replace. */
  brief: string;
}

export const BRIEF_TEMPLATES: BriefTemplate[] = [
  {
    id: "reschedule",
    label: "Reschedule an appointment",
    brief: [
      "Call [business name] and move my appointment on [current date and time] to a new time.",
      "",
      "What I want:",
      "- A new slot on [preferred days], ideally in the [morning or afternoon].",
      "- The same provider if possible: [provider name].",
      "",
      "Before you hang up, collect:",
      "- The new date and time, and who you spoke with.",
      "- Any rescheduling fee or cancellation rule.",
      "- Whether a confirmation will be sent, and to which email or number.",
      "",
      "Check with me first if:",
      "- The earliest slot is later than [latest acceptable date].",
      "- There is a fee of more than [amount].",
      "",
      "If nobody answers, leave a short voicemail asking them to call me back.",
    ].join("\n"),
  },
  {
    id: "negotiate",
    label: "Negotiate a bill",
    brief: [
      "Call [provider name] about my [service] bill. I pay [current monthly price] and want a " +
        "lower rate without losing [what must stay the same].",
      "",
      "How to handle it:",
      "- Ask for the retention team and any promotions on my account.",
      "- If they will not move, mention that I am comparing offers from [competitor].",
      "- Stay polite, and do not agree to add-ons or bundles.",
      "",
      "Before you hang up, collect:",
      "- The new monthly price, how long it lasts, and when it starts.",
      "- Any contract, fee, or change to the plan.",
      "- A reference number and the name of the person you spoke with.",
      "",
      "Check with me first if:",
      "- The offer needs a contract longer than [number] months.",
      "- The best price is still above [target price].",
    ].join("\n"),
  },
  {
    id: "book-table",
    label: "Book a table",
    brief: [
      "Call [restaurant name] and book a table for [number] people on [date] at [time].",
      "",
      "What I want:",
      "- The booking under the name [name].",
      "- [Seating preference, for example a quiet table or outdoors].",
      "- Tell them about [allergies or dietary needs] and ask what they can offer.",
      "",
      "Before you hang up, collect:",
      "- The confirmed date, time, and party size.",
      "- How long they hold the table and whether a deposit is needed.",
      "- Their cancellation policy.",
      "",
      "Check with me first if:",
      "- That time is not available and the closest option is more than [number] minutes away.",
      "- They ask for a card number or a deposit.",
    ].join("\n"),
  },
];

/** Exact `[placeholder]` tokens shipped inside `BRIEF_TEMPLATES`. */
const TEMPLATE_PLACEHOLDERS = new Set<string>(
  BRIEF_TEMPLATES.flatMap((t) => Array.from(t.brief.matchAll(/\[[^\]\n]{1,80}\](?!\()/g), (m) => m[0])),
);

const BRACKET_TOKEN = /\[[^\]\n]{1,80}\](?!\()/g;

/**
 * Where the first unreplaced template `[placeholder]` sits in a brief, or `null` when there is none.
 * Only matches actual tokens from `BRIEF_TEMPLATES` so user-typed checkboxes (`- [ ]`) or reference
 * codes (`[A-1234]`) never block placing a call.
 */
export function findPlaceholder(brief: string): { start: number; end: number } | null {
  for (const match of brief.matchAll(BRACKET_TOKEN)) {
    if (TEMPLATE_PLACEHOLDERS.has(match[0])) {
      return { start: match.index, end: match.index + match[0].length };
    }
  }
  return null;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

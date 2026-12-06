export interface KeyFact {
  label: string;
  value: string;
}

export interface ParsedAnalysis {
  outcome: string | null;
  keyFacts: KeyFact[];
  followUps: string[];
}

const EMPTY: ParsedAnalysis = { outcome: null, keyFacts: [], followUps: [] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asText(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return null;
}

function humanize(key: string): string {
  const words = key.replace(/[_-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function parseFacts(raw: unknown): KeyFact[] {
  const facts: KeyFact[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!isRecord(entry)) continue;
      const label = asText(entry.label ?? entry.name ?? entry.key);
      const value = asText(entry.value);
      if (label && value) facts.push({ label, value });
    }
  } else if (isRecord(raw)) {
    for (const [key, entry] of Object.entries(raw)) {
      const value = asText(entry);
      if (value) facts.push({ label: humanize(key), value });
    }
  }
  return facts;
}

function parseFollowUps(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const items: string[] = [];
  for (const entry of raw) {
    const text = asText(isRecord(entry) ? (entry.text ?? entry.title) : entry);
    if (text) items.push(text);
  }
  return items;
}

/**
 * Post-call analysis arrives as free-form JSON (sometimes as a JSON string).
 * Only the parts the pane knows how to show are kept; anything else is ignored.
 */
export function parseAnalysis(raw: unknown): ParsedAnalysis {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      return EMPTY;
    }
  }
  if (!isRecord(value)) return EMPTY;
  return {
    outcome: typeof value.outcome === "string" ? value.outcome.trim() || null : null,
    keyFacts: parseFacts(value.key_facts),
    followUps: parseFollowUps(value.follow_ups),
  };
}

export interface ValuePart {
  text: string;
  /** Phone numbers, reference codes and long digit runs are set in the monospace face. */
  code: boolean;
}

/**
 * Amounts and clock times read as prose. Matching them first keeps their
 * digits from being picked up by the code patterns.
 */
const PROSE_NUMBER = [
  String.raw`\$\d[\d,]*(?:\.\d+)?`, // $64.99
  String.raw`\b\d{1,2}:\d{2}(?: ?[AP]M)?\b`, // 9:30 AM
];

const CODE = [
  String.raw`\(\d{3}\) \d{3}-\d{4}`, // (415) 555-0199
  String.raw`\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9]+(?:-[A-Z0-9]+)*\b`, // XF-7731942, 14C
  String.raw`\b\d{4,}\b`, // 4471
];

const TOKEN = new RegExp(`${PROSE_NUMBER.join("|")}|(${CODE.join("|")})`, "g");

/** Splits a fact value so the parts that read like codes can be styled apart. */
export function splitValue(value: string): ValuePart[] {
  const parts: ValuePart[] = [];
  let cursor = 0;
  for (const match of value.matchAll(TOKEN)) {
    const code = match[1];
    if (code === undefined) continue;
    const start = match.index;
    if (start > cursor) parts.push({ text: value.slice(cursor, start), code: false });
    parts.push({ text: code, code: true });
    cursor = start + code.length;
  }
  if (cursor < value.length) parts.push({ text: value.slice(cursor), code: false });
  return parts;
}

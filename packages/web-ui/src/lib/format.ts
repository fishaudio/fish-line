/** Strict E.164: `+` followed by 7 to 15 digits, the first one non-zero (mirrors the server). */
export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(phone);
}

/**
 * Reads what a person typed as a phone number. Returns the E.164 form, or
 * `null` when it is not a complete number. Ten digits are read as a US number
 * and eleven digits starting with 1 as US with its country code; any other
 * country needs a typed `+`. Nothing is guessed: nine digits must never
 * quietly become a number in another country.
 */
export function parsePhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    const e164 = `+${digits}`;
    if (!isValidE164(e164)) return null;
    return e164.startsWith("+1") && e164.length !== 12 ? null : e164;
  }
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

/**
 * The E.164 form of a typed number when it is complete; otherwise the text as
 * typed, so an unfinished number is never rewritten into a different one.
 */
export function normalizePhoneInput(input: string): string {
  return parsePhone(input) ?? input.trim();
}

/** `+14155550101` becomes `(415) 555-0101`; other countries keep the E.164 form. */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return "Unknown number";
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  if (us) return `(${us[1]}) ${us[2]}-${us[3]}`;
  return e164;
}

/** `+1 (415) 555-0101`, for places where the country code matters. */
export function formatPhoneInternational(e164: string | null | undefined): string {
  if (!e164) return "Unknown number";
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  if (us) return `+1 (${us[1]}) ${us[2]}-${us[3]}`;
  return e164;
}

/** `135000` becomes `2:15`; an hour or more becomes `1:02:15`. */
export function formatClock(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "0:00";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${ss}`;
  return `${minutes}:${ss}`;
}

/** `135000` becomes `2m 15s`. */
export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "—";
  const totalSeconds = Math.round(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** `Just now`, `4m ago`, `2h ago`, `Yesterday`, `Mon`, `Nov 28`. */
export function formatRelativeTime(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "";
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return "";
  const diff = now - time;
  if (diff < 45_000) return "Just now";
  if (diff < 60 * 60_000) return `${Math.max(1, Math.round(diff / 60_000))}m ago`;
  const days = Math.round((startOfDay(new Date(now)) - startOfDay(new Date(time))) / DAY_MS);
  if (days === 0) return `${Math.round(diff / (60 * 60_000))}h ago`;
  if (days === 1) return "Yesterday";
  if (days < 7) return new Date(time).toLocaleDateString("en-US", { weekday: "short" });
  return new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** `Today`, `Yesterday`, or `Monday, Nov 30` for grouping lists by day. */
export function formatDayLabel(iso: string, now: number = Date.now()): string {
  const time = new Date(iso).getTime();
  const days = Math.round((startOfDay(new Date(now)) - startOfDay(new Date(time))) / DAY_MS);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return new Date(time).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

/** `10:32 AM`. */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

/** `Dec 4, 10:32 AM`. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** `Dec 4, 2026`. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Up to two initials for an avatar. */
export function initialsOf(name: string | null | undefined): string {
  if (!name) return "";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

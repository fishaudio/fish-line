import type { Language, UserProfile, UserProfilePatch } from "../../lib/api";
import { formatPhoneInternational, parsePhone } from "../../lib/format";

export const NOTES_MAX_LENGTH = 2000;
const ACCOUNT_NAME_MAX_LENGTH = 48;

/** The vault's text fields, in the order they appear on screen. */
export const TEXT_FIELDS = [
  "full_name",
  "preferred_name",
  "dob",
  "ssn_last4",
  "email",
  "callback_phone",
  "address",
  "city",
  "state",
  "zip_code",
  "notes",
] as const;

export type TextField = (typeof TEXT_FIELDS)[number];

export interface AccountRow {
  /** Stable for the life of the row, so focus and errors survive a rename. */
  id: string;
  name: string;
  value: string;
}

export type ProfileForm = Record<TextField, string> & {
  preferred_language: Language;
  accounts: AccountRow[];
};

/** What the user has changed so far, laid over the loaded profile. */
export type ProfileEdits = Partial<ProfileForm>;

export type AccountPart = "name" | "value";
export type FieldKey = TextField | `account:${string}:${AccountPart}`;
export type FormErrors = Partial<Record<FieldKey, string>>;

export function accountKey(rowId: string, part: AccountPart): FieldKey {
  return `account:${rowId}:${part}`;
}

function isRealDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function pad(part: number, length = 2): string {
  return String(part).padStart(length, "0");
}

/**
 * Reads a date of birth as `YYYY-MM-DD`. Accepts the stored form and the US
 * `M/D/YYYY` form an older record may hold; anything else reads as empty.
 */
export function toIsoDate(raw: string): string {
  const text = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const us = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  const parts = iso
    ? [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    : us
      ? [Number(us[3]), Number(us[1]), Number(us[2])]
      : null;
  if (!parts) return "";
  const [year, month, day] = parts;
  return isRealDate(year, month, day) ? `${pad(year, 4)}-${pad(month)}-${pad(day)}` : "";
}

export function todayIsoDate(now: Date = new Date()): string {
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Account names are identifiers: lower-case letters, digits and underscores. */
export function normalizeAccountName(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, ACCOUNT_NAME_MAX_LENGTH);
}

export function formatSsnInput(input: string): string {
  return input.replace(/\D/g, "").slice(0, 4);
}

/** Digits only, with the ZIP+4 hyphen added for the user so a numeric keypad is enough. */
export function formatZipInput(input: string): string {
  const digits = input.replace(/\D/g, "").slice(0, 9);
  return digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
}

/**
 * How a phone number reads inside the field: a complete number as
 * `+1 (415) 555-0199`, anything else exactly as typed. It is stored as E.164.
 */
export function formatPhoneField(raw: string): string {
  const e164 = parsePhone(raw);
  return e164 ? formatPhoneInternational(e164) : raw;
}

function languageOf(profile: UserProfile): Language {
  return profile.preferred_language === "es" ? "es" : "en";
}

export function formFromProfile(profile: UserProfile): ProfileForm {
  const accounts = Object.entries(profile.accounts ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => ({ id: `saved:${name}`, name, value }));
  return {
    full_name: profile.full_name ?? "",
    preferred_name: profile.preferred_name ?? "",
    dob: toIsoDate(profile.dob ?? ""),
    ssn_last4: profile.ssn_last4 ?? "",
    email: profile.email ?? "",
    callback_phone: formatPhoneField(profile.callback_phone ?? ""),
    address: profile.address ?? "",
    city: profile.city ?? "",
    state: profile.state ?? "",
    zip_code: profile.zip_code ?? "",
    notes: profile.notes ?? "",
    preferred_language: languageOf(profile),
    accounts,
  };
}

/** The value a field would be stored as: trimmed, in its canonical form, `null` when empty. */
function stored(field: TextField, raw: string | null | undefined): string | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  if (field === "callback_phone") return parsePhone(text) ?? text;
  if (field === "dob") return toIsoDate(text) || null;
  return text;
}

function isUntouched(saved: ReadonlyMap<string, string>, row: AccountRow): boolean {
  return saved.get(row.name) === row.value;
}

/**
 * The account entries to send: a new or changed value by name, `null` for a
 * name that is gone. A rename is the old name removed and the new one added.
 * Rows that are still missing a name or a value are left out.
 */
export function accountChanges(
  savedAccounts: Record<string, string>,
  rows: readonly AccountRow[],
): Record<string, string | null> {
  const saved = new Map(Object.entries(savedAccounts));
  const next = new Map<string, string>();
  for (const row of rows) {
    if (isUntouched(saved, row)) {
      next.set(row.name, row.value);
      continue;
    }
    const name = row.name.trim();
    const value = row.value.trim();
    if (name && value) next.set(name, value);
  }
  const changes: [string, string | null][] = [];
  for (const name of saved.keys()) {
    if (!next.has(name)) changes.push([name, null]);
  }
  for (const [name, value] of next) {
    if (saved.get(name) !== value) changes.push([name, value]);
  }
  return Object.fromEntries(changes);
}

/**
 * Only what differs from the loaded profile. A cleared field is sent as `null`.
 * Voice defaults belong to the Voice screen and are never part of this patch.
 */
export function buildPatch(profile: UserProfile, form: ProfileForm): UserProfilePatch {
  const patch: UserProfilePatch = {};
  for (const field of TEXT_FIELDS) {
    const next = stored(field, form[field]);
    if (next !== stored(field, profile[field])) patch[field] = next;
  }
  if (form.preferred_language !== languageOf(profile)) {
    patch.preferred_language = form.preferred_language;
  }
  const accounts = accountChanges(profile.accounts ?? {}, form.accounts);
  if (Object.keys(accounts).length > 0) patch.accounts = accounts;
  return patch;
}

export function isEmptyPatch(patch: UserProfilePatch): boolean {
  return Object.keys(patch).length === 0;
}

/** True while the form differs from the loaded profile, including half-filled account rows. */
export function hasUnsavedChanges(profile: UserProfile, form: ProfileForm): boolean {
  if (!isEmptyPatch(buildPatch(profile, form))) return true;
  const saved = new Map(Object.entries(profile.accounts ?? {}));
  return form.accounts.some(
    (row) =>
      !isUntouched(saved, row) && Boolean(row.name.trim()) !== Boolean(row.value.trim()),
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ZIP = /^\d{5}(-\d{4})?$/;
const EARLIEST_BIRTH_DATE = "1900-01-01";

export function validateForm(form: ProfileForm, now: Date = new Date()): FormErrors {
  const errors: FormErrors = {};

  const dob = form.dob.trim();
  if (dob) {
    const iso = toIsoDate(dob);
    if (!iso || iso < EARLIEST_BIRTH_DATE) {
      errors.dob = "Enter a full date of birth, like 05/12/1994.";
    } else if (iso > todayIsoDate(now)) {
      errors.dob = "A date of birth can't be in the future.";
    }
  }

  const ssn = form.ssn_last4.trim();
  if (ssn && !/^\d{4}$/.test(ssn)) {
    errors.ssn_last4 = "Enter all 4 digits, or leave this empty.";
  }

  const email = form.email.trim();
  if (email && !EMAIL.test(email)) {
    errors.email = "Enter an email address like name@example.com.";
  }

  const phone = form.callback_phone.trim();
  if (phone && !parsePhone(phone)) {
    errors.callback_phone = "Enter a full phone number, like (415) 555-0199.";
  }

  const zip = form.zip_code.trim();
  if (zip && !ZIP.test(zip)) {
    errors.zip_code = "Enter 5 digits, or ZIP+4 like 94104-1234.";
  }

  if (form.notes.length > NOTES_MAX_LENGTH) {
    errors.notes = `Shorten your notes to ${NOTES_MAX_LENGTH.toLocaleString("en-US")} characters.`;
  }

  const seen = new Set<string>();
  for (const row of form.accounts) {
    const name = row.name.trim();
    const value = row.value.trim();
    if (!name && !value) continue;
    if (!name) {
      errors[accountKey(row.id, "name")] = "Add a name for this value.";
    } else if (seen.has(name)) {
      errors[accountKey(row.id, "name")] = "This name is already in the list. Use another.";
    } else {
      seen.add(name);
    }
    if (name && !value) {
      errors[accountKey(row.id, "value")] = "Add the number or ID, or remove this row.";
    }
  }

  return errors;
}

/** The first field with an error, in the order the fields appear on screen. */
export function firstInvalidField(form: ProfileForm, errors: FormErrors): FieldKey | null {
  const accounts = form.accounts.flatMap((row) => [
    accountKey(row.id, "name"),
    accountKey(row.id, "value"),
  ]);
  const order: FieldKey[] = [...TEXT_FIELDS.filter((field) => field !== "notes"), ...accounts, "notes"];
  return order.find((key) => errors[key]) ?? null;
}

import { describe, expect, it } from "vitest";

import type { UserProfile } from "../../lib/api";
import {
  accountKey,
  buildPatch,
  firstInvalidField,
  formatPhoneField,
  formatSsnInput,
  formatZipInput,
  formFromProfile,
  hasUnsavedChanges,
  normalizeAccountName,
  toIsoDate,
  validateForm,
  type ProfileForm,
} from "./profile-form";

const profile: UserProfile = {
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
  accounts: { xfinity_account: "8155 30", delta_skymiles: "9912345678" },
  notes: "Prefers mornings.",
};

function edited(changes: Partial<ProfileForm>): ProfileForm {
  return { ...formFromProfile(profile), ...changes };
}

describe("formFromProfile", () => {
  it("lists accounts by name and turns missing values into empty text", () => {
    const form = formFromProfile({ ...profile, city: null, notes: undefined });
    expect(form.accounts.map((row) => row.name)).toEqual(["delta_skymiles", "xfinity_account"]);
    expect(form.city).toBe("");
    expect(form.notes).toBe("");
  });

  it("shows the callback phone the way the Screening transfer field does", () => {
    expect(formFromProfile(profile).callback_phone).toBe("+1 (415) 555-0199");
    expect(formFromProfile({ ...profile, callback_phone: null }).callback_phone).toBe("");
    expect(formFromProfile({ ...profile, callback_phone: "555-0199 ext 2" }).callback_phone).toBe(
      "555-0199 ext 2",
    );
  });

  it("is not a change on its own, whatever shape the stored values have", () => {
    const untidy: UserProfile = {
      ...profile,
      full_name: " Alex Chen ",
      dob: "05/12/1994",
      callback_phone: "(415) 555-0199",
      state: "California",
      accounts: { legacy: "" },
    };
    const form = formFromProfile(untidy);
    expect(form.dob).toBe("1994-05-12");
    expect(buildPatch(untidy, form)).toEqual({});
    expect(hasUnsavedChanges(untidy, form)).toBe(false);
  });
});

describe("buildPatch", () => {
  it("is empty when nothing changed", () => {
    expect(buildPatch(profile, formFromProfile(profile))).toEqual({});
  });

  it("carries only the fields that changed, trimmed", () => {
    expect(buildPatch(profile, edited({ city: "  Oakland ", zip_code: "94607" }))).toEqual({
      city: "Oakland",
      zip_code: "94607",
    });
  });

  it("sends null for a cleared field", () => {
    expect(buildPatch(profile, edited({ ssn_last4: "", notes: "   " }))).toEqual({
      ssn_last4: null,
      notes: null,
    });
  });

  it("stores the callback phone in E.164", () => {
    expect(buildPatch(profile, edited({ callback_phone: "(212) 555-0147" }))).toEqual({
      callback_phone: "+12125550147",
    });
    expect(buildPatch(profile, edited({ callback_phone: "415-555-0199" }))).toEqual({});
  });

  it("never sends the voice default", () => {
    const patch = buildPatch(
      { ...profile, use_cloned_voice_by_default: false },
      edited({ preferred_language: "es" }),
    );
    expect(patch).toEqual({ preferred_language: "es" });
  });

  it("sends a rename as the old name removed and the new one added", () => {
    const rows = formFromProfile(profile).accounts.map((row) =>
      row.name === "xfinity_account" ? { ...row, name: "comcast" } : row,
    );
    expect(buildPatch(profile, edited({ accounts: rows }))).toEqual({
      accounts: { xfinity_account: null, comcast: "8155 30" },
    });
  });

  it("sends added, changed and removed accounts and nothing else", () => {
    const rows = [
      { id: "saved:delta_skymiles", name: "delta_skymiles", value: "111" },
      { id: "new:1", name: "costco", value: " 222 " },
      { id: "new:2", name: "", value: "" },
    ];
    expect(buildPatch(profile, edited({ accounts: rows }))).toEqual({
      accounts: { xfinity_account: null, delta_skymiles: "111", costco: "222" },
    });
  });
});

describe("hasUnsavedChanges", () => {
  it("ignores an empty new row and notices a half-filled one", () => {
    const rows = formFromProfile(profile).accounts;
    const blank = { id: "new:1", name: "", value: "" };
    expect(hasUnsavedChanges(profile, edited({ accounts: [...rows, blank] }))).toBe(false);
    expect(
      hasUnsavedChanges(profile, edited({ accounts: [...rows, { ...blank, value: "A-1" }] })),
    ).toBe(true);
    expect(
      hasUnsavedChanges(profile, edited({ accounts: [...rows, { ...blank, name: "gym" }] })),
    ).toBe(true);
  });
});

describe("validateForm", () => {
  const now = new Date(2026, 11, 4);

  it("accepts the loaded profile and an empty one", () => {
    expect(validateForm(formFromProfile(profile), now)).toEqual({});
    const empty = edited({
      full_name: "",
      dob: "",
      ssn_last4: "",
      email: "",
      callback_phone: "",
      zip_code: "",
      accounts: [],
    });
    expect(validateForm(empty, now)).toEqual({});
  });

  it("flags each malformed field", () => {
    const errors = validateForm(
      edited({
        dob: "2030-01-01",
        ssn_last4: "482",
        email: "alex@",
        callback_phone: "555",
        zip_code: "9410",
        notes: "x".repeat(2001),
      }),
      now,
    );
    expect(Object.keys(errors).sort()).toEqual(
      ["callback_phone", "dob", "email", "notes", "ssn_last4", "zip_code"].sort(),
    );
  });

  it("rejects a phone with a digit missing rather than reading it as another country", () => {
    const form = edited({ callback_phone: "415 555 019" });
    expect(validateForm(form, now).callback_phone).toBe(
      "Enter a full phone number, like (415) 555-0199.",
    );
    expect(buildPatch(profile, form)).toEqual({ callback_phone: "415 555 019" });
  });

  it("accepts ZIP+4 and a phone typed the US way", () => {
    expect(
      validateForm(edited({ zip_code: "94104-1234", callback_phone: "(415) 555-0199" }), now),
    ).toEqual({});
  });

  it("flags account rows that cannot be stored", () => {
    const rows = [
      { id: "a", name: "delta", value: "1" },
      { id: "b", name: "delta", value: "2" },
      { id: "c", name: "", value: "3" },
      { id: "d", name: "gym", value: "" },
      { id: "e", name: "", value: "" },
    ];
    const errors = validateForm(edited({ accounts: rows }), now);
    expect(Object.keys(errors).sort()).toEqual(
      [accountKey("b", "name"), accountKey("c", "name"), accountKey("d", "value")].sort(),
    );
  });

  it("finds the first invalid field in screen order", () => {
    const form = edited({
      zip_code: "9",
      notes: "x".repeat(2001),
      accounts: [{ id: "c", name: "", value: "3" }],
    });
    const errors = validateForm(form, now);
    expect(firstInvalidField(form, errors)).toBe("zip_code");
    expect(firstInvalidField(form, { ...errors, zip_code: undefined })).toBe(
      accountKey("c", "name"),
    );
    expect(firstInvalidField(form, {})).toBeNull();
  });
});

describe("input helpers", () => {
  it("turns what is typed into an account identifier", () => {
    expect(normalizeAccountName("Delta SkyMiles #2")).toBe("delta_skymiles_2");
    expect(normalizeAccountName("costco-member id")).toBe("costco_member_id");
  });

  it("makes a complete phone number readable and leaves anything else as typed", () => {
    expect(formatPhoneField("4155550199")).toBe("+1 (415) 555-0199");
    expect(formatPhoneField("+14155550199")).toBe("+1 (415) 555-0199");
    expect(formatPhoneField("+442079460958")).toBe("+442079460958");
    expect(formatPhoneField("415 555 019")).toBe("415 555 019");
    expect(formatPhoneField("")).toBe("");
  });

  it("keeps four digits of an SSN", () => {
    expect(formatSsnInput("12a-345")).toBe("1234");
  });

  it("formats a ZIP code as it is typed", () => {
    expect(formatZipInput("94104")).toBe("94104");
    expect(formatZipInput("941041")).toBe("94104-1");
    expect(formatZipInput("94104-1234567")).toBe("94104-1234");
    expect(formatZipInput("94104-")).toBe("94104");
  });

  it("reads a date of birth as YYYY-MM-DD", () => {
    expect(toIsoDate("1994-05-12")).toBe("1994-05-12");
    expect(toIsoDate("5/12/1994")).toBe("1994-05-12");
    expect(toIsoDate("1994-02-30")).toBe("");
    expect(toIsoDate("May 12, 1994")).toBe("");
    expect(toIsoDate("")).toBe("");
  });
});

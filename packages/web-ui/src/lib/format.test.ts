import { describe, expect, it } from "vitest";

import { formatClock, formatDuration, formatPhone, normalizePhoneInput, parsePhone } from "./format";

describe("parsePhone", () => {
  it("reads a US number typed in any common format", () => {
    expect(parsePhone("(415) 555-0199")).toBe("+14155550199");
    expect(parsePhone("415.555.0199")).toBe("+14155550199");
    expect(parsePhone("1 415 555 0199")).toBe("+14155550199");
    expect(parsePhone("+1 (415) 555-0199")).toBe("+14155550199");
  });

  it("keeps a typed country code", () => {
    expect(parsePhone("+52 55 1234 5678")).toBe("+525512345678");
    expect(parsePhone("+44 20 7946 0958")).toBe("+442079460958");
  });

  it("never turns an unfinished number into another country's number", () => {
    expect(parsePhone("415 555 019")).toBeNull();
    expect(parsePhone("5550199")).toBeNull();
    expect(parsePhone("+1 415 555 019")).toBeNull();
    expect(parsePhone("")).toBeNull();
    expect(parsePhone("call me")).toBeNull();
  });
});

describe("normalizePhoneInput", () => {
  it("returns E.164 for a complete number and the typed text otherwise", () => {
    expect(normalizePhoneInput(" (415) 555-0199 ")).toBe("+14155550199");
    expect(normalizePhoneInput("415 555 019")).toBe("415 555 019");
  });
});

describe("display formats", () => {
  it("formats US numbers and leaves other countries in E.164", () => {
    expect(formatPhone("+14155550101")).toBe("(415) 555-0101");
    expect(formatPhone("+525512345678")).toBe("+525512345678");
    expect(formatPhone(null)).toBe("Unknown number");
  });

  it("formats clocks and durations", () => {
    expect(formatClock(135_000)).toBe("2:15");
    expect(formatClock(3_735_000)).toBe("1:02:15");
    expect(formatDuration(135_000)).toBe("2m 15s");
    expect(formatDuration(null)).toBe("—");
  });
});

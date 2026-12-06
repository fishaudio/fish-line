import { describe, expect, it } from "vitest";

import { splitValue } from "./analysis";

function codes(value: string): string[] {
  return splitValue(value)
    .filter((part) => part.code)
    .map((part) => part.text);
}

describe("key fact values", () => {
  it("sets reference codes, phone numbers and long digit runs apart", () => {
    expect(splitValue("Confirmation XF-7731942")).toEqual([
      { text: "Confirmation ", code: false },
      { text: "XF-7731942", code: true },
    ]);
    expect(codes("Call back on (415) 555-0199")).toEqual(["(415) 555-0199"]);
    expect(codes("Gate code 4471, seat 14C")).toEqual(["4471", "14C"]);
  });

  it("keeps amounts and clock times in the text face, whole", () => {
    expect(splitValue("$64.99 a month")).toEqual([{ text: "$64.99 a month", code: false }]);
    expect(splitValue("Friday, 7:30 PM")).toEqual([{ text: "Friday, 7:30 PM", code: false }]);
    // The digits of an amount must not be picked out as a code.
    expect(splitValue("$1200 deposit")).toEqual([{ text: "$1200 deposit", code: false }]);
  });

  it("rejoins the text around a code", () => {
    const value = "$25 fee waived, reference HX4PQL, by 5:00 PM";
    expect(splitValue(value).map((part) => part.text).join("")).toBe(value);
    expect(codes(value)).toEqual(["HX4PQL"]);
  });
});

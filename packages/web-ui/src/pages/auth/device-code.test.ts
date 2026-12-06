import { describe, expect, it } from "vitest";

import { formatDeviceCode, isDeviceCode } from "./device-code";

describe("formatDeviceCode", () => {
  it("upper-cases and inserts the dash after the fourth character", () => {
    expect(formatDeviceCode("abcd1234")).toBe("ABCD-1234");
    expect(formatDeviceCode("abcd-1234")).toBe("ABCD-1234");
  });

  it("adds the dash only once a fifth character exists, so deleting never sticks", () => {
    expect(formatDeviceCode("abc")).toBe("ABC");
    expect(formatDeviceCode("abcd")).toBe("ABCD");
    expect(formatDeviceCode("abcd-")).toBe("ABCD");
    expect(formatDeviceCode("abcd1")).toBe("ABCD-1");
  });

  it("drops spaces and symbols and stops at eight characters", () => {
    expect(formatDeviceCode("  ab cd_12.34 ")).toBe("ABCD-1234");
    expect(formatDeviceCode("ABCD-12345678")).toBe("ABCD-1234");
    expect(formatDeviceCode("")).toBe("");
  });
});

describe("isDeviceCode", () => {
  it("accepts four letters or digits, a dash, and four more", () => {
    expect(isDeviceCode("ABCD-1234")).toBe(true);
    expect(isDeviceCode("7K2Q-9ZX0")).toBe(true);
  });

  it("rejects anything shorter or differently shaped", () => {
    expect(isDeviceCode("")).toBe(false);
    expect(isDeviceCode("ABCD")).toBe(false);
    expect(isDeviceCode("ABCD-123")).toBe(false);
    expect(isDeviceCode("ABCD1234")).toBe(false);
    expect(isDeviceCode("abcd-1234")).toBe(false);
  });
});

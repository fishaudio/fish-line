import { describe, expect, it } from "vitest";

import { resolveEntry } from "./routes";

describe("resolveEntry", () => {
  it("serves the public pages at the root", () => {
    expect(resolveEntry("/")).toEqual({ kind: "landing" });
    expect(resolveEntry("/device")).toEqual({ kind: "device" });
    expect(resolveEntry("/oauth/callback")).toEqual({ kind: "oauth-callback" });
  });

  it("serves the app under /app", () => {
    expect(resolveEntry("/app")).toEqual({ kind: "app", route: { name: "home" } });
    expect(resolveEntry("/app/")).toEqual({ kind: "app", route: { name: "home" } });
    expect(resolveEntry("/app/calls")).toEqual({ kind: "app", route: { name: "calls" } });
    expect(resolveEntry("/app/calls/new")).toEqual({ kind: "app", route: { name: "call-new" } });
    expect(resolveEntry("/app/calls/call_1")).toEqual({
      kind: "app",
      route: { name: "call", id: "call_1" },
    });
    expect(resolveEntry("/app/voice")).toEqual({ kind: "app", route: { name: "voice" } });
    expect(resolveEntry("/app/numbers")).toEqual({ kind: "app", route: { name: "numbers" } });
    expect(resolveEntry("/app/screening")).toEqual({ kind: "app", route: { name: "screening" } });
    expect(resolveEntry("/app/profile")).toEqual({ kind: "app", route: { name: "profile" } });
    expect(resolveEntry("/app/login")).toEqual({ kind: "app", route: { name: "login" } });
    expect(resolveEntry("/app/nowhere")).toEqual({ kind: "app", route: { name: "not-found" } });
    // One address per screen: Voice and Screening have no second name.
    expect(resolveEntry("/app/onboarding")).toEqual({ kind: "app", route: { name: "not-found" } });
    expect(resolveEntry("/app/settings")).toEqual({ kind: "app", route: { name: "not-found" } });
  });

  it("knows no other address: the app lives under /app only", () => {
    for (const path of ["/pricing", "/application", "/calls", "/calls/call_1", "/settings", "/login"]) {
      expect(resolveEntry(path)).toEqual({ kind: "unknown" });
    }
  });
});

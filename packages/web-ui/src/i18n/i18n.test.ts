import { describe, expect, it } from "vitest";

import { createFishLineI18n, FISH_LINE_NAMESPACES, fishLineI18n } from "./index";

describe("modular i18n namespaces", () => {
  it("loads every shared domain JSON namespace", () => {
    for (const ns of FISH_LINE_NAMESPACES) {
      expect(fishLineI18n.hasResourceBundle("en", ns)).toBe(true);
    }
    expect(fishLineI18n.t("calls", { ns: "nav" })).toBe("Calls");
    expect(fishLineI18n.t("profile", { ns: "nav" })).toBe("Profile vault");
    expect(fishLineI18n.t("defaultCallerId", { ns: "numbers" })).toBe("Default caller ID");
    expect(fishLineI18n.t("selfHost.title", { ns: "auth" })).toBe(
      "Sign in to your self-hosted server",
    );
  });

  it("merges downstream namespaces and overrides without mutating the shared instance", () => {
    const custom = createFishLineI18n({
      lng: "en",
      resources: {
        en: {
          landing: { headline: "Your agent makes the calls." },
          nav: { brand: "Fish Line Cloud" },
        },
      },
    });

    expect(custom.t("headline", { ns: "landing" })).toBe("Your agent makes the calls.");
    expect(custom.t("brand", { ns: "nav" })).toBe("Fish Line Cloud");
    expect(custom.t("calls", { ns: "nav" })).toBe("Calls");

    // Base instance remains untouched
    expect(fishLineI18n.t("brand", { ns: "nav" })).toBe("Fish Line");
    expect(fishLineI18n.hasResourceBundle("en", "landing")).toBe(false);
  });
});

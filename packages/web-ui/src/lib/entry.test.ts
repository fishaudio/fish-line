import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Capabilities } from "./api";
import { setDemoModeForTests } from "./demo-mode";
import { openApp, startSignIn, tryDemo, usesHostedSignIn } from "./entry";
import { setRouterModeForTests } from "./router";
import { browser } from "./sign-in";

const HOSTED: Capabilities = {
  deployment_mode: "cloud",
  auth_mode: "saas_auth",
  has_onboarding_number: true,
  onboarding_dial_in_e164: null,
  billing_enabled: false,
  supported_languages: ["en", "es"],
};
const SELF_HOSTED: Capabilities = { ...HOSTED, deployment_mode: "self_host", auth_mode: "local_token" };

const assign = vi.fn<(url: string) => void>();

beforeEach(() => {
  setRouterModeForTests("history");
  setDemoModeForTests(false);
  window.history.replaceState(null, "", "/");
  assign.mockReset();
  vi.spyOn(browser, "assign").mockImplementation(assign);
});

afterEach(() => {
  vi.restoreAllMocks();
  setDemoModeForTests(null);
  setRouterModeForTests(null);
  window.history.replaceState(null, "", "/");
});

describe("entering the app from a public page", () => {
  it("knows which servers sign in with a Fish Audio account", () => {
    expect(usesHostedSignIn(HOSTED)).toBe(true);
    expect(usesHostedSignIn({ ...HOSTED, auth_mode: "fish_oauth" })).toBe(true);
    expect(usesHostedSignIn(SELF_HOSTED)).toBe(false);
    expect(usesHostedSignIn(undefined)).toBe(false);
  });

  it("starts the Fish Audio sign-in on a hosted line and comes back to the app", () => {
    startSignIn(HOSTED);
    expect(assign).toHaveBeenCalledWith("/api/v1/auth/oauth/start?return_to=%2Fapp");
    expect(window.location.pathname).toBe("/");
  });

  it("opens the app's own sign-in on a self-hosted server, and while the server has not answered", () => {
    startSignIn(SELF_HOSTED);
    expect(assign).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/app");

    window.history.replaceState(null, "", "/");
    startSignIn(undefined);
    expect(window.location.pathname).toBe("/app");
  });

  it("opens the demo as a fresh page with the flag, and stays inside a demo that is already open", () => {
    tryDemo();
    expect(assign).toHaveBeenCalledWith("/app?demo=1");

    assign.mockClear();
    setDemoModeForTests(true);
    tryDemo();
    expect(assign).not.toHaveBeenCalled();
    expect(`${window.location.pathname}${window.location.search}`).toBe("/app?demo=1");

    // A demo has no identity provider to visit.
    window.history.replaceState(null, "", "/");
    startSignIn(HOSTED);
    expect(assign).not.toHaveBeenCalled();
    openApp();
    expect(window.location.pathname).toBe("/app");
  });
});

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { setDemoModeForTests } from "./demo-mode";
import {
  appPath,
  hrefFor,
  inAppPath,
  navigate,
  navigateSite,
  setRouterModeForTests,
  siteHref,
  useLocation,
  useSiteLocation,
} from "./router";

afterEach(() => {
  setDemoModeForTests(null);
  setRouterModeForTests(null);
  window.history.replaceState(null, "", "/");
});

describe("in-app paths", () => {
  it("live under /app", () => {
    expect(appPath("/")).toBe("/app");
    expect(appPath("/calls/abc")).toBe("/app/calls/abc");
    expect(appPath("/calls/new?to=%2B14155550111")).toBe("/app/calls/new?to=%2B14155550111");
    expect(appPath("/?demo=1")).toBe("/app?demo=1");
  });

  it("are read back from a site path, and the root pages are outside the app", () => {
    expect(inAppPath("/app")).toBe("/");
    expect(inAppPath("/app/")).toBe("/");
    expect(inAppPath("/app/calls/abc")).toBe("/calls/abc");
    expect(inAppPath("/")).toBeNull();
    expect(inAppPath("/device")).toBeNull();
    expect(inAppPath("/application")).toBeNull();
  });
});

describe("on a deployment (real paths)", () => {
  it("links and navigates with real paths", () => {
    setRouterModeForTests("history");
    setDemoModeForTests(false);
    expect(hrefFor("/calls/abc?tab=1")).toBe("/app/calls/abc?tab=1");
    expect(siteHref("/device?code=ABCD-1234")).toBe("/device?code=ABCD-1234");

    const site = renderHook(() => useSiteLocation());
    const inApp = renderHook(() => useLocation());
    act(() => navigate("/calls/abc?tab=1"));

    expect(window.location.pathname).toBe("/app/calls/abc");
    expect(site.result.current.pathname).toBe("/app/calls/abc");
    expect(inApp.result.current.pathname).toBe("/calls/abc");
    expect(inApp.result.current.params.get("tab")).toBe("1");

    act(() => navigateSite("/", { replace: true }));
    expect(window.location.pathname).toBe("/");
    expect(inApp.result.current.pathname).toBe("/");
  });

  it("carries ?demo=1 along while a demo is open, so leaving it is just a link without the flag", () => {
    setRouterModeForTests("history");
    setDemoModeForTests(true);
    expect(hrefFor("/calls")).toBe("/app/calls?demo=1");
    expect(hrefFor("/calls/new?to=%2B14155550111")).toBe("/app/calls/new?to=%2B14155550111&demo=1");
    expect(siteHref("/app?demo=1")).toBe("/app?demo=1");

    act(() => navigate("/voice"));
    expect(`${window.location.pathname}${window.location.search}`).toBe("/app/voice?demo=1");
  });
});

describe("in the demo build (address in the fragment)", () => {
  it("keeps the whole site path after the hash", () => {
    setRouterModeForTests("hash");
    setDemoModeForTests(true);
    expect(hrefFor("/calls/abc")).toBe("#/app/calls/abc");
    expect(siteHref("/")).toBe("#/");

    const site = renderHook(() => useSiteLocation());
    const inApp = renderHook(() => useLocation());
    act(() => navigate("/calls/new?from=call_1"));

    expect(window.location.hash).toBe("#/app/calls/new?from=call_1");
    expect(site.result.current.pathname).toBe("/app/calls/new");
    expect(inApp.result.current.pathname).toBe("/calls/new");
    expect(inApp.result.current.params.get("from")).toBe("call_1");
  });
});

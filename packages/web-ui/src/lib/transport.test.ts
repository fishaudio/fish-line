import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setDemoModeForTests } from "./demo-mode";
import { ApiError, apiRequest, buildApiUrl, SESSION_ENDED_EVENT } from "./transport";

function respond(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const fetchMock = vi.fn<typeof fetch>();
const sessionEnded = vi.fn();

beforeEach(() => {
  setDemoModeForTests(false);
  fetchMock.mockReset();
  sessionEnded.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  window.addEventListener(SESSION_ENDED_EVENT, sessionEnded);
});

afterEach(() => {
  window.removeEventListener(SESSION_ENDED_EVENT, sessionEnded);
  vi.unstubAllGlobals();
  setDemoModeForTests(null);
});

describe("apiRequest", () => {
  it("sends JSON with the session cookie and parses the answer", async () => {
    fetchMock.mockResolvedValue(respond(200, { ok: true }));
    await expect(
      apiRequest("/api/v1/profile", { method: "PATCH", body: JSON.stringify({ city: "Austin" }) }),
    ).resolves.toEqual({ ok: true });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/profile");
    expect(init?.credentials).toBe("include");
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
  });

  it("keeps the server's sentence for a request the person can fix", async () => {
    fetchMock.mockResolvedValue(
      respond(400, { code: "invalid_area_code", message: "Area codes have three digits." }),
    );
    await expect(apiRequest("/api/v1/numbers/available")).rejects.toMatchObject({
      status: 400,
      code: "invalid_area_code",
      message: "Area codes have three digits.",
    });
  });

  it("drops internal text from server and upstream failures", async () => {
    fetchMock.mockResolvedValue(
      respond(502, { code: "upstream_error", message: 'purchase failed (402): {"detail":"..."}' }),
    );
    await expect(apiRequest("/api/v1/numbers", { method: "POST" })).rejects.toMatchObject({
      status: 502,
      message: "",
    });
  });

  it("turns a network failure into an error without browser jargon", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const failure = await apiRequest("/api/v1/calls").catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({ status: 0, code: "network_error", message: "" });
  });

  it("announces a lost session once per refused request, but not for sign-in or the session check", async () => {
    fetchMock.mockImplementation(async () => respond(401, { code: "unauthorized", message: "Sign in" }));

    await expect(apiRequest("/api/v1/calls")).rejects.toMatchObject({ status: 401 });
    expect(sessionEnded).toHaveBeenCalledTimes(1);

    await expect(apiRequest("/api/v1/me")).rejects.toMatchObject({ status: 401 });
    await expect(
      apiRequest("/api/v1/auth/local-login", { method: "POST", body: "{}" }),
    ).rejects.toMatchObject({ status: 401 });
    expect(sessionEnded).toHaveBeenCalledTimes(1);
  });
});

describe("buildApiUrl", () => {
  it("supports same-origin, root origins, and /api subpath endpoints without doubling /api", () => {
    expect(buildApiUrl("", "/api/v1/me")).toBe("/api/v1/me");
    expect(buildApiUrl("https://api.line.fish.audio/", "/api/v1/me")).toBe(
      "https://api.line.fish.audio/api/v1/me",
    );
    expect(buildApiUrl("https://example.com/api/", "/api/v1/me")).toBe(
      "https://example.com/api/v1/me",
    );
    expect(buildApiUrl("https://example.com/fish/api", "/api/v1/calls")).toBe(
      "https://example.com/fish/api/v1/calls",
    );
    // Host named "api" is a hostname, not an "/api" subpath.
    expect(buildApiUrl("http://api", "/api/v1/me")).toBe("http://api/api/v1/me");
  });
});

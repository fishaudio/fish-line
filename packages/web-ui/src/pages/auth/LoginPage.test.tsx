import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchMe, logout, type Capabilities } from "../../lib/api";
import { setDemoModeForTests } from "../../lib/demo-mode";
import { enterDemo, leaveDemo, renderWithProviders, useRealServerAt } from "../../test/render";
import { browser, hostedSignInUrl, safeReturnTo } from "../../lib/sign-in";
import { LoginPage } from "./LoginPage";

const SELF_HOSTED: Capabilities = {
  deployment_mode: "self_host",
  auth_mode: "local_token",
  has_onboarding_number: false,
  onboarding_dial_in_e164: null,
  billing_enabled: false,
  supported_languages: ["en", "es"],
};

const HOSTED: Capabilities = {
  ...SELF_HOSTED,
  deployment_mode: "cloud",
  auth_mode: "saas_auth",
};

function tokenField(): HTMLInputElement {
  return screen.getByLabelText("Admin token") as HTMLInputElement;
}

function signIn(token: string): void {
  fireEvent.change(tokenField(), { target: { value: token } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

beforeEach(async () => {
  enterDemo("/login");
  await logout();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.classList.remove("dark");
  leaveDemo();
});

describe("LoginPage on a self-hosted server", () => {
  it("asks for the admin token and says where it comes from", () => {
    renderWithProviders(
      <LoginPage capabilities={SELF_HOSTED} returning={null} onSignedIn={vi.fn()} />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Sign in to your self-hosted server" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Enter the admin token from your server to open your line."),
    ).toBeInTheDocument();
    expect(tokenField()).toHaveFocus();
    expect(tokenField()).toHaveAttribute("type", "password");
    expect(tokenField()).toHaveAttribute("placeholder", "Paste your token");
    expect(tokenField()).toHaveAttribute("autocomplete", "off");
    expect(screen.getByText("FISH_LINE_ADMIN_TOKEN").tagName).toBe("CODE");
    expect(screen.getByText("by Fish Audio")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("tells a self-hosting owner about the free developer credit", () => {
    renderWithProviders(
      <LoginPage capabilities={SELF_HOSTED} returning={null} onSignedIn={vi.fn()} />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Free $5 Fish Audio developer credit" }),
    ).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "fish.audio" });
    expect(link).toHaveAttribute("href", "https://fish.audio");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noreferrer");
    expect(link.closest("p")).toHaveTextContent("New accounts on fish.audio include $5 in free credit");
  });

  it("shows and hides the token", () => {
    renderWithProviders(
      <LoginPage capabilities={SELF_HOSTED} returning={null} onSignedIn={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Show token" }));
    expect(tokenField()).toHaveAttribute("type", "text");

    fireEvent.click(screen.getByRole("button", { name: "Hide token" }));
    expect(tokenField()).toHaveAttribute("type", "password");
  });

  it("asks for a token before contacting the server", () => {
    const onSignedIn = vi.fn();
    renderWithProviders(
      <LoginPage capabilities={SELF_HOSTED} returning={null} onSignedIn={onSignedIn} />,
    );

    signIn("   ");

    expect(screen.getByRole("alert")).toHaveTextContent("Enter your admin token.");
    expect(tokenField()).toBeInvalid();
    expect(tokenField()).toHaveFocus();
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it("shows the server's message for a token it does not accept", async () => {
    const onSignedIn = vi.fn();
    renderWithProviders(
      <LoginPage capabilities={SELF_HOSTED} returning={null} onSignedIn={onSignedIn} />,
    );

    signIn("wrong");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That token does not match this server.",
    );
    expect(tokenField()).toBeInvalid();
    expect(tokenField()).toHaveFocus();
    expect(onSignedIn).not.toHaveBeenCalled();

    fireEvent.change(tokenField(), { target: { value: "wrong-again" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(tokenField()).toBeValid();
  });

  it("signs in with a good token", async () => {
    const onSignedIn = vi.fn();
    renderWithProviders(
      <LoginPage capabilities={SELF_HOSTED} returning={null} onSignedIn={onSignedIn} />,
    );

    signIn("  server-admin-token  ");

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await expect(fetchMe()).resolves.toMatchObject({ user: { email: "alex@example.com" } });
  });

  it("says the server may be down when the request itself fails", async () => {
    setDemoModeForTests(false);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const onSignedIn = vi.fn();
    renderWithProviders(
      <LoginPage capabilities={SELF_HOSTED} returning={null} onSignedIn={onSignedIn} />,
    );

    signIn("server-admin-token");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not sign in. Check that your server is running.",
    );
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it("says so when signing in is on the way to connecting a terminal", () => {
    renderWithProviders(
      <LoginPage capabilities={SELF_HOSTED} returning="device" onSignedIn={vi.fn()} />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Sign in to connect your terminal. You will confirm the code next.",
    );
  });

  it("switches the theme", () => {
    renderWithProviders(
      <LoginPage capabilities={SELF_HOSTED} returning={null} onSignedIn={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Switch to dark theme" }));
    expect(document.documentElement).toHaveClass("dark");

    fireEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(document.documentElement).not.toHaveClass("dark");
  });
});

describe("LoginPage on a hosted line", () => {
  it("offers the Fish Audio account instead of a token", () => {
    renderWithProviders(<LoginPage capabilities={HOSTED} returning={null} onSignedIn={vi.fn()} />);

    expect(
      screen.getByText("Use your Fish Audio account to open your line."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with Fish Audio" })).toBeInTheDocument();
    expect(screen.getByText("Fish Line never sees your password.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Admin token")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Sign in to Fish Line" })).toBeInTheDocument();
    // The developer credit is for people running their own server.
    expect(screen.queryByText(/developer credit/)).not.toBeInTheDocument();
  });

  it("treats the earlier saas_auth name the same way", () => {
    renderWithProviders(
      <LoginPage
        capabilities={{ ...HOSTED, auth_mode: "saas_auth" }}
        returning={null}
        onSignedIn={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Continue with Fish Audio" })).toBeInTheDocument();
  });

  it("goes straight to the return leg in the demo preview, which has no identity provider", () => {
    const assign = vi.spyOn(browser, "assign").mockImplementation(() => {});
    renderWithProviders(
      <LoginPage capabilities={HOSTED} returning={null} onSignedIn={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Continue with Fish Audio" }));

    expect(window.location.hash).toBe("#/oauth/callback?code=demo&state=demo");
    expect(assign).not.toHaveBeenCalled();
  });

  it("sends the browser to the server's sign-in with a way back", () => {
    // Sign-in was needed on the way to a terminal's device link.
    useRealServerAt("/device?code=ABCD-1234");
    const assign = vi.spyOn(browser, "assign").mockImplementation(() => {});
    const onSignedIn = vi.fn();
    renderWithProviders(
      <LoginPage capabilities={HOSTED} returning={null} onSignedIn={onSignedIn} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Continue with Fish Audio" }));

    expect(assign).toHaveBeenCalledTimes(1);
    const target = new URL(assign.mock.calls[0][0], window.location.origin);
    expect(target.pathname).toBe("/api/v1/auth/oauth/start");
    expect(target.searchParams.get("return_to")).toBe("/device?code=ABCD-1234");
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it("accepts the earlier name of the hosted mode", () => {
    renderWithProviders(
      <LoginPage
        capabilities={{ ...HOSTED, auth_mode: "fish_oauth" }}
        returning={null}
        onSignedIn={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Continue with Fish Audio" })).toBeInTheDocument();
  });

  it("only ever returns to a page of this app", () => {
    const start = (returnTo: string) =>
      new URL(hostedSignInUrl(returnTo), window.location.origin).searchParams.get("return_to");

    expect(start("/app/calls/call_1?tab=transcript")).toBe("/app/calls/call_1?tab=transcript");
    expect(start("/device?code=ABCD-1234")).toBe("/device?code=ABCD-1234");
    // The public home page and the sign-in screens are never somewhere to come back to.
    expect(start("/")).toBe("/app");
    expect(start("/app/login")).toBe("/app");
    expect(start("/oauth/callback?code=x&state=y")).toBe("/app");
    expect(safeReturnTo(`${window.location.origin}/app/voice`)).toBe("/app/voice");
    expect(safeReturnTo("https://elsewhere.example/phish")).toBe("/app");
    expect(safeReturnTo("//elsewhere.example/phish")).toBe("/app");
    expect(safeReturnTo("/\\elsewhere.example")).toBe("/app");
    expect(safeReturnTo(null)).toBe("/app");
  });
});

describe("LoginPage before the server has answered", () => {
  it("holds the form's place, then says the server cannot be reached", () => {
    vi.useFakeTimers();
    const reload = vi.spyOn(browser, "reload").mockImplementation(() => {});
    renderWithProviders(
      <LoginPage capabilities={undefined} returning={null} onSignedIn={vi.fn()} />,
    );

    expect(screen.getByRole("heading", { name: "Sign in to Fish Line" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Connecting to Fish Line");
    expect(screen.queryByLabelText("Admin token")).not.toBeInTheDocument();
    expect(screen.queryByText("Can't reach your Fish Line server")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(4000);
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Can't reach your Fish Line server");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("shows the form as soon as the server answers", () => {
    vi.useFakeTimers();
    function LateServer() {
      const [capabilities, setCapabilities] = useState<Capabilities>();
      return (
        <>
          <button type="button" onClick={() => setCapabilities(SELF_HOSTED)}>
            Server answers
          </button>
          <LoginPage capabilities={capabilities} returning={null} onSignedIn={vi.fn()} />
        </>
      );
    }
    renderWithProviders(<LateServer />);

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.getByRole("alert")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Server answers" }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(tokenField()).toBeInTheDocument();
  });
});

import { logout, SESSION_ENDED_EVENT } from "@fish-line/web-ui";
import { enterDemoAt, leaveDemo, renderWithProviders } from "@fish-line/web-ui/test/render";
import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { SelfHostApp } from "./SelfHostApp";

afterEach(() => leaveDemo());

describe("SelfHostApp launcher", () => {
  it("shows the self-hosted Admin Token sign-in screen at / when signed out", async () => {
    enterDemoAt("/");
    await logout();
    renderWithProviders(<SelfHostApp />);

    expect(
      await screen.findByRole("heading", { name: /sign in to your self-hosted server/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Free \$5 Fish Audio developer credit/i)).toBeInTheDocument();
  });

  it("redirects signed-in visitors from / straight into /app/calls", async () => {
    enterDemoAt("/");
    renderWithProviders(<SelfHostApp />);

    await waitFor(() => {
      expect(window.location.hash).toMatch(/#\/app\/calls/);
    });
    expect(await screen.findByRole("heading", { name: "Calls" })).toBeInTheDocument();
  });

  it("returns to the sign-in screen when a session-ended event fires", async () => {
    enterDemoAt("/app/calls");
    renderWithProviders(<SelfHostApp />);

    expect(await screen.findByRole("heading", { name: "Calls" })).toBeInTheDocument();

    await logout();
    await act(async () => {
      window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
    });

    expect(
      await screen.findByRole("heading", { name: /sign in to your self-hosted server/i }),
    ).toBeInTheDocument();
  });

  it("redirects unknown routes to /", async () => {
    enterDemoAt("/does-not-exist");
    await logout();
    renderWithProviders(<SelfHostApp />);

    await waitFor(() => {
      expect(window.location.hash).toBe("#/");
    });
    expect(
      await screen.findByRole("heading", { name: /sign in to your self-hosted server/i }),
    ).toBeInTheDocument();
  });
});

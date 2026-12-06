import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MeResponse } from "../../lib/api";
import { setDemoModeForTests } from "../../lib/demo-mode";
import { enterDemoAt, leaveDemo, renderWithProviders } from "../../test/render";
import { DevicePage } from "./DevicePage";

const ME: MeResponse = {
  user: {
    id: "user_alex",
    email: "alex@example.com",
    display_name: "Alex Chen",
    personal_phone_e164: "+14155550199",
    default_voice_id: "voice_alex",
    voice_clone_enabled: true,
    onboarding_status: "completed",
    created_at: "2026-10-01T16:00:00Z",
  },
  numbers: [],
  has_profile: true,
};

function codeField(): HTMLInputElement {
  return screen.getByLabelText("Code from your terminal") as HTMLInputElement;
}

function approve(): void {
  fireEvent.click(screen.getByRole("button", { name: "Approve" }));
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => enterDemoAt("/device"));
afterEach(() => {
  vi.unstubAllGlobals();
  leaveDemo();
});

describe("DevicePage", () => {
  it("explains what is being approved and who is approving it", () => {
    renderWithProviders(<DevicePage me={ME} initialCode="ABCD-1234" />);

    expect(screen.getByRole("heading", { level: 1, name: "Connect a terminal" })).toBeInTheDocument();
    expect(
      screen.getByText("Approve the fish-line CLI to place calls and answer questions as you."),
    ).toBeInTheDocument();
    expect(screen.getByText(/Signed in as/)).toHaveTextContent("Signed in as alex@example.com");
    expect(screen.getByText("Only approve a code you just requested yourself.")).toBeInTheDocument();
    expect(screen.getByText("by Fish Audio")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "#/app/calls");
  });

  it("prefills the code from the link the terminal printed", () => {
    renderWithProviders(<DevicePage me={ME} initialCode="abcd1234" />);

    expect(codeField()).toHaveValue("ABCD-1234");
    expect(codeField()).not.toHaveFocus();
    expect(codeField()).toHaveAccessibleDescription(
      "Check that it matches the code shown in your terminal.",
    );
    expect(screen.queryByText("fish-line login")).not.toBeInTheDocument();
  });

  it("asks for a code and says where to get one when the link had none", () => {
    renderWithProviders(<DevicePage me={ME} initialCode="" />);

    expect(codeField()).toHaveValue("");
    expect(codeField()).toHaveFocus();
    expect(screen.getByText("fish-line login").tagName).toBe("CODE");
    expect(screen.getByText(/in your terminal to get a code\./)).toBeInTheDocument();
  });

  it("formats the code while it is typed", () => {
    renderWithProviders(<DevicePage me={ME} initialCode="" />);
    const field = codeField();

    fireEvent.change(field, { target: { value: "abcd" } });
    expect(field).toHaveValue("ABCD");

    fireEvent.change(field, { target: { value: "abcd1" } });
    expect(field).toHaveValue("ABCD-1");

    fireEvent.change(field, { target: { value: "ab cd 12 34 56" } });
    expect(field).toHaveValue("ABCD-1234");
    expect(field).toHaveAttribute("maxlength", "9");
  });

  it("connects the terminal and replaces the form with the result", async () => {
    renderWithProviders(<DevicePage me={ME} initialCode="ABCD-1234" />);
    approve();

    const result = await screen.findByRole("status");
    expect(within(result).getByRole("heading", { name: "Terminal connected" })).toHaveFocus();
    expect(
      within(result).getByText("You can close this tab and go back to your terminal."),
    ).toBeInTheDocument();
    expect(within(result).getByRole("link", { name: "Open my calls" })).toHaveAttribute(
      "href",
      "#/app/calls",
    );
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Code from your terminal")).not.toBeInTheDocument();
  });

  it("shows the server's message for a code that expired, and lets you try again", async () => {
    renderWithProviders(<DevicePage me={ME} initialCode="EXPI-RED0" />);
    approve();

    const message = await screen.findByRole("alert");
    expect(message).toHaveTextContent(
      "That code was not found or has expired. Run fish-line login again.",
    );
    expect(codeField()).toBeInvalid();
    expect(codeField()).toHaveFocus();

    fireEvent.change(codeField(), { target: { value: "WXYZ-5678" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(codeField()).toBeValid();

    approve();
    expect(await screen.findByText("Terminal connected")).toBeInTheDocument();
  });

  it("rejects a malformed code without asking the server", () => {
    setDemoModeForTests(false);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderWithProviders(<DevicePage me={ME} initialCode="" />);

    approve();
    expect(screen.getByRole("alert")).toHaveTextContent("Codes look like ABCD-1234.");

    fireEvent.change(codeField(), { target: { value: "abc-12" } });
    approve();
    expect(screen.getByRole("alert")).toHaveTextContent("Codes look like ABCD-1234.");
    expect(codeField()).toBeInvalid();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the code as typed and explains a failure that is not about the code", async () => {
    setDemoModeForTests(false);
    const fetchMock = vi.fn(async () =>
      jsonResponse({ code: "internal", message: "database unavailable" }, 500),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderWithProviders(<DevicePage me={ME} initialCode="ABCD-1234" />);
    approve();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not approve the code. Try again.",
    );
    expect(screen.queryByText("database unavailable")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/v1/auth/device/approve");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ user_code: "ABCD-1234" });
  });
});

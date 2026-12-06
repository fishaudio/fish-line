import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../../lib/api";
import { fetchMe } from "../../../lib/api";
import * as liveAudio from "../../../lib/live-audio";
import type { LiveAudioHandlers } from "../../../lib/live-audio";
import { enterDemo, leaveDemo, renderWithProviders } from "../../../test/render";
import { CallPane } from "../CallPane";

beforeEach(() => enterDemo("/calls/call_live_delta"));
afterEach(() => {
  vi.restoreAllMocks();
  leaveDemo();
});

/** A room the test drives by hand: it joins at once and reports what the test tells it to. */
function fakeRoom() {
  let joined: LiveAudioHandlers | null = null;
  const session = {
    setMuted: vi.fn(async () => {}),
    resumeAudio: vi.fn(async () => {}),
    disconnect: vi.fn(),
  };
  const connect = vi
    .spyOn(liveAudio, "connectLiveAudio")
    .mockImplementation(async (_options, handlers) => {
      joined = handlers;
      handlers.onStatus("connected");
      return session;
    });
  const report = (event: (handlers: LiveAudioHandlers) => void) => {
    const handlers = joined;
    if (!handlers) throw new Error("The room was never joined.");
    act(() => event(handlers));
  };
  return { connect, session, report };
}

async function startListening(): Promise<{ button: HTMLElement; bar: HTMLElement }> {
  renderWithProviders(<CallPane callId="call_live_delta" me={await fetchMe()} />);
  const button = await screen.findByRole("button", { name: "Listen live" });
  button.focus();
  fireEvent.click(button);
  return { button, bar: await screen.findByRole("region", { name: "Live audio" }) };
}

function barGone() {
  return waitFor(() =>
    expect(screen.queryByRole("region", { name: "Live audio" })).not.toBeInTheDocument(),
  );
}

describe("Listen live", () => {
  it("always joins in listen mode, the one that never opens the microphone", async () => {
    const connect = vi.spyOn(liveAudio, "connectLiveAudio");
    renderWithProviders(<CallPane callId="call_live_delta" me={await fetchMe()} />);

    fireEvent.click(await screen.findByRole("button", { name: "Listen live" }));

    await waitFor(() => expect(connect).toHaveBeenCalledTimes(1));
    expect(connect.mock.calls[0][0]).toMatchObject({ mode: "listen", callId: "call_live_delta" });
  });

  it("never opens a second session from a second click while the first is connecting", async () => {
    const room = fakeRoom();
    const grants: Array<() => void> = [];
    const listenToCall = vi.spyOn(api, "listenToCall").mockImplementation(
      (id) =>
        new Promise((resolve) => {
          grants.push(() =>
            resolve({ call_id: id, livekit_url: "wss://media.example", token: "listen-only" }),
          );
        }),
    );
    const { button, bar } = await startListening();
    expect(within(bar).getByText("Connecting")).toBeInTheDocument();

    // The second click reaches the pressed toggle, so it cancels instead of asking again.
    fireEvent.click(button);
    await barGone();
    expect(listenToCall).toHaveBeenCalledTimes(1);

    // The grant of the cancelled attempt arrives late and must not join the room.
    await act(async () => grants[0]());
    expect(room.connect).not.toHaveBeenCalled();
    expect(button).toHaveAttribute("aria-pressed", "false");

    // Asking again joins exactly once.
    fireEvent.click(button);
    await act(async () => grants[1]());
    expect(
      await within(await screen.findByRole("region", { name: "Live audio" })).findByText(
        "Listening live",
      ),
    ).toBeInTheDocument();
    expect(room.connect).toHaveBeenCalledTimes(1);
  });

  it("offers the click the browser wants when it holds the sound back", async () => {
    const room = fakeRoom();
    const { bar } = await startListening();
    expect(await within(bar).findByText("Listening live")).toBeInTheDocument();
    expect(within(bar).queryByRole("button", { name: "Turn on sound" })).not.toBeInTheDocument();

    room.report((handlers) => handlers.onPlaybackBlocked?.(true));
    expect(within(bar).getByText("Your browser is holding the sound")).toBeInTheDocument();
    const turnOn = within(bar).getByRole("button", { name: "Turn on sound" });
    turnOn.focus();
    fireEvent.click(turnOn);
    expect(room.session.resumeAudio).toHaveBeenCalledTimes(1);

    room.report((handlers) => handlers.onPlaybackBlocked?.(false));
    expect(within(bar).queryByRole("button", { name: "Turn on sound" })).not.toBeInTheDocument();
    expect(within(bar).getByText("Read-only: your microphone stays off")).toBeInTheDocument();
    // The button left once it worked; focus stays in the bar.
    expect(bar).toHaveFocus();
  });

  it("says so when the room closes under the listener, and can join again", async () => {
    const room = fakeRoom();
    const { bar, button } = await startListening();
    expect(await within(bar).findByText("Listening live")).toBeInTheDocument();

    room.report((handlers) => handlers.onStatus("disconnected"));
    expect(within(bar).getByRole("alert")).toHaveTextContent(
      "Live audio stopped. The call may have ended.",
    );
    expect(button).toHaveAttribute("aria-pressed", "true");

    const retry = within(bar).getByRole("button", { name: "Retry" });
    retry.focus();
    fireEvent.click(retry);
    expect(await within(bar).findByText("Listening live")).toBeInTheDocument();
    expect(room.connect).toHaveBeenCalledTimes(2);
    // Retry left with the message; focus stays in the bar instead of dropping to the page.
    expect(bar).toHaveFocus();
  });

  it("offers another try when the grant fails for a passing reason", async () => {
    vi.spyOn(api, "listenToCall").mockRejectedValueOnce(
      new api.ApiError(502, "upstream_error", ""),
    );
    const { bar, button } = await startListening();

    expect(await within(bar).findByRole("alert")).toHaveTextContent(
      "Could not start listening. Try again.",
    );
    fireEvent.click(within(bar).getByRole("button", { name: "Retry" }));
    expect(
      await within(bar).findByText("Listening live", {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(button).toBeInTheDocument();
  });

  it("stops offering live audio once the server has said it has none", async () => {
    const listenToCall = vi
      .spyOn(api, "listenToCall")
      .mockRejectedValue(new api.ApiError(404, "http_error", ""));
    const { bar, button } = await startListening();

    expect(await within(bar).findByRole("alert")).toHaveTextContent(
      "This server cannot share live audio yet. Update the server to listen in.",
    );
    // Asking again cannot work, so the bar does not offer it.
    expect(within(bar).queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    // The button stays while its answer is on screen, so focus is not pulled from under the click.
    expect(button).toHaveFocus();

    fireEvent.click(within(bar).getByRole("button", { name: "Dismiss" }));
    await barGone();
    expect(screen.queryByRole("button", { name: "Listen live" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Conversation" })).toHaveFocus();
    expect(listenToCall).toHaveBeenCalledTimes(1);
  });
});

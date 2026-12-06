import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as liveAudio from "../../lib/live-audio";
import { renderWithProviders } from "../../test/render";
import { LiveCallPanel } from "./LiveCallPanel";

afterEach(() => {
  vi.restoreAllMocks();
});

interface Join {
  options: liveAudio.LiveAudioOptions;
  handlers: liveAudio.LiveAudioHandlers;
  disconnect: ReturnType<typeof vi.fn>;
  /** Completes the join, as the room does once it is connected. */
  connect(): void;
}

/** Replaces the room: every join is recorded and completes only when told to. */
function watchJoins(): Join[] {
  const joins: Join[] = [];
  vi.spyOn(liveAudio, "connectLiveAudio").mockImplementation((options, handlers) => {
    const disconnect = vi.fn();
    const session: liveAudio.LiveAudioSession = {
      setMuted: async () => undefined,
      resumeAudio: async () => undefined,
      disconnect,
    };
    return new Promise<liveAudio.LiveAudioSession>((resolve) => {
      joins.push({
        options,
        handlers,
        disconnect,
        connect() {
          handlers.onStatus("connected");
          resolve(session);
        },
      });
    });
  });
  return joins;
}

async function connect(join: Join): Promise<void> {
  await act(async () => {
    join.connect();
  });
}

describe("LiveCallPanel", () => {
  it("leaves the room when the screen is left", async () => {
    const joins = watchJoins();
    const onEnded = vi.fn();
    const { unmount } = renderWithProviders(
      <LiveCallPanel livekitUrl="wss://rooms.example.test" token="token-1" onEnded={onEnded} />,
    );
    await waitFor(() => expect(joins).toHaveLength(1));
    expect(joins[0].options).toMatchObject({ mode: "talk", token: "token-1" });
    await connect(joins[0]);
    expect(await screen.findByText("Live")).toBeInTheDocument();

    unmount();

    expect(joins[0].disconnect).toHaveBeenCalledTimes(1);
    expect(joins[0].options.signal?.aborted).toBe(true);
    expect(onEnded).not.toHaveBeenCalled();
  });

  it("leaves a room it is still joining when the screen is left", async () => {
    const joins = watchJoins();
    const { unmount } = renderWithProviders(
      <LiveCallPanel livekitUrl="wss://rooms.example.test" token="token-1" onEnded={vi.fn()} />,
    );
    await waitFor(() => expect(joins).toHaveLength(1));
    expect(screen.getByText("Connecting")).toBeInTheDocument();

    unmount();
    expect(joins[0].options.signal?.aborted).toBe(true);

    // A join that completes anyway is closed at once.
    await connect(joins[0]);
    await waitFor(() => expect(joins[0].disconnect).toHaveBeenCalledTimes(1));
  });

  it("leaves the first room when it is given another session", async () => {
    const joins = watchJoins();
    const onEnded = vi.fn();
    function TwoSessions() {
      const [token, setToken] = useState("token-1");
      return (
        <>
          <LiveCallPanel livekitUrl="wss://rooms.example.test" token={token} onEnded={onEnded} />
          <button type="button" onClick={() => setToken("token-2")}>
            Next session
          </button>
        </>
      );
    }
    renderWithProviders(<TwoSessions />);
    await waitFor(() => expect(joins).toHaveLength(1));
    await connect(joins[0]);

    fireEvent.click(screen.getByRole("button", { name: "Next session" }));

    await waitFor(() => expect(joins).toHaveLength(2));
    expect(joins[0].disconnect).toHaveBeenCalledTimes(1);
    expect(joins[1].options).toMatchObject({ token: "token-2" });
    expect(joins[1].disconnect).not.toHaveBeenCalled();
    expect(onEnded).not.toHaveBeenCalled();
  });

  it("hangs up once, however the end is reported", async () => {
    const joins = watchJoins();
    const onEnded = vi.fn();
    renderWithProviders(
      <LiveCallPanel livekitUrl="wss://rooms.example.test" token="token-1" onEnded={onEnded} />,
    );
    await waitFor(() => expect(joins).toHaveLength(1));
    await connect(joins[0]);

    fireEvent.click(screen.getByRole("button", { name: "Hang up" }));

    expect(joins[0].disconnect).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onEnded).toHaveBeenCalledTimes(1));
    act(() => joins[0].handlers.onStatus("disconnected"));
    expect(onEnded).toHaveBeenCalledTimes(1);
  });

  it("moves focus to Retry when the call cannot connect, then back to Hang up", async () => {
    const joins = watchJoins();
    renderWithProviders(
      <LiveCallPanel livekitUrl="wss://rooms.example.test" token="token-1" onEnded={vi.fn()} />,
    );
    await waitFor(() => expect(joins).toHaveLength(1));
    expect(screen.getByRole("button", { name: "Hang up" })).toHaveFocus();

    act(() => joins[0].handlers.onStatus("error", "NotAllowedError: Permission denied"));
    expect(await screen.findByText("Microphone access is blocked")).toBeInTheDocument();
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry).toHaveFocus();

    fireEvent.click(retry);
    await waitFor(() => expect(joins).toHaveLength(2));
    await waitFor(() => expect(screen.getByRole("button", { name: "Hang up" })).toHaveFocus());
  });
});

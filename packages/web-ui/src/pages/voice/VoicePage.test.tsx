import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../lib/api";
import { enterDemo, leaveDemo, renderApp, renderWithProviders } from "../../test/render";
import { VoicePage } from "./VoicePage";

// Each generated sample gets its own address, the way a browser hands them out.
beforeAll(() => {
  let serial = 0;
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:sample-${++serial}`);
});

beforeEach(() => {
  window.localStorage.clear();
  enterDemo("/voice");
});

afterEach(() => {
  vi.restoreAllMocks();
  leaveDemo();
});

const ONBOARDING_ID_KEY = "fish-line-onboarding-id";

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** The call a link opens, wherever the app keeps its routes in the address. */
function callIdOf(link: HTMLElement): string {
  return link.getAttribute("href")?.split("/calls/")[1] ?? "";
}

function previewSource(): string | null {
  return document.querySelector("audio")?.getAttribute("src") ?? null;
}

describe("Voice: a voice that is ready", () => {
  it("shows the voice, its copyable id and the preview", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    renderApp();

    expect(await screen.findByRole("heading", { name: "Alex's voice" })).toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByText("voice_alex_7f3a91c2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Copy voice ID" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("voice_alex_7f3a91c2"));

    expect(
      await screen.findByRole("button", { name: "Play the English preview" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Booking a table for four on Friday at 7:30 PM")).toBeInTheDocument();
    expect(
      screen.getByText("You are the caller; the other voice is the assistant."),
    ).toBeInTheDocument();
  });

  it("plays the Spanish sample from a different source and stops what was playing", async () => {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: "Play the English preview" }));
    expect(screen.getByRole("button", { name: "Pause the English preview" })).toBeInTheDocument();
    const english = previewSource();
    expect(english).toBeTruthy();

    const languages = screen.getByRole("radiogroup", { name: "Preview language" });
    fireEvent.click(within(languages).getByRole("radio", { name: "Spanish" }));

    expect(
      await screen.findByRole("button", { name: "Play the Spanish preview" }),
    ).toBeInTheDocument();
    expect(previewSource()).toBeTruthy();
    expect(previewSource()).not.toBe(english);
  });

  it("does not claim the voice has no preview when none is found from this device", async () => {
    window.localStorage.setItem(ONBOARDING_ID_KEY, "onb_from_before");
    const samples = vi
      .spyOn(api, "getOnboardingSamples")
      .mockRejectedValue(new api.ApiError(404, "not_found", "Not found"));
    renderApp();

    expect(
      await screen.findByText(
        "The preview is available on the device where you recorded your voice. " +
          "Record again to make one here.",
      ),
    ).toBeInTheDocument();
    expect(samples.mock.calls.map(([id]) => id)).toEqual(["onb_from_before", "current"]);
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.queryByText(/A preview is made/)).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Preview language" })).not.toBeInTheDocument();
  });

  it("says the preview could not be made when the voice's own session has none", async () => {
    window.localStorage.setItem(ONBOARDING_ID_KEY, "onb_no_preview");
    vi.spyOn(api, "getOnboardingSamples").mockImplementation(async (id) => {
      if (id === "current") throw new api.ApiError(404, "not_found", "Not found");
      return {
        onboarding_id: id,
        voice_clone_status: "ready",
        voice_id: "voice_alex_7f3a91c2",
        en_url: null,
        es_url: null,
        scenario: "Booking a table for four on Friday at 7:30 PM",
      };
    });
    renderApp();

    expect(
      await screen.findByText(
        "The preview for this voice could not be made. Record again to make one.",
      ),
    ).toBeInTheDocument();
  });

  it("plays the account's preview when the remembered session never made one", async () => {
    const abandoned = await api.startOnboarding({ mode: "user_calls_ai" });
    window.localStorage.setItem(ONBOARDING_ID_KEY, abandoned.onboarding_id);
    renderApp();

    expect(
      await screen.findByRole("button", { name: "Play the English preview" }),
    ).toBeInTheDocument();
  });

  it("saves the default voice choice to the account", async () => {
    renderApp();
    const toggle = await screen.findByRole("switch", { name: "Use my voice by default" });
    expect(toggle).toBeChecked();

    fireEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    await waitFor(async () => {
      expect((await api.fetchMe()).user.voice_clone_enabled).toBe(false);
    });
    expect(toggle).not.toBeChecked();
  });

  it("puts the switch back and explains when the choice cannot be saved", async () => {
    vi.spyOn(api, "patchMe").mockRejectedValue(new api.ApiError(500, "server_error", "No luck"));
    renderApp();
    const toggle = await screen.findByRole("switch", { name: "Use my voice by default" });

    fireEvent.click(toggle);
    expect(await screen.findByText("No luck")).toBeInTheDocument();
    await waitFor(() => expect(toggle).toBeChecked());
    expect((await api.fetchMe()).user.voice_clone_enabled).toBe(true);
  });

  it("calls the phone for a self-test and links to the call", async () => {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: "Call me" }));

    const line = (await screen.findByText(/Pick up to talk with your agent/)).closest("p");
    expect(line).toHaveTextContent("Calling (415) 555-0199. Pick up to talk with your agent.");

    const link = screen.getByRole("link", { name: "Open call" });
    const callId = callIdOf(link);
    const call = await api.getCallDetail(callId);
    expect(call.purpose).toBe("self_test");
    expect(call.counterparty_e164).toBe("+14155550199");
    expect(call.used_cloned_voice).toBe(true);
  });

  it("asks for a real number before calling", async () => {
    renderApp();
    fireEvent.change(await screen.findByLabelText("Your mobile"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Call me" }));

    expect(await screen.findByText(/Enter a full phone number/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open call" })).not.toBeInTheDocument();
  });

  it("runs a browser self-test: live panel, mute, hang up", async () => {
    renderApp();
    fireEvent.click(
      within(await screen.findByRole("radiogroup", { name: "Voice" })).getByRole("radio", {
        name: "Assistant voice",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    const panel = await screen.findByRole("group", { name: "Live conversation" });
    expect(within(panel).getByText("Connecting")).toBeInTheDocument();
    expect(await within(panel).findByText("Live", undefined, { timeout: 3000 })).toBeVisible();
    expect(within(panel).getByText("Your agent")).toBeInTheDocument();
    expect(within(panel).getByText("You")).toBeInTheDocument();

    const mute = within(panel).getByRole("button", { name: "Mute microphone" });
    expect(mute).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(mute);
    expect(mute).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(mute);
    expect(mute).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(within(panel).getByRole("button", { name: "Hang up" }));
    expect(await screen.findByText(/Call ended/)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Live conversation" })).not.toBeInTheDocument();

    const link = screen.getByRole("link", { name: "Open call record" });
    const callId = callIdOf(link);
    await waitFor(async () => {
      const call = await api.getCallDetail(callId);
      expect(call.status).toBe("completed");
      expect(call.used_cloned_voice).toBe(false);
    });
    expect(screen.getByRole("button", { name: "Start" })).toBeEnabled();
  });

  it("keeps keyboard focus on the browser self-test as its controls change", async () => {
    renderApp();
    const start = await screen.findByRole("button", { name: "Start" });
    start.focus();
    fireEvent.click(start);

    const panel = await screen.findByRole("group", { name: "Live conversation" });
    const hangUp = within(panel).getByRole("button", { name: "Hang up" });
    await waitFor(() => expect(hangUp).toHaveFocus());

    fireEvent.click(hangUp);
    expect(await screen.findByText(/Call ended/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Start" })).toHaveFocus());
  });

  it("leaves focus alone when the call ends while another field is in use", async () => {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: "Start" }));
    const panel = await screen.findByRole("group", { name: "Live conversation" });

    const mobile = screen.getByLabelText("Your mobile");
    act(() => mobile.focus());
    fireEvent.click(within(panel).getByRole("button", { name: "Hang up" }));

    expect(await screen.findByText(/Call ended/)).toBeInTheDocument();
    expect(mobile).toHaveFocus();
  });

  it("hangs up the browser self-test when the screen is left mid-call", async () => {
    const started = vi.spyOn(api, "startTestCallWeb");
    const { unmount } = renderApp();
    fireEvent.click(await screen.findByRole("button", { name: "Start" }));
    await screen.findByRole("group", { name: "Live conversation" });
    const { call_id: callId } = await started.mock.results[0].value;
    expect((await api.getCallDetail(callId)).status).toBe("active");

    unmount();
    await waitFor(async () => {
      expect((await api.getCallDetail(callId)).status).toBe("completed");
    });
  });

  it("hangs up a browser self-test that only starts after the screen was left", async () => {
    const answer = deferred<api.TestCallWebResponse>();
    vi.spyOn(api, "startTestCallWeb").mockReturnValue(answer.promise);
    const ended = vi.spyOn(api, "endCall").mockResolvedValue(undefined);
    const { unmount } = renderApp();
    fireEvent.click(await screen.findByRole("button", { name: "Start" }));

    unmount();
    answer.resolve({
      call_id: "call_started_late",
      fish_session_id: "sess_started_late",
      livekit_url: "wss://livekit.example.test",
      livekit_token: "token",
      used_cloned_voice: true,
    });
    await waitFor(() => expect(ended).toHaveBeenCalledWith("call_started_late"));
  });
});

describe("Voice: no voice yet", () => {
  async function withoutVoice(): Promise<api.MeResponse> {
    const me = await api.fetchMe();
    return {
      ...me,
      user: { ...me.user, default_voice_id: null, onboarding_status: "pending" },
    };
  }

  it("opens on setup, with no way back to a voice that does not exist", async () => {
    const me = await withoutVoice();
    const capabilities = await api.fetchCapabilities();
    renderWithProviders(<VoicePage me={me} capabilities={capabilities} />);

    expect(screen.getByRole("heading", { name: "Set up your voice" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Call my phone" })).toBeChecked();
    expect(screen.queryByRole("button", { name: "Back to voice" })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("keeps Call my phone enabled without a number and notes automatic US number assignment", async () => {
    const me = await withoutVoice();
    const capabilities = await api.fetchCapabilities();
    renderWithProviders(
      <VoicePage
        me={{ ...me, numbers: [] }}
        capabilities={{
          ...capabilities,
          has_onboarding_number: false,
          onboarding_dial_in_e164: null,
        }}
      />,
    );

    const phone = screen.getByRole("radio", { name: "Call my phone" });
    expect(phone).toBeEnabled();
    expect(phone).toBeChecked();
    expect(screen.queryByText("Add a phone number first")).not.toBeInTheDocument();
    expect(screen.getByText(/automatically buy and assign a US number/i)).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Call the setup line" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Call me now" })).toBeInTheDocument();
  });

  it("offers the setup line only when the server has a number to dial in to", async () => {
    const me = await withoutVoice();
    const capabilities = await api.fetchCapabilities();
    // A number the server calls out from is not a number that can be called.
    renderWithProviders(
      <VoicePage
        me={{ ...me, numbers: [] }}
        capabilities={{
          ...capabilities,
          has_onboarding_number: true,
          onboarding_dial_in_e164: null,
        }}
      />,
    );

    expect(screen.queryByRole("radio", { name: "Call the setup line" })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Call my phone" })).toBeEnabled();
    expect(screen.getByRole("radio", { name: "Call my phone" })).toBeChecked();
  });

  it("offers both Call my phone and the setup line when a dial-in number is configured", async () => {
    const me = await withoutVoice();
    const capabilities = await api.fetchCapabilities();
    renderWithProviders(
      <VoicePage
        me={{ ...me, numbers: [] }}
        capabilities={{
          ...capabilities,
          has_onboarding_number: false,
          onboarding_dial_in_e164: "+14155550100",
        }}
      />,
    );

    const setupLine = screen.getByRole("radio", { name: "Call the setup line" });
    expect(setupLine).toBeEnabled();
    expect(screen.getByRole("radio", { name: "Call my phone" })).toBeEnabled();

    fireEvent.click(setupLine);
    fireEvent.click(screen.getByRole("button", { name: "Get a pairing code" }));
    expect(await screen.findByRole("link", { name: "+1 (415) 555-0100" })).toBeInTheDocument();
  });
});

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../lib/api";
import { enterDemo, leaveDemo, renderApp } from "../../test/render";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  enterDemo("/voice");
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  leaveDemo();
});

const ONBOARDING_ID_KEY = "fish-line-onboarding-id";
const PREVIEW_MISSING = "Your voice is ready. The preview could not be made.";

/** A session as the server reports it once the voice is cloned and no samples exist. */
function clonedWithoutSamples(
  id: string,
  mode: api.OnboardingMode,
  errorMessage: string | null = null,
): api.OnboardingSessionStatus {
  return {
    onboarding_id: id,
    mode,
    language: "en",
    fish_session_id: null,
    dial_in_number: null,
    pairing_code: null,
    voice_clone_consent: true,
    voice_clone_status: "ready",
    voice_id: "voice_new_1",
    sample_en_url: null,
    sample_es_url: null,
    error_message: errorMessage,
  };
}

/** Opens the app on the voice screen and switches to recording again. */
async function openSetup(): Promise<void> {
  renderApp();
  fireEvent.click(await screen.findByRole("button", { name: "Record again" }));
  expect(
    await screen.findByRole("heading", { name: "Record your voice again" }),
  ).toBeInTheDocument();
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function stepOf(progress: HTMLElement, title: string): HTMLElement {
  const item = within(progress).getByText(title).closest("li");
  if (!item) throw new Error(`No step called ${title}`);
  return item;
}

describe("Voice setup", () => {
  it("offers the conversation setup ways (without upload) and a way back", async () => {
    await openSetup();
    const ways = screen.getByRole("radiogroup", { name: "How would you like to do it?" });
    for (const name of ["Call my phone", "Talk in the browser", "Call the setup line"]) {
      expect(within(ways).getByRole("radio", { name })).toBeEnabled();
    }
    expect(within(ways).queryByRole("radio", { name: "Upload a recording" })).not.toBeInTheDocument();
    expect(within(ways).getByRole("radio", { name: "Call my phone" })).toBeChecked();
    expect(screen.getByLabelText("Your mobile")).toHaveValue("+1 (415) 555-0199");

    fireEvent.click(screen.getByRole("button", { name: "Back to voice" }));
    expect(await screen.findByRole("heading", { name: "Alex's voice" })).toBeInTheDocument();
  });

  it("refuses an incomplete number, then calls a valid one", async () => {
    await openSetup();
    const phone = screen.getByLabelText("Your mobile");
    fireEvent.change(phone, { target: { value: "555" } });
    fireEvent.click(screen.getByRole("button", { name: "Call me now" }));

    expect(await screen.findByText(/Enter a full phone number/)).toBeInTheDocument();
    expect(phone).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("list", { name: "Setup progress" })).not.toBeInTheDocument();
    expect(window.localStorage.getItem("fish-line-onboarding-id")).toBeNull();

    fireEvent.change(phone, { target: { value: "(415) 555-0199" } });
    fireEvent.click(screen.getByRole("button", { name: "Call me now" }));

    const line = (await screen.findByText(/Pick up to begin/)).closest("p");
    expect(line).toHaveTextContent("Calling (415) 555-0199. Pick up to begin.");
    expect(screen.getByRole("list", { name: "Setup progress" })).toBeInTheDocument();
  });

  it("gives the number to dial and the pairing code for the setup line", async () => {
    await openSetup();
    fireEvent.click(screen.getByRole("radio", { name: "Call the setup line" }));
    fireEvent.click(screen.getByRole("button", { name: "Get a pairing code" }));

    const number = await screen.findByRole("link", { name: "+1 (415) 555-0100" });
    expect(number).toHaveAttribute("href", "tel:+14155550100");
    expect(screen.getByRole("button", { name: "Copy the number" })).toBeInTheDocument();
    expect(screen.getByText("Call the number")).toBeInTheDocument();
    expect(screen.getByText("Enter the code when asked")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Pairing code 4 8 2 9 1 3" })).toHaveTextContent(
      "482913",
    );
  });

  it("keeps the session that has the preview when a new one is started and abandoned", async () => {
    window.localStorage.setItem(ONBOARDING_ID_KEY, "onb_with_samples");
    await openSetup();
    fireEvent.click(screen.getByRole("radio", { name: "Call the setup line" }));
    fireEvent.click(screen.getByRole("button", { name: "Get a pairing code" }));
    expect(await screen.findByRole("list", { name: "Setup progress" })).toBeInTheDocument();
    expect(window.localStorage.getItem(ONBOARDING_ID_KEY)).toBe("onb_with_samples");

    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    fireEvent.click(screen.getByRole("button", { name: "Back to voice" }));
    expect(await screen.findByRole("heading", { name: "Alex's voice" })).toBeInTheDocument();
    expect(window.localStorage.getItem(ONBOARDING_ID_KEY)).toBe("onb_with_samples");
  });

  it("follows a browser conversation from first details to a finished voice", async () => {
    await openSetup();
    fireEvent.click(screen.getByRole("radio", { name: "Talk in the browser" }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByRole("button", { name: "Start conversation" }));

    expect(await screen.findByRole("group", { name: "Live conversation" })).toBeInTheDocument();
    const progress = await screen.findByRole("list", { name: "Setup progress" });
    expect(stepOf(progress, "Conversation")).toHaveTextContent("Conversation, In progress");
    expect(stepOf(progress, "Consent")).toHaveTextContent("Consent, Not started");

    await advance(3200);
    const captured = await within(progress).findByRole("list", { name: "Details captured" });
    expect(within(captured).getByText("Name")).toBeInTheDocument();
    expect(within(captured).getByText("Preferred name")).toBeInTheDocument();
    expect(within(captured).queryByText("Date of birth")).not.toBeInTheDocument();

    await advance(6000);
    for (const label of ["Date of birth", "ZIP code", "Callback phone", "Email"]) {
      expect(await within(captured).findByText(label)).toBeInTheDocument();
    }
    expect(stepOf(progress, "Consent")).toHaveTextContent("Consent, Done");
    expect(stepOf(progress, "Consent")).toHaveTextContent("You agreed to a voice clone");
    expect(stepOf(progress, "Cloning your voice")).toHaveTextContent("Not started");

    await advance(3000);
    await waitFor(() =>
      expect(stepOf(progress, "Cloning your voice")).toHaveTextContent("In progress"),
    );
    expect(stepOf(progress, "Conversation")).toHaveTextContent("Conversation, Done");

    await advance(5000);
    await waitFor(() =>
      expect(stepOf(progress, "Cloning your voice")).toHaveTextContent("Your voice is ready"),
    );
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
    expect(window.localStorage.getItem(ONBOARDING_ID_KEY)).toBeNull();

    await advance(3000);
    await waitFor(() => expect(stepOf(progress, "Preview ready")).toHaveTextContent("Done"));
    expect(
      await screen.findByRole("button", { name: "Play the English preview" }),
    ).toBeInTheDocument();
    // The session is remembered for the preview as soon as it has samples.
    expect(window.localStorage.getItem(ONBOARDING_ID_KEY)).toBe("onb_demo_1");
    expect(screen.queryByRole("group", { name: "Live conversation" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start over" })).not.toBeInTheDocument();

    vi.useRealTimers();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("heading", { name: "Alex's voice" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Voice" })).toBeInTheDocument();
    // The voice screen plays the preview of the session that was just remembered.
    expect(
      await screen.findByRole("button", { name: "Play the English preview" }),
    ).toBeInTheDocument();
  });

  it("lets a session be abandoned to choose again", async () => {
    await openSetup();
    fireEvent.click(screen.getByRole("radio", { name: "Call the setup line" }));
    fireEvent.click(screen.getByRole("button", { name: "Get a pairing code" }));
    expect(await screen.findByRole("list", { name: "Setup progress" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    expect(screen.queryByRole("list", { name: "Setup progress" })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Call the setup line" })).toBeChecked();
  });

  it("shows why a session stopped and returns to the ways on Try again", async () => {
    vi.spyOn(api, "startOnboarding").mockResolvedValue({
      onboarding_id: "onb_gone",
      mode: "user_calls_ai",
      fish_session_id: null,
      livekit_url: null,
      livekit_token: null,
      dial_in_number: "+14155550100",
      pairing_code: "482913",
    });
    await openSetup();
    fireEvent.click(screen.getByRole("radio", { name: "Call the setup line" }));
    fireEvent.click(screen.getByRole("button", { name: "Get a pairing code" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Voice setup stopped");
    expect(alert).toHaveTextContent("That setup session was not found.");
    expect(screen.queryByRole("button", { name: "Start over" })).not.toBeInTheDocument();

    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("radio", { name: "Call the setup line" })).toBeChecked();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("finishes without a preview when the voice was cloned but the preview failed", async () => {
    let emit: (event: api.OnboardingSseEvent) => void = () => undefined;
    vi.spyOn(api, "openOnboardingEvents").mockImplementation((_id, onEvent) => {
      emit = onEvent;
      return { close: () => undefined };
    });
    const read = vi.spyOn(api, "getOnboarding");
    const fetchMe = vi.spyOn(api, "fetchMe");
    await openSetup();
    fireEvent.click(screen.getByRole("radio", { name: "Call the setup line" }));

    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByRole("button", { name: "Get a pairing code" }));

    const progress = await screen.findByRole("list", { name: "Setup progress" });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));

    read.mockResolvedValue(
      clonedWithoutSamples(
        "onb_demo_1",
        "user_calls_ai",
        "Voice cloned, but preview generation failed: synthesis timed out",
      ),
    );
    act(() => {
      emit({ type: "voice_clone_pending", onboarding_id: "onb_demo_1" });
      emit({ type: "voice_clone_ready", onboarding_id: "onb_demo_1", voice_id: "voice_new_1" });
    });

    await waitFor(() =>
      expect(stepOf(progress, "Cloning your voice")).toHaveTextContent("Your voice is ready"),
    );
    expect(stepOf(progress, "Preview ready")).toHaveTextContent("Preview ready, In progress");
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();

    await advance(4000);

    expect(await within(progress).findByText(PREVIEW_MISSING)).toBeInTheDocument();
    expect(stepOf(progress, "No preview")).toHaveTextContent("No preview, Done");
    expect(screen.queryByText("Voice setup stopped")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start over" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Play the/ })).not.toBeInTheDocument();

    vi.useRealTimers();
    const accountReads = fetchMe.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("heading", { name: "Alex's voice" })).toBeInTheDocument();
    await waitFor(() => expect(fetchMe.mock.calls.length).toBeGreaterThan(accountReads));
    expect(window.localStorage.getItem(ONBOARDING_ID_KEY)).toBe("onb_demo_1");
  });

  it("stops waiting after a minute for a preview that never arrives", async () => {
    let emit: (event: api.OnboardingSseEvent) => void = () => undefined;
    vi.spyOn(api, "openOnboardingEvents").mockImplementation((_id, onEvent) => {
      emit = onEvent;
      return { close: () => undefined };
    });
    const read = vi.spyOn(api, "getOnboarding");
    await openSetup();
    fireEvent.click(screen.getByRole("radio", { name: "Call the setup line" }));

    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByRole("button", { name: "Get a pairing code" }));
    const progress = await screen.findByRole("list", { name: "Setup progress" });
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));

    // After the call the voice is cloned, then the server goes quiet.
    read.mockImplementation(async (id) => clonedWithoutSamples(id, "user_calls_ai"));
    act(() => {
      emit({ type: "voice_clone_pending", onboarding_id: "onb_demo_1" });
      emit({ type: "voice_clone_ready", onboarding_id: "onb_demo_1", voice_id: "voice_new_1" });
    });
    expect(stepOf(progress, "Preview ready")).toHaveTextContent("Preview ready, In progress");

    await advance(56_000);
    expect(read).toHaveBeenCalledTimes(15);
    expect(stepOf(progress, "Preview ready")).toHaveTextContent("Preview ready, In progress");
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();

    await advance(4000);
    expect(await within(progress).findByText(PREVIEW_MISSING)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();

    await advance(20_000);
    expect(read).toHaveBeenCalledTimes(16);
  });

  it("moves focus with the controls of a browser conversation", async () => {
    await openSetup();
    fireEvent.click(screen.getByRole("radio", { name: "Talk in the browser" }));
    const start = screen.getByRole("button", { name: "Start conversation" });
    start.focus();
    fireEvent.click(start);

    const panel = await screen.findByRole("group", { name: "Live conversation" });
    const hangUp = within(panel).getByRole("button", { name: "Hang up" });
    await waitFor(() => expect(hangUp).toHaveFocus());

    fireEvent.click(hangUp);
    expect(await screen.findByText("Conversation ended.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Voice setup session" })).toHaveFocus(),
    );

    const startOver = screen.getByRole("button", { name: "Start over" });
    startOver.focus();
    fireEvent.click(startOver);
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "How would you like to do it?" })).toHaveFocus(),
    );
  });

  it("resumes a cloning-in-progress session when returning to Voice setup", async () => {
    const pending: api.OnboardingSessionStatus = {
      onboarding_id: "onb_pending_1",
      mode: "ai_calls_user",
      language: "en",
      fish_session_id: "sess_pending_1",
      dial_in_number: null,
      pairing_code: null,
      voice_clone_consent: true,
      voice_clone_status: "pending",
      voice_id: null,
      sample_en_url: null,
      sample_es_url: null,
      error_message: null,
    };
    vi.spyOn(api, "getLatestOnboarding").mockResolvedValue(pending);
    vi.spyOn(api, "getOnboarding").mockResolvedValue(pending);
    vi.spyOn(api, "openOnboardingEvents").mockReturnValue({ close: () => undefined });

    await openSetup();
    const progress = await screen.findByRole("list", { name: "Setup progress" });
    expect(stepOf(progress, "Cloning your voice")).toHaveTextContent("In progress");
    expect(stepOf(progress, "Cloning your voice")).toHaveTextContent(
      "This usually takes under a minute",
    );
  });

  it("resumes a failed setup session for a user without a voice and dismisses it on Try again", async () => {
    const baseMe = await api.fetchMe();
    vi.spyOn(api, "fetchMe").mockResolvedValue({
      ...baseMe,
      user: { ...baseMe.user, default_voice_id: null, onboarding_status: "in_progress" },
    });
    const failed: api.OnboardingSessionStatus = {
      onboarding_id: "onb_failed_1",
      mode: "ai_calls_user",
      language: "en",
      fish_session_id: "sess_failed_1",
      dial_in_number: null,
      pairing_code: null,
      voice_clone_consent: true,
      voice_clone_status: "failed",
      voice_id: null,
      sample_en_url: null,
      sample_es_url: null,
      error_message: "Not enough speech was captured to clone your voice.",
    };
    vi.spyOn(api, "getLatestOnboarding").mockResolvedValue(failed);
    vi.spyOn(api, "getOnboarding").mockResolvedValue(failed);
    vi.spyOn(api, "openOnboardingEvents").mockReturnValue({ close: () => undefined });

    renderApp();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Voice setup stopped");
    expect(alert).toHaveTextContent("Not enough speech was captured to clone your voice.");

    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("radiogroup", { name: "How would you like to do it?" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

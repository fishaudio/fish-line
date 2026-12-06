import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../../lib/api";
import {
  INITIAL_PROGRESS,
  reduceProgress,
  useOnboardingProgress,
  type OnboardingProgress,
} from "./use-onboarding-progress";

function statusOf(
  id: string,
  patch: Partial<api.OnboardingSessionStatus> = {},
): api.OnboardingSessionStatus {
  return {
    onboarding_id: id,
    mode: "web_dial_in",
    language: "en",
    fish_session_id: null,
    dial_in_number: null,
    pairing_code: null,
    voice_clone_consent: false,
    voice_clone_status: "none",
    voice_id: null,
    sample_en_url: null,
    sample_es_url: null,
    error_message: null,
    ...patch,
  };
}

describe("reduceProgress", () => {
  const cloned: OnboardingProgress = { ...INITIAL_PROGRESS, clone: "ready", voiceId: "voice_1" };

  it("reads a stored message on a cloned voice as a missing preview, not a stopped setup", () => {
    const next = reduceProgress(cloned, {
      type: "snapshot",
      ...statusOf("onb_1", {
        voice_clone_status: "ready",
        voice_id: "voice_1",
        error_message: "Voice cloned, but preview generation failed: synthesis timed out",
      }),
    });
    expect(next.previewMissing).toBe(true);
    expect(next.error).toBeNull();
    expect(next.clone).toBe("ready");
  });

  it("takes the samples when they arrive after the wait was given up", () => {
    const waitedOut = reduceProgress(cloned, { type: "preview_timeout" });
    expect(waitedOut.previewMissing).toBe(true);

    const next = reduceProgress(waitedOut, {
      type: "samples_ready",
      onboarding_id: "onb_1",
      en_url: "/samples/en.wav",
      es_url: "/samples/es.wav",
    });
    expect(next.previewMissing).toBe(false);
    expect(next.samples).toEqual({ en: "/samples/en.wav", es: "/samples/es.wav" });
  });

  it("only gives up on a preview for a cloned voice that has none", () => {
    const notCloned = reduceProgress(INITIAL_PROGRESS, { type: "preview_timeout" });
    expect(notCloned.previewMissing).toBe(false);
    const withSamples = { ...cloned, samples: { en: "/samples/en.wav", es: null } };
    expect(reduceProgress(withSamples, { type: "preview_timeout" }).previewMissing).toBe(false);
  });

  it("folds in the answer to an upload", () => {
    const next = reduceProgress(
      { ...INITIAL_PROGRESS, clone: "pending" },
      {
        type: "uploaded",
        onboarding_id: "onb_1",
        voice_id: "voice_1",
        voice_clone_status: "ready",
        en_url: "/samples/en.wav",
        es_url: "/samples/es.wav",
      },
    );
    expect(next.clone).toBe("ready");
    expect(next.voiceId).toBe("voice_1");
    expect(next.samples).toEqual({ en: "/samples/en.wav", es: "/samples/es.wav" });
  });

  it("drops a failure once the server tries again and succeeds", () => {
    const failed = reduceProgress(
      { ...INITIAL_PROGRESS, clone: "pending" },
      { type: "failed", onboarding_id: "onb_1", message: "The recording was not ready in time." },
    );
    expect(failed.error).toBe("The recording was not ready in time.");

    const retried = reduceProgress(failed, { type: "voice_clone_pending", onboarding_id: "onb_1" });
    expect(retried.error).toBeNull();
    const ready = reduceProgress(retried, {
      type: "voice_clone_ready",
      onboarding_id: "onb_1",
      voice_id: "voice_1",
    });
    expect(ready).toMatchObject({ clone: "ready", voiceId: "voice_1", error: null });
  });

  it("never steps a cloned voice back on a late status", () => {
    const next = reduceProgress(cloned, {
      type: "snapshot",
      ...statusOf("onb_1", { voice_clone_status: "pending" }),
    });
    expect(next.clone).toBe("ready");
    expect(next.voiceId).toBe("voice_1");
  });
});

describe("useOnboardingProgress", () => {
  let emit: (event: api.OnboardingSseEvent) => void = () => undefined;
  let closes: ReturnType<typeof vi.fn>[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    closes = [];
    vi.spyOn(api, "openOnboardingEvents").mockImplementation((_id, onEvent) => {
      emit = onEvent;
      const close = vi.fn();
      closes.push(close);
      return { close };
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function settle(ms = 0): Promise<void> {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }

  it("closes the event stream when the session changes and when the screen is left", async () => {
    const read = vi
      .spyOn(api, "getOnboarding")
      .mockImplementation(async (id) => statusOf(id, { voice_clone_status: "pending" }));
    const view = renderHook(({ id }: { id: string | null }) => useOnboardingProgress(id), {
      initialProps: { id: "onb_1" },
    });
    await settle();
    expect(api.openOnboardingEvents).toHaveBeenCalledTimes(1);
    expect(view.result.current.clone).toBe("pending");

    view.rerender({ id: "onb_2" });
    await settle();
    expect(closes[0]).toHaveBeenCalledTimes(1);
    expect(api.openOnboardingEvents).toHaveBeenCalledTimes(2);
    expect(read).toHaveBeenLastCalledWith("onb_2");

    view.unmount();
    expect(closes[1]).toHaveBeenCalledTimes(1);
  });

  it("starts the next session from nothing", async () => {
    vi.spyOn(api, "getOnboarding").mockImplementation(async (id) =>
      id === "onb_1"
        ? statusOf(id, {
            voice_clone_status: "ready",
            voice_id: "voice_1",
            sample_en_url: "/samples/en.wav",
          })
        : statusOf(id),
    );
    const view = renderHook(({ id }: { id: string | null }) => useOnboardingProgress(id), {
      initialProps: { id: "onb_1" },
    });
    await settle();
    expect(view.result.current.samples.en).toBe("/samples/en.wav");

    view.rerender({ id: "onb_2" });
    await settle();
    expect(view.result.current).toEqual(INITIAL_PROGRESS);
  });

  it("re-reads a cloned voice every four seconds until the preview is settled", async () => {
    const read = vi.spyOn(api, "getOnboarding").mockImplementation(async (id) => statusOf(id));
    const view = renderHook(() => useOnboardingProgress("onb_1"));
    await settle();
    expect(read).toHaveBeenCalledTimes(1);

    read.mockImplementation(async (id) =>
      statusOf(id, { voice_clone_status: "ready", voice_id: "voice_1" }),
    );
    act(() => emit({ type: "voice_clone_ready", onboarding_id: "onb_1", voice_id: "voice_1" }));
    await settle(3999);
    expect(read).toHaveBeenCalledTimes(1);
    await settle(1);
    expect(read).toHaveBeenCalledTimes(2);
    await settle(4000);
    expect(read).toHaveBeenCalledTimes(3);

    read.mockImplementation(async (id) =>
      statusOf(id, {
        voice_clone_status: "ready",
        voice_id: "voice_1",
        sample_en_url: "/samples/en.wav",
        sample_es_url: "/samples/es.wav",
      }),
    );
    await settle(4000);
    expect(view.result.current.samples).toEqual({ en: "/samples/en.wav", es: "/samples/es.wav" });
    expect(view.result.current.previewMissing).toBe(false);

    await settle(60_000);
    expect(read).toHaveBeenCalledTimes(4);
  });

  it("stops re-reading once the screen is left", async () => {
    const read = vi
      .spyOn(api, "getOnboarding")
      .mockImplementation(async (id) =>
        statusOf(id, { voice_clone_status: "ready", voice_id: "voice_1" }),
      );
    const view = renderHook(() => useOnboardingProgress("onb_1"));
    await settle();
    await settle(4000);
    expect(read).toHaveBeenCalledTimes(2);

    view.unmount();
    await settle(60_000);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("applies the upload answer of its own session only", async () => {
    vi.spyOn(api, "getOnboarding").mockImplementation(async (id) => statusOf(id));
    const answer: api.VoiceUploadResponse = {
      onboarding_id: "onb_1",
      voice_id: "voice_1",
      voice_clone_status: "ready",
      en_url: "/samples/en.wav",
      es_url: "/samples/es.wav",
    };
    const view = renderHook(
      ({ id, uploaded }: { id: string; uploaded: api.VoiceUploadResponse | null }) =>
        useOnboardingProgress(id, uploaded),
      { initialProps: { id: "onb_1", uploaded: null as api.VoiceUploadResponse | null } },
    );
    await settle();
    view.rerender({ id: "onb_1", uploaded: answer });
    await settle();
    expect(view.result.current.samples.en).toBe("/samples/en.wav");

    view.rerender({ id: "onb_2", uploaded: answer });
    await settle();
    expect(view.result.current).toEqual(INITIAL_PROGRESS);
  });
});

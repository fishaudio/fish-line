import { useEffect, useReducer } from "react";

import {
  getOnboarding,
  openOnboardingEvents,
  type OnboardingSseEvent,
  type VoiceCloneStatus,
  type VoiceUploadResponse,
} from "../../lib/api";

/** Where a setup session stands, folded from its status and its event stream. */
export interface OnboardingProgress {
  /** Profile fields the agent has captured, in the order they arrived. */
  fields: string[];
  consent: boolean;
  clone: VoiceCloneStatus;
  voiceId: string | null;
  samples: { en: string | null; es: string | null };
  /** The voice was cloned, but its preview could not be made or never arrived. */
  previewMissing: boolean;
  /** Why the session stopped, when it failed. */
  error: string | null;
}

export const INITIAL_PROGRESS: OnboardingProgress = {
  fields: [],
  consent: false,
  clone: "none",
  voiceId: null,
  samples: { en: null, es: null },
  previewMissing: false,
  error: null,
};

const CLONE_RANK: Record<VoiceCloneStatus, number> = { none: 0, pending: 1, failed: 2, ready: 3 };

/**
 * A status can arrive after later events (it is fetched in parallel), so cloning never steps
 * back and a cloned voice stays cloned. The one way back is a new attempt after a failed one.
 */
function furthest(a: VoiceCloneStatus, b: VoiceCloneStatus): VoiceCloneStatus {
  if (a === "failed" && b === "pending") return b;
  return CLONE_RANK[b] > CLONE_RANK[a] ? b : a;
}

type Action =
  | OnboardingSseEvent
  /** The answer to sending a clip. */
  | ({ type: "uploaded" } & VoiceUploadResponse)
  /** The preview did not arrive in the time it is waited for. */
  | { type: "preview_timeout" }
  | { type: "reset" };

export function reduceProgress(state: OnboardingProgress, action: Action): OnboardingProgress {
  switch (action.type) {
    case "reset":
      return INITIAL_PROGRESS;
    case "snapshot": {
      const clone = furthest(state.clone, action.voice_clone_status);
      const samples = {
        en: action.sample_en_url ?? state.samples.en,
        es: action.sample_es_url ?? state.samples.es,
      };
      if (clone === "ready") {
        // Once the voice is cloned, a stored message is about the preview, not the session.
        const previewFailed =
          state.previewMissing ||
          (action.voice_clone_status === "ready" && Boolean(action.error_message));
        return {
          ...state,
          consent: state.consent || action.voice_clone_consent,
          clone,
          voiceId: action.voice_id ?? state.voiceId,
          samples,
          previewMissing: previewFailed && !samples.en && !samples.es,
          error: null,
        };
      }
      return {
        ...state,
        consent: state.consent || action.voice_clone_consent,
        clone,
        voiceId: action.voice_id ?? state.voiceId,
        samples,
        error:
          action.error_message ??
          (clone === "failed"
            ? "Your voice could not be cloned."
            : // The server clears its message when it tries again.
              action.voice_clone_status === "pending"
              ? null
              : state.error),
      };
    }
    case "uploaded": {
      const clone = furthest(state.clone, action.voice_clone_status);
      return {
        ...state,
        clone,
        voiceId: action.voice_id || state.voiceId,
        samples: {
          en: action.en_url ?? state.samples.en,
          es: action.es_url ?? state.samples.es,
        },
        error: clone === "ready" ? null : state.error,
      };
    }
    case "profile_updated":
      return {
        ...state,
        fields: [...state.fields, ...action.fields.filter((name) => !state.fields.includes(name))],
        consent: state.consent || action.voice_clone_consent,
      };
    case "voice_clone_pending":
      return { ...state, clone: furthest(state.clone, "pending"), error: null };
    case "voice_clone_ready":
      return { ...state, clone: "ready", voiceId: action.voice_id, error: null };
    case "samples_ready":
      return {
        ...state,
        clone: "ready",
        samples: { en: action.en_url, es: action.es_url },
        previewMissing: false,
        error: null,
      };
    case "preview_timeout":
      return state.clone === "ready" && !state.samples.en && !state.samples.es
        ? { ...state, previewMissing: true }
        : state;
    case "failed":
      return { ...state, error: action.message || "Voice setup stopped unexpectedly." };
    default:
      return state;
  }
}

const REFRESH_GAP_MS = 5000;
/** Cap fallback polling while waiting for a call or clone (15 minutes at 5s intervals). */
const CLONE_POLL_LIMIT = 180;
/** A cloned voice without a preview is read again this often, this many times (one minute). */
const PREVIEW_READ_MS = 4000;
const PREVIEW_READS = 15;

/**
 * Follows one setup session: loads its status once, then applies the event
 * stream and, for the upload way, the answer to sending the clip. The stream
 * and every timer are closed when the session changes or the screen unmounts.
 */
export function useOnboardingProgress(
  onboardingId: string | null,
  uploaded: VoiceUploadResponse | null = null,
): OnboardingProgress {
  const [progress, dispatch] = useReducer(reduceProgress, INITIAL_PROGRESS);

  useEffect(() => {
    dispatch({ type: "reset" });
    if (!onboardingId) return;
    let closed = false;
    let refreshedAt = 0;

    const refresh = () => {
      refreshedAt = Date.now();
      getOnboarding(onboardingId)
        .then((status) => {
          if (!closed) dispatch({ type: "snapshot", ...status });
        })
        .catch(() => undefined);
    };

    refresh();
    const stream = openOnboardingEvents(
      onboardingId,
      (event) => {
        if (!closed) dispatch(event);
      },
      () => {
        // The stream reconnects by itself; meanwhile the status keeps the steps honest.
        if (!closed && Date.now() - refreshedAt > REFRESH_GAP_MS) refresh();
      },
    );
    return () => {
      closed = true;
      stream.close();
    };
  }, [onboardingId]);

  useEffect(() => {
    if (uploaded && uploaded.onboarding_id === onboardingId) {
      dispatch({ type: "uploaded", ...uploaded });
    }
  }, [onboardingId, uploaded]);

  // Keep the status fresh while a call or clone is running in case SSE events
  // were missed across proxies or server replicas.
  const awaitingClone =
    (progress.clone === "none" || progress.clone === "pending") && !progress.error;
  useEffect(() => {
    if (!onboardingId || !awaitingClone) return;
    let closed = false;
    let reads = 0;
    const timer = window.setInterval(() => {
      reads += 1;
      if (reads >= CLONE_POLL_LIMIT) window.clearInterval(timer);
      getOnboarding(onboardingId)
        .then((status) => {
          if (!closed) dispatch({ type: "snapshot", ...status });
        })
        .catch(() => undefined);
    }, REFRESH_GAP_MS);
    return () => {
      closed = true;
      window.clearInterval(timer);
    };
  }, [onboardingId, awaitingClone]);

  // The server sends no event when the preview cannot be made: it only stores a
  // message. So a cloned voice without samples is read again until it has them,
  // says why not, or the wait is over.
  const awaitingPreview =
    progress.clone === "ready" &&
    !progress.samples.en &&
    !progress.samples.es &&
    !progress.previewMissing;
  useEffect(() => {
    if (!onboardingId || !awaitingPreview) return;
    let closed = false;
    let reads = 0;
    const timer = window.setInterval(() => {
      reads += 1;
      const last = reads >= PREVIEW_READS;
      if (last) window.clearInterval(timer);
      getOnboarding(onboardingId)
        .then((status) => {
          if (!closed) dispatch({ type: "snapshot", ...status });
        })
        .catch(() => undefined)
        .finally(() => {
          if (last && !closed) dispatch({ type: "preview_timeout" });
        });
    }, PREVIEW_READ_MS);
    return () => {
      closed = true;
      window.clearInterval(timer);
    };
  }, [onboardingId, awaitingPreview]);

  return progress;
}

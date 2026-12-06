import type { Tone } from "../../../components/status";
import type { CallDetail, ConsultAction, ConsultRequestRecord } from "../../../lib/api";
import { formatDuration } from "../../../lib/format";
import { consultExpiresAt, isLiveStatus } from "../../../lib/queries";

/** What the other side of the call is called when it is not a saved contact. */
export function otherPartyLabel(
  call: Pick<CallDetail, "direction" | "purpose">,
  contactName: string | null,
): string {
  if (contactName) return contactName;
  // In a self-test or voice setup the person talking to the agent is the owner.
  if (call.purpose === "self_test" || call.purpose === "onboarding") return "You";
  return call.direction === "outbound" ? "They" : "Caller";
}

export type QuestionState = "pending" | "answered" | "unanswered";

export interface QuestionStatus {
  state: QuestionState;
  tone: Tone;
  label: string;
  /** How long it took, phrased to follow the label: "in" + "14s", "after" + "3m 0s". */
  took: { prefix: "in" | "after"; duration: string } | null;
  /** Set when the answer was more than a plain reply. */
  action: string | null;
}

const ANSWERED_BY: Record<string, string> = {
  web_ui: "Answered here",
  interactive_cli: "Answered from terminal",
  daemon_cli: "Answered by terminal listener",
  daemon: "Answered by terminal listener",
};

const ACTION_LABEL: Record<ConsultAction, string | null> = {
  reply: null,
  transfer_to_owner: "Transferred to you",
  hangup: "Hung up",
};

function timeOf(iso: string | null | undefined): number {
  return iso ? new Date(iso).getTime() : Number.NaN;
}

/** A question only waits while its call is still running. */
export function questionState(
  consult: ConsultRequestRecord,
  call: Pick<CallDetail, "status">,
): QuestionState {
  if (consult.status === "answered") return "answered";
  if (consult.status === "pending" && isLiveStatus(call.status)) return "pending";
  return "unanswered";
}

export function questionStatus(
  consult: ConsultRequestRecord,
  call: Pick<CallDetail, "status" | "ended_at">,
): QuestionStatus {
  const state = questionState(consult, call);
  const askedAt = timeOf(consult.created_at);

  if (state === "pending") {
    return { state, tone: "accent", label: "Waiting for you", took: null, action: null };
  }

  if (state === "answered") {
    const waited = timeOf(consult.answered_at) - askedAt;
    return {
      state,
      tone: "success",
      label: ANSWERED_BY[consult.routed_to ?? ""] ?? "Answered",
      took:
        Number.isFinite(waited) && waited >= 0
          ? { prefix: "in", duration: formatDuration(waited) }
          : null,
      action: consult.reply_action ? ACTION_LABEL[consult.reply_action] : null,
    };
  }

  // The agent stops waiting at the deadline, or sooner if the call ends first.
  const endedAt = timeOf(call.ended_at);
  const stoppedAt = Number.isFinite(endedAt)
    ? Math.min(endedAt, consultExpiresAt(consult))
    : consultExpiresAt(consult);
  const waited = stoppedAt - askedAt;
  return {
    state,
    tone: "danger",
    label: "No one answered",
    took:
      Number.isFinite(waited) && waited > 0
        ? { prefix: "after", duration: formatDuration(waited) }
        : null,
    action: null,
  };
}

export interface OutcomeTag {
  tone: Tone;
  label: string;
}

const OUTCOMES: Record<string, OutcomeTag> = {
  success: { tone: "success", label: "Goal reached" },
  partial: { tone: "warning", label: "Partly done" },
  no_answer: { tone: "danger", label: "No answer" },
  screened: { tone: "neutral", label: "Screened" },
  transferred: { tone: "info", label: "Transferred to you" },
  voicemail: { tone: "neutral", label: "Left a voicemail" },
  failed: { tone: "danger", label: "Not done" },
};

/** The tag for `analysis.outcome`; unknown values are shown as written, in sentence case. */
export function outcomeTag(outcome: string | null): OutcomeTag | null {
  if (!outcome) return null;
  const known = OUTCOMES[outcome.toLowerCase()];
  if (known) return known;
  const words = outcome.replace(/[_-]+/g, " ").trim().toLowerCase();
  if (!words) return null;
  return { tone: "neutral", label: words.charAt(0).toUpperCase() + words.slice(1) };
}

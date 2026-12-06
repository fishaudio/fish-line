import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import { Textarea } from "@fishaudio/design/textarea";
import { useQueryClient } from "@tanstack/react-query";
import { PhoneForwarded, PhoneOff } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { StatusDot } from "../../../components/status";
import { replyConsult, type ConsultAction, type ConsultRequestRecord } from "../../../lib/api";
import { formatClock } from "../../../lib/format";
import { notify } from "../../../lib/notify";
import { consultExpiresAt, queryKeys, usePresence } from "../../../lib/queries";
import { Link } from "../../../lib/router";
import { useNow } from "../../../lib/use-now";

const FALLBACK_TEXT: Record<Exclude<ConsultAction, "reply">, string> = {
  transfer_to_owner: "Transfer the call to me.",
  hangup: "Thank them politely and end the call.",
};

const WARN_BELOW_MS = 30_000;
/** The reply field grows with its text up to about six lines, then scrolls. */
const MAX_REPLY_HEIGHT_PX = 138;

const hintText = "font-description text-xs leading-4 text-semantic-v2-text-description";
const inlineLink =
  "whitespace-nowrap rounded-fish-xs text-semantic-v2-text-title underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus";

function alsoReachable(presence: ReturnType<typeof usePresence>): string | null {
  const others: string[] = [];
  if (presence.cliInteractive) others.push("terminal session");
  if (presence.cliDaemon) others.push("terminal listener");
  return others.length > 0 ? `Also reachable: ${others.join(" and ")}.` : null;
}

/**
 * The question the agent is waiting on, docked under the conversation like a
 * chat composer. It is the one thing on the screen that cannot wait.
 */
export function QuestionComposer({
  consult,
  moreCount,
  canTransfer,
  onAnswered,
}: {
  consult: ConsultRequestRecord;
  /** Other questions waiting behind this one. */
  moreCount: number;
  /** False when no transfer number is saved: the agent would have nowhere to send the call. */
  canTransfer: boolean;
  /** Called once an answer was accepted, just before the composer goes away. */
  onAnswered?: () => void;
}) {
  const queryClient = useQueryClient();
  const presence = usePresence();
  const now = useNow(1000);
  const titleId = useId();
  const questionId = useId();
  const transferHintId = useId();
  const input = useRef<HTMLTextAreaElement | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState<ConsultAction | null>(null);

  useEffect(() => {
    setText("");
    // Opening the on-screen keyboard unasked would cover the call on a phone.
    const touch =
      typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
    // Never pull focus out of a field someone is typing in: their next
    // keystrokes would be sent to a live call as an instruction.
    const active = document.activeElement;
    const typingElsewhere =
      active instanceof HTMLElement &&
      active !== input.current &&
      active.matches("input, textarea, select, [contenteditable='true'], [role='textbox']");
    if (!touch && !typingElsewhere) input.current?.focus({ preventScroll: true });
  }, [consult.id]);

  // A long reply stays readable while it is typed instead of scrolling inside two lines.
  useLayoutEffect(() => {
    const element = input.current;
    if (!element) return;
    element.style.height = "auto";
    const content = element.scrollHeight;
    element.style.height = content > 0 ? `${Math.min(content + 2, MAX_REPLY_HEIGHT_PX)}px` : "";
  }, [text]);

  const remaining = Math.max(0, consultExpiresAt(consult) - now);
  const trimmed = text.trim();
  const busy = sending !== null;
  const reachable = alsoReachable(presence);

  const send = async (action: ConsultAction) => {
    if (busy || (action === "transfer_to_owner" && !canTransfer)) return;
    const body = action === "reply" ? trimmed : trimmed || FALLBACK_TEXT[action];
    if (!body) return;
    setSending(action);
    let accepted = false;
    try {
      await replyConsult(consult.id, action, body);
      accepted = true;
    } catch (error) {
      notify.error(error, "Your answer was not sent. Try again.");
    } finally {
      // On success the question leaves the composer; on failure (for example it
      // was already answered from a terminal) the refetch shows where it stands.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.call(consult.call_id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.calls }),
      ]);
      // The composer is about to be removed; hand focus on so it is not lost.
      if (accepted) onAnswered?.();
      setSending(null);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void send("reply");
  };

  return (
    <section aria-labelledby={titleId} className="relative shrink-0 px-4 pb-4 sm:px-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-5 h-5 bg-gradient-to-t from-semantic-v2-background-weak to-semantic-v2-background-weak-0"
      />
      <div className="mx-auto flex w-full max-w-[720px] flex-col gap-3 rounded-fish-2xl border border-semantic-v2-accent-default/50 bg-semantic-v2-elevated-default p-4 max-sm:gap-2 max-sm:p-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <StatusDot tone="accent" live />
            <h3
              id={titleId}
              className="font-heading text-sm font-medium leading-5 text-semantic-v2-text-title"
            >
              Your agent is asking
            </h3>
            {moreCount > 0 ? (
              <span className={hintText}>+{moreCount} more</span>
            ) : null}
            <span
              className={cn(
                "ml-auto shrink-0 font-code text-xs leading-4 tabular-nums",
                // Heavier ink for the last seconds: the warning hue is too light at this size.
                remaining < WARN_BELOW_MS
                  ? "font-medium text-semantic-v2-text-title"
                  : "text-semantic-v2-text-description",
              )}
            >
              {formatClock(remaining)} left
            </span>
          </div>
          <div id={questionId} className="flex flex-col gap-1">
            <p className="font-heading text-head-5 text-semantic-v2-text-title">{consult.question}</p>
            {consult.context ? (
              <p className="font-description text-sm leading-5 text-semantic-v2-text-description">
                {consult.context}
              </p>
            ) : null}
          </div>
        </div>

        <Textarea
          ref={input}
          rows={2}
          value={text}
          readOnly={busy}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Tell your agent what to say"
          aria-label="Your reply"
          aria-describedby={questionId}
          className="resize-none"
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="36"
            iconLeft={<PhoneForwarded />}
            disabled={busy || !canTransfer}
            aria-describedby={canTransfer ? undefined : transferHintId}
            loading={sending === "transfer_to_owner"}
            onClick={() => void send("transfer_to_owner")}
          >
            Transfer to me
          </Button>
          <Button
            variant="ghost"
            destructive
            size="36"
            // Darker than the ghost default so the label passes contrast on the white card.
            className="text-semantic-v2-status-danger-foreground"
            iconLeft={<PhoneOff />}
            disabled={busy}
            loading={sending === "hangup"}
            onClick={() => void send("hangup")}
          >
            Hang up
          </Button>
          <Button
            size="36"
            className="ml-auto max-sm:order-first max-sm:w-full"
            disabled={busy || !trimmed}
            loading={sending === "reply"}
            onClick={() => void send("reply")}
          >
            Send reply
          </Button>
        </div>

        {canTransfer ? null : (
          <p id={transferHintId} className={hintText}>
            Add your mobile in{" "}
            <Link to="/screening" className={inlineLink}>
              Screening
            </Link>{" "}
            to take calls yourself.
          </p>
        )}

        <p className={cn(hintText, "max-sm:hidden")}>
          No answer in time? Your agent says it will call back.
          {reachable ? ` ${reachable}` : null}
        </p>
      </div>
    </section>
  );
}

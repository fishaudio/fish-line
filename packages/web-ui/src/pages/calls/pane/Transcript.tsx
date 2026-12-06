import { cn } from "@fishaudio/design/cn";
import {
  Activity,
  Grip,
  MessageCircleQuestion,
  Pause,
  PhoneCall,
  PhoneForwarded,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { memo } from "react";

import { StatusDot } from "../../../components/status";
import { VoiceBars } from "../../../components/voice-bars";
import type { CallDetail, ConsultRequestRecord } from "../../../lib/api";
import { formatClock } from "../../../lib/format";
import type { Speaker, TimelineItem, TimelineTurn } from "./timeline";
import { questionStatus } from "./wording";

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus";

const BUBBLE: Record<Speaker, string> = {
  other: "rounded-tl-fish-sm bg-semantic-v2-fill-default text-semantic-v2-text-title",
  agent:
    "rounded-tr-fish-sm bg-semantic-v2-action-primary-background-default text-semantic-v2-action-primary-foreground-default",
  you: "rounded-tr-fish-sm border border-semantic-v2-border-default bg-semantic-v2-elevated-default text-semantic-v2-text-title",
};

function eventIcon(text: string): LucideIcon {
  if (/\bpress(ed)?\b/i.test(text)) return Grip;
  if (/\bhold\b/i.test(text)) return Pause;
  if (/\bscreen(ed)?\b|robocall|spam/i.test(text)) return ShieldCheck;
  if (/\btransfer/i.test(text)) return PhoneForwarded;
  if (/\bconnected\b|\banswered\b/i.test(text)) return PhoneCall;
  return Activity;
}

function Offset({ ms }: { ms: number | null }) {
  if (ms === null) return null;
  return (
    <span className="font-code text-xs leading-4 tabular-nums text-semantic-v2-text-description">
      {formatClock(ms)}
    </span>
  );
}

function Run({
  speaker,
  label,
  offsetMs,
  turns,
  activeIndex,
  onSeek,
}: {
  speaker: Speaker;
  label: string;
  offsetMs: number | null;
  turns: TimelineTurn[];
  activeIndex: number | null;
  onSeek?: (offsetMs: number) => void;
}) {
  const right = speaker !== "other";
  return (
    <div
      role="group"
      aria-label={offsetMs === null ? label : `${label}, ${formatClock(offsetMs)}`}
      className={cn("flex flex-col gap-1", right ? "items-end" : "items-start")}
    >
      <div className="flex items-center gap-2 px-1">
        <span className="font-description text-xs leading-4 text-semantic-v2-text-description">
          {label}
        </span>
        {onSeek && offsetMs !== null ? (
          <button
            type="button"
            aria-label={`Play from ${formatClock(offsetMs)}`}
            onClick={() => onSeek(offsetMs)}
            className={cn(
              "rounded-fish-xs font-code text-xs leading-4 tabular-nums text-semantic-v2-text-description transition-colors duration-fast hover:text-semantic-v2-text-title",
              focusRing,
            )}
          >
            {formatClock(offsetMs)}
          </button>
        ) : (
          <Offset ms={offsetMs} />
        )}
      </div>
      {turns.map((turn) => {
        const active = turn.index === activeIndex;
        const seekTo = onSeek && turn.offsetMs !== null ? turn.offsetMs : null;
        return (
          <div
            key={turn.index}
            className={cn("flex w-full items-center gap-2", right ? "flex-row-reverse" : "flex-row")}
          >
            <p
              data-active={active || undefined}
              onClick={
                seekTo === null || !onSeek
                  ? undefined
                  : () => {
                      // A click that ends a text selection is not a request to play.
                      if (window.getSelection()?.toString()) return;
                      onSeek(seekTo);
                    }
              }
              className={cn(
                "max-w-[min(460px,86%)] whitespace-pre-wrap rounded-fish-2xl px-3.5 py-2.5 font-description text-sm leading-5 [overflow-wrap:anywhere]",
                BUBBLE[speaker],
                seekTo !== null && "cursor-pointer",
              )}
            >
              {turn.text}
            </p>
            {active ? <VoiceBars level={0.7} tone="accent" /> : null}
          </div>
        );
      })}
    </div>
  );
}

function EventChip({ turn }: { turn: TimelineTurn }) {
  const Icon = eventIcon(turn.text);
  return (
    <div className="flex justify-center">
      <p className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-semantic-v2-border-light px-2.5 py-1 font-description text-xs leading-4 text-semantic-v2-text-description">
        <Icon aria-hidden="true" className="size-3 shrink-0" />
        <span className="min-w-0 truncate">{turn.text}</span>
        <Offset ms={turn.offsetMs} />
      </p>
    </div>
  );
}

/** A question in the timeline: what the agent asked and how it was settled. */
function QuestionCard({
  consult,
  call,
  offsetMs,
}: {
  consult: ConsultRequestRecord;
  call: CallDetail;
  offsetMs: number | null;
}) {
  const status = questionStatus(consult, call);
  return (
    <article
      aria-label="Question from your agent"
      className="rounded-fish-xl border border-semantic-v2-border-light bg-semantic-v2-elevated-default px-4 py-3"
    >
      <div className="flex items-center gap-2">
        <MessageCircleQuestion
          aria-hidden="true"
          className="size-4 shrink-0 text-semantic-v2-text-subtitle"
        />
        <p className="min-w-0 flex-1 truncate font-heading text-sm font-medium leading-5 text-semantic-v2-text-title">
          Your agent asked you
        </p>
        <Offset ms={offsetMs} />
      </div>
      <p className="mt-1.5 font-description text-sm leading-5 text-semantic-v2-text-body">
        {consult.question}
      </p>
      <p className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-description text-xs leading-4 text-semantic-v2-text-description">
        <StatusDot tone={status.tone} live={status.state === "pending"} />
        <span className="text-semantic-v2-text-subtitle">{status.label}</span>
        {status.took ? (
          <span>
            {status.took.prefix}{" "}
            <span className="font-code tabular-nums">{status.took.duration}</span>
          </span>
        ) : null}
        {status.action ? (
          <>
            <span aria-hidden="true">·</span>
            <span>{status.action}</span>
          </>
        ) : null}
      </p>
      {consult.reply_text ? (
        <blockquote className="mt-2 border-l-2 border-semantic-v2-border-default pl-3 font-description text-sm leading-5 text-semantic-v2-text-title">
          {consult.reply_text}
        </blockquote>
      ) : null}
    </article>
  );
}

/** The question being answered in the composer: only a marker of when it was asked. */
function QuestionMarker({ offsetMs }: { offsetMs: number | null }) {
  return (
    <div className="flex justify-center">
      <p className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-semantic-v2-border-light px-2.5 py-1 font-description text-xs leading-4 text-semantic-v2-text-description">
        <MessageCircleQuestion aria-hidden="true" className="size-3 shrink-0" />
        <span className="min-w-0 truncate">Your agent asked you a question</span>
        <Offset ms={offsetMs} />
      </p>
    </div>
  );
}

export interface TranscriptProps {
  call: CallDetail;
  items: TimelineItem[];
  /** The name shown for the other side of the call. */
  otherLabel: string;
  /** The question currently docked in the composer, if any. */
  composingId?: string | null;
  /** The turn being heard in the recording. */
  activeIndex?: number | null;
  /** Present when a recording can be played from a turn. */
  onSeek?: (offsetMs: number) => void;
}

export const Transcript = memo(function Transcript({
  call,
  items,
  otherLabel,
  composingId = null,
  activeIndex = null,
  onSeek,
}: TranscriptProps) {
  const labels: Record<Speaker, string> = { agent: "Your agent", other: otherLabel, you: "You" };
  return (
    <div className="flex flex-col gap-4">
      {items.map((item) => {
        if (item.kind === "run") {
          return (
            <Run
              key={item.key}
              speaker={item.speaker}
              label={labels[item.speaker]}
              offsetMs={item.offsetMs}
              turns={item.turns}
              activeIndex={activeIndex}
              onSeek={onSeek}
            />
          );
        }
        if (item.kind === "event") return <EventChip key={item.key} turn={item.turn} />;
        if (item.consult.id === composingId) {
          return <QuestionMarker key={item.key} offsetMs={item.offsetMs} />;
        }
        return (
          <QuestionCard key={item.key} consult={item.consult} call={call} offsetMs={item.offsetMs} />
        );
      })}
    </div>
  );
});

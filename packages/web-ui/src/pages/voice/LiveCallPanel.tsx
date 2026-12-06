import { Alert, AlertDescription, AlertTitle } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import { Spinner } from "@fishaudio/design/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@fishaudio/design/tooltip";
import { Mic, MicOff, PhoneOff } from "lucide-react";
import { type FocusEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { StatusDot } from "../../components/status";
import { VoiceBars } from "../../components/voice-bars";
import { formatClock } from "../../lib/format";
import { useLiveAudio } from "../../lib/use-live-audio";
import { useNow } from "../../lib/use-now";
import { focusIsLost } from "./voice-shared";

/** Turns a browser or connection failure into something a person can act on. */
function describeFailure(reason: string | null): { title: string; detail: string } {
  const text = reason ?? "";
  if (/notallowed|permission|denied/i.test(text)) {
    return {
      title: "Microphone access is blocked",
      detail: "Allow the microphone for this site in your browser, then try again.",
    };
  }
  if (/notfound|no (audio|input) device|requested device/i.test(text)) {
    return {
      title: "No microphone was found",
      detail: "Connect a microphone, then try again.",
    };
  }
  return {
    title: "The call could not connect",
    detail: text ? `${text.replace(/\.$/, "")}. Try again.` : "Check your connection and try again.",
  };
}

/**
 * A tooltip opens on any focus. Focus given from code after a click is not one the
 * person can see, so the tooltip stays closed for it.
 */
function quietUnlessFocusVisible(event: FocusEvent<HTMLElement>): void {
  if (!event.currentTarget.matches(":focus-visible")) event.preventDefault();
}

function Meter({
  label,
  level,
  tone,
  note,
}: {
  label: string;
  level: number;
  tone: "default" | "accent" | "muted";
  note?: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-full border border-semantic-v2-border-light bg-semantic-v2-elevated-default">
        <VoiceBars level={level} tone={tone} />
      </span>
      <span className="min-w-0 truncate font-heading text-sm font-medium leading-5 text-semantic-v2-text-title">
        {label}
        {note ? (
          <span className="font-description font-normal text-semantic-v2-text-description">
            {" "}
            · {note}
          </span>
        ) : null}
      </span>
    </div>
  );
}

/**
 * A two-way browser conversation with the agent: joins on mount, shows who is
 * speaking, and leaves when the user hangs up or the component unmounts.
 */
export function LiveCallPanel({
  livekitUrl,
  token,
  callId,
  onEnded,
  className,
}: {
  livekitUrl: string;
  token: string;
  callId?: string;
  /** The conversation is over: the user hung up, cancelled, or the other side left. */
  onEnded: () => void;
  className?: string;
}) {
  const audio = useLiveAudio();
  const { start, stop, setMuted } = audio;
  const options = useMemo(
    () => ({ mode: "talk" as const, livekitUrl, token, callId }),
    [livekitUrl, token, callId],
  );

  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const ended = useRef(false);
  const finish = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    onEndedRef.current();
  }, []);

  useEffect(() => {
    ended.current = false;
    void start(options);
  }, [start, options]);

  // The other side closing the room ends the call the same way a hang-up does.
  useEffect(() => {
    if (audio.status === "disconnected") finish();
  }, [audio.status, finish]);

  const live = audio.status === "connected";
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  useEffect(() => {
    if (live) setConnectedAt((previous) => previous ?? Date.now());
    if (audio.status === "connecting") setConnectedAt(null);
  }, [live, audio.status]);
  const now = useNow(1000, live);
  const elapsed = connectedAt === null ? 0 : Math.max(0, now - connectedAt);

  // The panel replaces the control that started the call, and a failure replaces the
  // panel's controls; focus follows to the one that took their place.
  const hangUpButton = useRef<HTMLButtonElement>(null);
  const retryButton = useRef<HTMLButtonElement>(null);
  const failed = audio.status === "error";
  useEffect(() => {
    if (focusIsLost()) (failed ? retryButton : hangUpButton).current?.focus();
  }, [failed]);

  const hangUp = () => {
    stop();
    finish();
  };

  if (audio.status === "error") {
    const failure = describeFailure(audio.error);
    return (
      <Alert variant="error" icon className={className}>
        <AlertTitle>{failure.title}</AlertTitle>
        <AlertDescription>
          <p>{failure.detail}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              ref={retryButton}
              variant="secondary"
              size="32"
              onClick={() => void start(options)}
            >
              Retry
            </Button>
            <Button variant="ghost" size="32" onClick={finish}>
              Cancel
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    );
  }

  const waiting = audio.status === "reconnecting" ? "Reconnecting" : "Connecting";

  return (
    <div
      role="group"
      aria-label="Live conversation"
      className={cn(
        "flex flex-col gap-3 rounded-fish-lg border border-semantic-v2-border-light bg-semantic-v2-fill-weak p-3",
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <p className="flex min-w-0 flex-1 items-center gap-2 font-heading text-sm font-medium leading-5 text-semantic-v2-text-title">
          {live ? (
            <>
              <StatusDot tone="accent" live className="mx-[3px]" />
              <span role="status">Live</span>
              <span className="font-code text-[13px] tabular-nums text-semantic-v2-text-subtitle">
                {formatClock(elapsed)}
              </span>
            </>
          ) : (
            <>
              <Spinner size="12" tone="description" />
              <span role="status">{waiting}</span>
            </>
          )}
        </p>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={audio.muted ? "primary" : "secondary"}
              size="36"
              iconOnly
              aria-label="Mute microphone"
              aria-pressed={audio.muted}
              disabled={!live}
              onClick={() => setMuted(!audio.muted)}
            >
              {audio.muted ? <MicOff /> : <Mic />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{audio.muted ? "Unmute" : "Mute"}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild onFocus={quietUnlessFocusVisible}>
            <Button
              ref={hangUpButton}
              variant="primary"
              destructive
              size="36"
              iconOnly
              aria-label="Hang up"
              onClick={hangUp}
            >
              <PhoneOff />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Hang up</TooltipContent>
        </Tooltip>
      </div>
      <div className="grid grid-cols-2 gap-3 border-t border-semantic-v2-border-light pt-3">
        <Meter label="Your agent" level={audio.levels.agent} tone="default" />
        <Meter
          label="You"
          level={audio.muted ? 0 : audio.levels.you}
          tone={audio.muted ? "muted" : "accent"}
          note={audio.muted ? "Muted" : undefined}
        />
      </div>
    </div>
  );
}

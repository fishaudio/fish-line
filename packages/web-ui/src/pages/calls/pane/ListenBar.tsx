import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import { Tooltip, TooltipContent, TooltipTrigger } from "@fishaudio/design/tooltip";
import { Volume2, VolumeX } from "lucide-react";
import { useRef } from "react";

import { StatusDot } from "../../../components/status";
import { VoiceBars } from "../../../components/voice-bars";
import type { LiveAudioLevels } from "../../../lib/live-audio";

export type ListenPhase = "off" | "connecting" | "live" | "reconnecting" | "error";

const PHASE_LABEL: Record<Exclude<ListenPhase, "off" | "error">, string> = {
  connecting: "Connecting",
  live: "Listening live",
  reconnecting: "Reconnecting",
};

function Meter({ label, level }: { label: string; level: number }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 font-description text-xs leading-4 text-semantic-v2-text-description">
      <span className="truncate">{label}</span>
      <VoiceBars level={level} />
    </span>
  );
}

/**
 * The strip under the header while the owner listens in. Listening is
 * read-only: nothing is sent from this device, and the bar says so.
 */
export function ListenBar({
  phase,
  error,
  levels,
  muted,
  soundBlocked,
  otherLabel,
  onMutedChange,
  onTurnOnSound,
  onStop,
  onRetry,
}: {
  phase: Exclude<ListenPhase, "off">;
  error: string | null;
  levels: LiveAudioLevels;
  muted: boolean;
  /** The browser holds the sound back until a click; the bar then offers that click. */
  soundBlocked: boolean;
  otherLabel: string;
  onMutedChange: (muted: boolean) => void;
  onTurnOnSound: () => void;
  onStop: () => void;
  /** Absent when trying again cannot work (the server has no live audio). */
  onRetry?: () => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const live = phase === "live";

  // "Retry" and "Turn on sound" leave the bar once they work; the bar itself stays,
  // so it takes focus instead of letting it fall back to the top of the page.
  const keepFocus = () => bar.current?.focus();

  return (
    <div
      ref={bar}
      tabIndex={-1}
      role="region"
      aria-label="Live audio"
      className={cn(
        "flex min-h-11 shrink-0 flex-wrap items-center gap-y-1.5 border-b border-semantic-v2-border-light bg-semantic-v2-fill-weak px-4 py-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-semantic-v2-border-inputFocus sm:px-5",
        phase === "error" ? "gap-x-3" : "gap-x-4",
      )}
    >
      {phase === "error" ? (
        <>
          <StatusDot tone="danger" />
          <p
            role="alert"
            className="min-w-0 flex-1 font-description text-sm leading-5 text-semantic-v2-status-danger-foreground"
          >
            {error ?? "Could not start listening."}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            {onRetry ? (
              <Button
                variant="outline"
                size="32"
                onClick={() => {
                  keepFocus();
                  onRetry();
                }}
              >
                Retry
              </Button>
            ) : null}
            <Button variant="ghost" size="32" onClick={onStop}>
              Dismiss
            </Button>
          </div>
        </>
      ) : (
        <>
          {/* One status region, so a change in either line is read out together with the other. */}
          <div role="status" className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span className="flex items-center gap-2">
              <StatusDot tone="accent" live={live} />
              <span className="font-heading text-sm font-medium leading-5 text-semantic-v2-text-title">
                {PHASE_LABEL[phase]}
              </span>
            </span>
            <span className="font-description text-xs leading-4 text-semantic-v2-text-description">
              {soundBlocked
                ? "Your browser is holding the sound"
                : "Read-only: your microphone stays off"}
            </span>
          </div>
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-1.5">
            <Meter label="Your agent" level={live ? levels.agent : 0} />
            <Meter label={otherLabel} level={live ? levels.caller : 0} />
            <div className="flex shrink-0 items-center gap-1.5">
              {soundBlocked ? (
                <Button
                  variant="secondary"
                  size="32"
                  onClick={() => {
                    keepFocus();
                    onTurnOnSound();
                  }}
                >
                  Turn on sound
                </Button>
              ) : null}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="32"
                    iconOnly
                    selected={muted}
                    aria-pressed={muted}
                    aria-label="Mute on this device"
                    onClick={() => onMutedChange(!muted)}
                  >
                    {muted ? <VolumeX /> : <Volume2 />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{muted ? "Unmute" : "Mute on this device"}</TooltipContent>
              </Tooltip>
              <Button variant="outline" size="32" onClick={onStop}>
                Stop listening
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

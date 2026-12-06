import { AudioButton, Waveform } from "@fishaudio/design/audio-player";
import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import { Skeleton } from "@fishaudio/design/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@fishaudio/design/tooltip";
import { Volume2, VolumeX } from "lucide-react";
import { type ReactNode, type Ref, useEffect, useId, useMemo, useState } from "react";

import { ApiError, type RecordingTrack } from "../../../lib/api";
import { useMergedAudioPeaks } from "../../../lib/audio";
import { formatClock } from "../../../lib/format";
import type { RecordingPlayer } from "./use-recording-player";

/** Peaks are decoded once at this resolution and reduced to the bars that fit. */
const SOURCE_BARS = 160;
const DEFAULT_BARS = 48;
/** A waveform means downloading and decoding the whole track; longer ones draw flat bars. */
const MAX_WAVEFORM_MS = 20 * 60_000;
/** One bar is 2px wide with a 3px gap (the design-system waveform). */
const BAR_PITCH_PX = 5;

const quietLine = "font-description text-sm leading-5 text-semantic-v2-text-description";

export interface Lane {
  role: string;
  label: string;
  /** Playable URLs belonging to this speaker role (e.g. speech + background sound bed). */
  urls: string[];
  durationMs: number | null;
}

/**
 * The tracks that can be played, grouped into one lane per speaker role so an
 * ambient background-sound track never shows up as a duplicate speaker row.
 */
export function playableLanes(tracks: RecordingTrack[], otherLabel: string): Lane[] {
  const lanes: Lane[] = [];
  const byRole = new Map<string, Lane>();
  for (const track of tracks) {
    const url = track.proxy_url ?? track.url;
    if (!url) continue;
    const existing = byRole.get(track.role);
    if (existing) {
      if (!existing.urls.includes(url)) existing.urls.push(url);
      if (track.duration_ms !== null) {
        existing.durationMs =
          existing.durationMs === null
            ? track.duration_ms
            : Math.max(existing.durationMs, track.duration_ms);
      }
      continue;
    }
    const label =
      track.role === "agent"
        ? "Your agent"
        : track.role === "user"
          ? otherLabel
          : track.role === "human"
            ? "You"
            : track.role.charAt(0).toUpperCase() + track.role.slice(1);
    const lane: Lane = { role: track.role, label, urls: [url], durationMs: track.duration_ms };
    byRole.set(track.role, lane);
    lanes.push(lane);
  }
  return lanes;
}

function resample(peaks: number[], count: number): number[] {
  if (peaks.length <= count) return peaks;
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const from = Math.floor((i * peaks.length) / count);
    const to = Math.max(from + 1, Math.floor(((i + 1) * peaks.length) / count));
    let top = 0;
    for (let j = from; j < to; j += 1) top = Math.max(top, peaks[j]);
    out.push(top);
  }
  return out;
}

/** How many waveform bars fit across the lanes; follows the container as it resizes. */
function useBarCount() {
  // Held in state so the measurement starts when the lanes appear (they are
  // not rendered while the recording is still loading).
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [count, setCount] = useState(DEFAULT_BARS);
  useEffect(() => {
    if (!element) return;
    const update = () => {
      const width = element.clientWidth;
      if (width > 0) {
        setCount(Math.max(16, Math.min(SOURCE_BARS, Math.floor((width + 3) / BAR_PITCH_PX))));
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return { ref: setElement, count };
}

const EMPTY_URLS: readonly string[] = [];

function TrackLane({
  lane,
  index,
  bars,
  player,
  measureRef,
}: {
  lane: Lane;
  index: number;
  bars: number;
  player: RecordingPlayer;
  measureRef?: Ref<HTMLDivElement>;
}) {
  const tooLong = lane.durationMs !== null && lane.durationMs > MAX_WAVEFORM_MS;
  const source = useMergedAudioPeaks(tooLong ? EMPTY_URLS : lane.urls, SOURCE_BARS);
  const peaks = useMemo(
    () => (source ? resample(source, bars) : Array.from({ length: bars }, () => 0.14)),
    [source, bars],
  );
  const muted = player.muted[index] ?? false;
  const progress = player.duration > 0 ? player.currentTime / player.duration : 0;
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)_32px] items-center gap-x-2 sm:grid-cols-[88px_minmax(0,1fr)_32px] sm:gap-x-3">
      <span
        title={lane.label}
        className="truncate font-description text-xs leading-4 text-semantic-v2-text-description"
      >
        {lane.label}
      </span>
      <div ref={measureRef} className={cn("flex min-w-0 overflow-hidden", muted && "opacity-40")}>
        <Waveform
          size="32"
          classNames={{ bar: "bg-semantic-v2-text-disabled" }}
          peaks={peaks}
          progress={progress}
          disabled={player.duration <= 0}
          onSeek={(next) => player.seek(next * player.duration)}
          aria-label={`Seek recording, ${lane.label} track`}
          aria-valuetext={`${formatClock(player.currentTime * 1000)} of ${formatClock(player.duration * 1000)}`}
        />
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="32"
            iconOnly
            selected={muted}
            aria-pressed={muted}
            aria-label={`Mute ${lane.label}`}
            onClick={() => player.setMuted(index, !muted)}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{muted ? "Unmute" : "Mute"}</TooltipContent>
      </Tooltip>
    </div>
  );
}

function RecordingSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading recording"
      className="flex flex-col gap-3 rounded-fish-xl border border-semantic-v2-border-light p-4"
    >
      <div className="flex items-center gap-3">
        <Skeleton width={40} height={40} rounded="full" className="shrink-0" />
        <Skeleton width={92} height={14} />
      </div>
      <Skeleton height={32} />
      <Skeleton height={32} />
    </div>
  );
}

export type RecordingState =
  | { kind: "loading" }
  | { kind: "error"; error: unknown }
  | { kind: "empty"; preparing: boolean }
  | { kind: "ready" };

/** The multi-track recording: one transport, one lane per side of the call. */
export function Recording({
  state,
  lanes,
  player,
  onRetry,
  retrying,
}: {
  state: RecordingState;
  lanes: Lane[];
  player: RecordingPlayer;
  onRetry: () => void;
  retrying: boolean;
}) {
  const titleId = useId();
  const { ref, count } = useBarCount();

  let body: ReactNode;
  if (state.kind === "loading") {
    body = <RecordingSkeleton />;
  } else if (state.kind === "error" || (state.kind === "empty" && state.preparing)) {
    const preparing =
      state.kind === "empty" || (state.error instanceof ApiError && state.error.status === 409);
    body = (
      <p role="status" className={cn(quietLine, "flex flex-wrap items-center gap-x-2 gap-y-1")}>
        {preparing
          ? "The recording is still being prepared."
          : "The recording could not be loaded."}
        <Button variant="ghost" size="24" loading={retrying} onClick={onRetry}>
          Retry
        </Button>
      </p>
    );
  } else if (state.kind === "empty" || lanes.length === 0) {
    body = <p className={quietLine}>No recording for this call</p>;
  } else {
    body = (
      <div className="flex flex-col gap-3 rounded-fish-xl border border-semantic-v2-border-light p-4">
        <div className="flex items-center gap-3">
          <AudioButton
            variant="strong"
            size="40"
            playing={player.playing}
            loading={player.playing && player.buffering}
            playLabel="Play recording"
            pauseLabel="Pause recording"
            onClick={player.toggle}
          />
          <p className="font-code text-sm leading-5 tabular-nums text-semantic-v2-text-title">
            {formatClock(player.currentTime * 1000)}
            <span className="text-semantic-v2-text-description">
              {" / "}
              {formatClock(player.duration * 1000)}
            </span>
          </p>
          {player.error ? (
            <p
              role="alert"
              className="ml-auto min-w-0 font-description text-xs leading-4 text-semantic-v2-status-danger-foreground"
            >
              {player.error}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1">
          {lanes.map((lane, index) => (
            <TrackLane
              key={`${lane.role}-${index}`}
              lane={lane}
              index={index}
              bars={count}
              player={player}
              measureRef={index === 0 ? ref : undefined}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <h3 id={titleId} className="font-heading text-head-5 text-semantic-v2-text-title">
        Recording
      </h3>
      {body}
    </section>
  );
}

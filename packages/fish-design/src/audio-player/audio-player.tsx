import { LoaderCircle } from "lucide-react";
import * as React from "react";

import { responsiveAttr, type SlotClasses } from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  audioButtonRecipe,
  type AudioButtonSize,
  type AudioButtonSlot,
  type AudioButtonVariant,
  audioPlayerRecipe,
  type AudioPlayerSlot,
  type AudioPlayerVariant,
  waveformRecipe,
  type WaveformSize,
  type WaveformSlot,
  type WaveformVariant,
} from "./audio-player.recipe";

export type {
  AudioButtonSize,
  AudioButtonSlot,
  AudioButtonVariant,
  AudioPlayerSlot,
  AudioPlayerVariant,
  WaveformSize,
  WaveformSlot,
  WaveformVariant,
};

/** Deterministic 40-bar speech-cadence profile used when caller omits `peaks`. */
export const DEFAULT_WAVEFORM_PEAKS: readonly number[] = [
  0.34, 0.42, 0.38, 0.2, 0.18, 0.24, 0.56, 0.82, 0.64, 0.92, 0.48, 0.3, 0.22,
  0.68, 0.88, 1.0, 0.74, 0.52, 0.36, 0.24, 0.45, 0.78, 0.94, 0.62, 0.4, 0.28,
  0.72, 0.86, 0.58, 0.34, 0.22, 0.6, 0.84, 0.76, 0.48, 0.32, 0.5, 0.66, 0.38,
  0.24,
];

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Formats seconds into `m:ss` (or `h:mm:ss` when an hour or longer) for tabular time displays. */
export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${secs}`;
  }
  return `${minutes}:${secs}`;
}

export interface AudioButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Figma `audio-button` `Type`: `strong` (`action/primary`), `weak` (`action/secondary`) or `overlay` (media thumbnail scrim). */
  variant?: AudioButtonVariant;
  /** Button box in px (`24`–`48`), named size (`xs`–`xl`), breakpoint map or theme preset. */
  size?: FishSize<AudioButtonSize>;
  /** Active playback state (`State=playing`); swaps Play to Pause and sets `aria-pressed`. */
  playing?: boolean;
  /** Buffering or synthesis state (`State=loading`); shows a spinning loader and sets `aria-busy`. */
  loading?: boolean;
  /** Optional `0..1` circular progress ring (`Type=w/ progress`). */
  progress?: number;
  /** Accessible label when idle (default `"Play"`). */
  playLabel?: string;
  /** Accessible label while playing (default `"Pause"`). */
  pauseLabel?: string;
  /** Accessible label while loading (default `"Loading audio"`). */
  loadingLabel?: string;
  classNames?: SlotClasses<AudioButtonSlot>;
  override?: SlotClasses<AudioButtonSlot>;
}

export interface WaveformProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "onChange"
> {
  /** Normalized `0..1` bar amplitudes; falls back to `DEFAULT_WAVEFORM_PEAKS`. */
  peaks?: readonly number[];
  /** Playback progress in `0..1`. */
  progress?: number;
  /** Called with normalized `0..1` progress on pointer click/drag or keyboard arrow/Home/End seek. */
  onSeek?: (progress: number) => void;
  /** Played-bar fill: `default` (`action/primary/background-default`, as in the design's `waveform`), `accent` (`accent/default` coral) or `title` (`text/title`). Unplayed bars use `fill/medium`. */
  variant?: WaveformVariant;
  /** Track height in px (`24`–`48`), named size (`xs`–`xl`), breakpoint map or theme preset. */
  size?: FishSize<WaveformSize>;
  /** Keyboard seek step in `0..1` (default `0.05`). */
  step?: number;
  /** Shimmering loading placeholder state (`state=loading`). */
  loading?: boolean;
  /** Disable pointer and keyboard scrubbing. */
  disabled?: boolean;
  classNames?: SlotClasses<WaveformSlot>;
  override?: SlotClasses<WaveformSlot>;
}

export interface AudioPlayerProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "title"
> {
  /** Figma `Property 2`: `waveform` (48px pill bar, default) or `text-preview` (52px file/card row). */
  variant?: AudioPlayerVariant;
  /** Optional audio URL for progressive `<audio>` playback enhancement. */
  src?: string;
  /** Controlled playback state. */
  playing?: boolean;
  /** Initial playback state when uncontrolled. */
  defaultPlaying?: boolean;
  /** Called when play/pause toggles. */
  onPlayingChange?: (playing: boolean) => void;
  /** Buffering or synthesis state forwarded to `AudioButton` and `Waveform`. */
  loading?: boolean;
  /** Disable playback and scrubbing. */
  disabled?: boolean;
  /** Current playback time in seconds. */
  currentTime?: number;
  /** Total audio duration in seconds. */
  duration?: number;
  /** Explicit `0..1` progress override when not derived from `currentTime / duration`. */
  progress?: number;
  /** Called with normalized `0..1` progress when the user scrubs the waveform. */
  onSeek?: (progress: number) => void;
  /** Normalized `0..1` waveform bar peaks. */
  peaks?: readonly number[];
  /** Played-bar colour variant on the embedded `Waveform`. */
  waveformVariant?: WaveformVariant;
  /** Visual variant of the leading `AudioButton` (defaults to `"weak"`, matching the Figma `Audio` master). */
  buttonVariant?: AudioButtonVariant;
  /** Leading voice name, version tag or file title (`slot-left`). */
  title?: React.ReactNode;
  /** Secondary metadata line shown under `title` in `variant="text-preview"` (Figma `desc`). */
  description?: React.ReactNode;
  /** Optional status or voice `<Badge>` rendered in `slot-left` (`waveform`) or `slot-right` (`text-preview`). */
  badge?: React.ReactNode;
  /** Trailing action controls (such as download or menu buttons) in `slot-right`. */
  actions?: React.ReactNode;
  /** Optional bottom description/transcript slot in `variant="text-preview"` (Figma `description3`). */
  footer?: React.ReactNode;
  /** Show the `tabular-nums` current/total time readout (default `true` in `waveform`). */
  showTime?: boolean;
  /** Accessible play label forwarded to `AudioButton`. */
  playLabel?: string;
  /** Accessible pause label forwarded to `AudioButton`. */
  pauseLabel?: string;
  /** Accessible slider label forwarded to `Waveform`. */
  seekLabel?: string;
  classNames?: SlotClasses<AudioPlayerSlot>;
  override?: SlotClasses<AudioPlayerSlot>;
}

export interface AudioPlayerThemeConfig {
  defaultProps?: Pick<
    AudioPlayerProps,
    | "variant"
    | "waveformVariant"
    | "buttonVariant"
    | "playLabel"
    | "pauseLabel"
    | "seekLabel"
  >;
  classNames?: SlotClasses<AudioPlayerSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    AudioPlayer?: AudioPlayerThemeConfig;
  }
}

const AUDIO_BUTTON_SIZES = Object.keys(audioButtonRecipe.config.variants!.size);
const WAVEFORM_SIZES = Object.keys(waveformRecipe.config.variants!.size);

/** The design's `Icon / Fish / media-play`. */
function MediaPlayIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M20.3749 12.9587C19.9709 14.4807 18.0619 15.5563 14.2436 17.7074C10.5526 19.7869 8.70708 20.8267 7.2198 20.4087C6.60491 20.2359 6.04467 19.9078 5.59284 19.4557C4.5 18.3623 4.5 16.2415 4.5 11.9999C4.5 7.75826 4.5 5.63745 5.59284 4.54404C6.04467 4.09199 6.60491 3.76381 7.2198 3.59102C8.70708 3.17308 10.5526 4.21282 14.2436 6.29233C18.0619 8.44344 19.9709 9.519 20.3749 11.0411C20.5417 11.6694 20.5417 12.3303 20.3749 12.9587Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** The design's `Icon / Fish / media-pause`. */
function MediaPauseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M5 6C5 4.89543 5.89543 4 7 4C8.10457 4 9 4.89543 9 6V18C9 19.1046 8.10457 20 7 20C5.89543 20 5 19.1046 5 18V6Z"
        fill="currentColor"
      />
      <path
        d="M15 6C15 4.89543 15.8954 4 17 4C18.1046 4 19 4.89543 19 6V18C19 19.1046 18.1046 20 17 20C15.8954 20 15 19.1046 15 18V6Z"
        fill="currentColor"
      />
    </svg>
  );
}

const AudioButton = React.forwardRef<HTMLButtonElement, AudioButtonProps>(
  function AudioButton(props, ref) {
    const config = useComponentConfig("AudioPlayer");
    const {
      variant = "strong",
      size: sizeProp,
      playing = false,
      loading = false,
      progress,
      playLabel = config.defaultProps?.playLabel ?? "Play",
      pauseLabel = config.defaultProps?.pauseLabel ?? "Pause",
      loadingLabel = "Loading audio",
      disabled = false,
      className,
      classNames,
      override,
      onClick,
      "aria-label": ariaLabel,
      "aria-pressed": ariaPressed,
      ...rest
    } = props;

    const size = useSizeValue(sizeProp, undefined, "32", AUDIO_BUTTON_SIZES);
    const classes = audioButtonRecipe(
      { variant, size },
      {
        classNames: {
          ...classNames,
          root: [classNames?.root, className].filter(Boolean).join(" "),
        },
        override,
      },
    );

    const resolvedLabel =
      ariaLabel ?? (loading ? loadingLabel : playing ? pauseLabel : playLabel);
    const circumference = 2 * Math.PI * 14;
    const clampedRing = progress != null ? clamp01(progress) : null;

    return (
      <button
        type="button"
        {...rest}
        ref={ref}
        disabled={disabled}
        aria-label={resolvedLabel}
        aria-pressed={ariaPressed ?? playing}
        aria-busy={loading || undefined}
        data-fish-component="AudioButton"
        data-variant={variant}
        data-size={responsiveAttr(size)}
        data-playing={playing || undefined}
        data-loading={loading || undefined}
        className={classes.root}
        onClick={(event) => {
          if (loading || disabled) {
            event.preventDefault();
            return;
          }
          onClick?.(event);
        }}
      >
        {clampedRing != null ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 32 32"
            data-slot="progress-ring"
            className={classes.progressRing}
          >
            <circle
              cx="16"
              cy="16"
              r="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - clampedRing)}
              strokeLinecap="round"
            />
          </svg>
        ) : null}
        <span data-slot="icon" aria-hidden="true" className={classes.icon}>
          {loading ? (
            <LoaderCircle className="animate-spin motion-reduce:animate-none" />
          ) : playing ? (
            <MediaPauseIcon />
          ) : (
            <MediaPlayIcon />
          )}
        </span>
      </button>
    );
  },
);

const Waveform = React.forwardRef<HTMLDivElement, WaveformProps>(
  function Waveform(props, forwardedRef) {
    const config = useComponentConfig("AudioPlayer");
    const {
      peaks = DEFAULT_WAVEFORM_PEAKS,
      progress = 0,
      onSeek,
      variant = config.defaultProps?.waveformVariant ?? "default",
      size: sizeProp,
      step = 0.05,
      loading = false,
      disabled = false,
      className,
      classNames,
      override,
      "aria-label": ariaLabel,
      "aria-valuetext": ariaValueText,
      onKeyDown,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onClick,
      ...rest
    } = props;

    const size = useSizeValue(sizeProp, undefined, "32", WAVEFORM_SIZES);
    const interactive = Boolean(onSeek) && !disabled && !loading;
    const classes = waveformRecipe(
      { variant, size, interactive, loading, disabled },
      {
        classNames: {
          ...classNames,
          root: [classNames?.root, className].filter(Boolean).join(" "),
        },
        override,
      },
    );

    const localRef = React.useRef<HTMLDivElement | null>(null);
    const draggingRef = React.useRef(false);
    const clampedProgress = clamp01(progress);
    const percent = Math.round(clampedProgress * 100);
    const bars = peaks.length > 0 ? peaks : DEFAULT_WAVEFORM_PEAKS;

    const seekFromClientX = (clientX: number) => {
      if (!onSeek || disabled || loading || !localRef.current) return;
      const rect = localRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      onSeek(clamp01((clientX - rect.left) / rect.width));
    };

    return (
      <div
        {...rest}
        ref={(node) => {
          localRef.current = node;
          if (typeof forwardedRef === "function") forwardedRef(node);
          else if (forwardedRef) forwardedRef.current = node;
        }}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel ?? config.defaultProps?.seekLabel ?? "Seek audio"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={ariaValueText ?? `${percent}%`}
        aria-disabled={disabled || undefined}
        aria-busy={loading || undefined}
        data-fish-component="Waveform"
        data-variant={variant}
        data-size={responsiveAttr(size)}
        data-loading={loading || undefined}
        className={classes.root}
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented) return;
          seekFromClientX(event.clientX);
        }}
        onPointerDown={(event) => {
          onPointerDown?.(event);
          if (event.defaultPrevented || !interactive) return;
          draggingRef.current = true;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          seekFromClientX(event.clientX);
        }}
        onPointerMove={(event) => {
          onPointerMove?.(event);
          if (!draggingRef.current) return;
          seekFromClientX(event.clientX);
        }}
        onPointerUp={(event) => {
          onPointerUp?.(event);
          if (!draggingRef.current) return;
          draggingRef.current = false;
          event.currentTarget.releasePointerCapture?.(event.pointerId);
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented || disabled || loading || !onSeek) return;
          if (event.key === "ArrowRight" || event.key === "ArrowUp") {
            event.preventDefault();
            onSeek(clamp01(clampedProgress + step));
          } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
            event.preventDefault();
            onSeek(clamp01(clampedProgress - step));
          } else if (event.key === "Home") {
            event.preventDefault();
            onSeek(0);
          } else if (event.key === "End") {
            event.preventDefault();
            onSeek(1);
          }
        }}
      >
        {bars.map((peak, index) => {
          const heightPct = Math.max(16, Math.round(clamp01(peak) * 100));
          const played =
            !loading &&
            clampedProgress > 0 &&
            (clampedProgress >= 1 || index / bars.length < clampedProgress);
          return (
            <span
              key={index}
              aria-hidden="true"
              data-slot="bar"
              data-played={played ? "true" : undefined}
              className={classes.bar}
              style={{ height: `${heightPct}%` }}
            />
          );
        })}
      </div>
    );
  },
);

const AudioPlayer = React.forwardRef<HTMLDivElement, AudioPlayerProps>(
  function AudioPlayer(props, ref) {
    const config = useComponentConfig("AudioPlayer");
    const {
      variant = config.defaultProps?.variant ?? "waveform",
      src,
      playing: controlledPlaying,
      defaultPlaying = false,
      onPlayingChange,
      loading: controlledLoading,
      disabled = false,
      currentTime: controlledCurrentTime,
      duration: controlledDuration,
      progress: controlledProgress,
      onSeek,
      peaks,
      waveformVariant = config.defaultProps?.waveformVariant ?? "default",
      buttonVariant = config.defaultProps?.buttonVariant ?? "weak",
      title,
      description,
      badge,
      actions,
      footer,
      showTime,
      playLabel = config.defaultProps?.playLabel,
      pauseLabel = config.defaultProps?.pauseLabel,
      seekLabel = config.defaultProps?.seekLabel,
      className,
      classNames,
      override,
      ...rest
    } = props;

    const audioRef = React.useRef<HTMLAudioElement | null>(null);
    const [internalPlaying, setInternalPlaying] =
      React.useState(defaultPlaying);
    const [mediaLoading, setMediaLoading] = React.useState(false);
    const [internalTime, setInternalTime] = React.useState(0);
    const [internalDuration, setInternalDuration] = React.useState(0);
    const [internalProgress, setInternalProgress] = React.useState(0);

    const isPlaying = controlledPlaying ?? internalPlaying;
    const isLoading = controlledLoading ?? mediaLoading;
    const resolvedDuration = controlledDuration ?? internalDuration;
    const resolvedCurrentTime =
      controlledCurrentTime ??
      (controlledProgress != null
        ? clamp01(controlledProgress) * resolvedDuration
        : src
          ? internalTime
          : internalProgress * resolvedDuration);

    const resolvedProgress =
      controlledProgress != null
        ? clamp01(controlledProgress)
        : resolvedDuration > 0
          ? clamp01(resolvedCurrentTime / resolvedDuration)
          : internalProgress;

    React.useEffect(() => {
      const audio = audioRef.current;
      if (!src || !audio || controlledPlaying === undefined) return;
      if (controlledPlaying) {
        void audio.play()?.catch(() => undefined);
      } else {
        audio.pause();
      }
    }, [src, controlledPlaying]);

    const handleTogglePlay = () => {
      if (disabled || isLoading) return;
      const next = !isPlaying;
      if (src && audioRef.current) {
        if (next) {
          void audioRef.current.play()?.catch(() => undefined);
        } else {
          audioRef.current.pause();
        }
      }
      if (controlledPlaying === undefined) setInternalPlaying(next);
      onPlayingChange?.(next);
    };

    const handleSeek = (nextProgress: number) => {
      const clamped = clamp01(nextProgress);
      if (src && audioRef.current && resolvedDuration > 0) {
        audioRef.current.currentTime = clamped * resolvedDuration;
      }
      if (
        controlledProgress === undefined &&
        controlledCurrentTime === undefined
      ) {
        setInternalProgress(clamped);
        if (resolvedDuration > 0) setInternalTime(clamped * resolvedDuration);
      }
      onSeek?.(clamped);
    };

    const classes = audioPlayerRecipe(
      { variant, disabled },
      {
        classNames: {
          ...config.classNames,
          ...classNames,
          root: [config.classNames?.root, classNames?.root, className]
            .filter(Boolean)
            .join(" "),
        },
        override,
      },
    );

    const shouldShowTime = showTime ?? variant === "waveform";
    const timeText = `${formatAudioTime(resolvedCurrentTime)}/${formatAudioTime(resolvedDuration)}`;

    const mediaElement = src ? (
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(event) => {
          const mediaDuration = event.currentTarget.duration;
          if (Number.isFinite(mediaDuration))
            setInternalDuration(mediaDuration);
        }}
        onTimeUpdate={(event) => {
          const time = event.currentTarget.currentTime;
          setInternalTime(time);
          if (event.currentTarget.duration > 0) {
            setInternalProgress(clamp01(time / event.currentTarget.duration));
          }
        }}
        onPlay={() => {
          if (controlledPlaying === undefined) setInternalPlaying(true);
        }}
        onPause={() => {
          if (controlledPlaying === undefined) setInternalPlaying(false);
        }}
        onEnded={() => {
          if (controlledPlaying === undefined) setInternalPlaying(false);
          setInternalProgress(0);
          setInternalTime(0);
          onPlayingChange?.(false);
        }}
        onWaiting={() => setMediaLoading(true)}
        onPlaying={() => setMediaLoading(false)}
        onCanPlay={() => setMediaLoading(false)}
      />
    ) : null;

    if (variant === "text-preview") {
      return (
        <div
          {...rest}
          ref={ref}
          data-fish-component="AudioPlayer"
          data-variant={variant}
          data-playing={isPlaying || undefined}
          className={classes.root}
        >
          {mediaElement}
          <div data-slot="main" className={classes.main}>
            <AudioButton
              data-slot="audio-button"
              variant={buttonVariant}
              size="32"
              playing={isPlaying}
              loading={isLoading}
              disabled={disabled}
              playLabel={playLabel}
              pauseLabel={pauseLabel}
              onClick={handleTogglePlay}
            />
            <div data-slot="slot-left" className={classes.titleGroup}>
              {title != null ? (
                <span data-slot="title" className={classes.title}>
                  {title}
                </span>
              ) : null}
              {description != null || resolvedDuration > 0 ? (
                <span data-slot="description" className={classes.description}>
                  {resolvedDuration > 0 ? (
                    <span className="tabular-nums">
                      {formatAudioTime(resolvedDuration)}
                    </span>
                  ) : null}
                  {resolvedDuration > 0 && description != null ? (
                    <span aria-hidden="true">·</span>
                  ) : null}
                  {description}
                </span>
              ) : null}
            </div>
            {peaks != null ? (
              <Waveform
                data-slot="waveform"
                peaks={peaks}
                progress={resolvedProgress}
                variant={waveformVariant}
                size="24"
                loading={isLoading}
                disabled={disabled}
                aria-label={seekLabel}
                onSeek={handleSeek}
                className={classes.waveform}
              />
            ) : null}
            {shouldShowTime || badge != null || actions != null ? (
              <div data-slot="slot-right" className={classes.slotRight}>
                {shouldShowTime ? (
                  <span data-slot="time" className={classes.time}>
                    {timeText}
                  </span>
                ) : null}
                {badge}
                {actions != null ? (
                  <div data-slot="actions" className={classes.actions}>
                    {actions}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          {footer != null ? (
            <div data-slot="footer" className={classes.footer}>
              {footer}
            </div>
          ) : null}
        </div>
      );
    }

    return (
      <div
        {...rest}
        ref={ref}
        data-fish-component="AudioPlayer"
        data-variant={variant}
        data-playing={isPlaying || undefined}
        className={classes.root}
      >
        {mediaElement}
        <AudioButton
          data-slot="audio-button"
          variant={buttonVariant}
          size="32"
          playing={isPlaying}
          loading={isLoading}
          disabled={disabled}
          playLabel={playLabel}
          pauseLabel={pauseLabel}
          onClick={handleTogglePlay}
        />
        {title != null || badge != null ? (
          <div data-slot="slot-left" className={classes.slotLeft}>
            {title != null ? (
              <span data-slot="title" className="truncate">
                {title}
              </span>
            ) : null}
            {badge}
          </div>
        ) : null}
        <Waveform
          data-slot="waveform"
          peaks={peaks}
          progress={resolvedProgress}
          variant={waveformVariant}
          size="32"
          loading={isLoading}
          disabled={disabled}
          aria-label={seekLabel}
          onSeek={handleSeek}
          className={classes.waveform}
        />
        {shouldShowTime || actions != null ? (
          <div data-slot="slot-right" className={classes.slotRight}>
            {shouldShowTime ? (
              <span data-slot="time" className={classes.time}>
                {timeText}
              </span>
            ) : null}
            {actions != null ? (
              <div data-slot="actions" className={classes.actions}>
                {actions}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  },
);

export {
  AudioButton,
  audioButtonRecipe,
  AudioPlayer,
  audioPlayerRecipe,
  Waveform,
  waveformRecipe,
};

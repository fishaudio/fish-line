import { ChartNoAxesColumn, Check, Heart } from "lucide-react";
import * as React from "react";

import { AudioButton } from "../audio-player/audio-player";
import { Avatar, AvatarFallback, AvatarImage } from "../avatar/avatar";
import { Badge } from "../badge/badge";
import { Skeleton } from "../skeleton/skeleton";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig, useFishTheme } from "../system/theme";
import { voiceCardRecipe, type VoiceCardSlot } from "./voice-card.recipe";

export type { VoiceCardSlot };

function initialsOf(title: React.ReactNode): string {
  if (typeof title !== "string" || !title.trim()) return "V";
  return title
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function isInteractiveTarget(
  target: EventTarget | null,
  root: HTMLElement,
): boolean {
  if (!(target instanceof Element)) return false;
  const interactive = target.closest(
    'button, a, input, select, textarea, [role="button"], [role="slider"]',
  );
  return Boolean(interactive && interactive !== root);
}

export interface VoiceCardProps extends Omit<
  React.HTMLAttributes<HTMLElement>,
  "title" | "onSelect"
> {
  /** Voice model display name (`text/title`). */
  title?: React.ReactNode;
  /** Creator handle rendered beside `title` (`· author`). */
  author?: React.ReactNode;
  /** One-line voice timbre or style summary (`text/description`). */
  description?: React.ReactNode;
  /** Voice avatar image URL. */
  avatarSrc?: string;
  /** Accessible alt text for the voice avatar image. */
  avatarAlt?: string;
  /** Custom fallback content inside the 48px `Avatar` (defaults to initials of `title`). */
  avatarFallback?: React.ReactNode;
  /** Language and timbre tag strings rendered as 16px outline `Badge` pills. */
  tags?: readonly string[];
  /** Custom tag elements rendered inside the tags row. */
  tagsSlot?: React.ReactNode;
  /** Figma `licensed`: show the verified safe-to-use badge on the avatar corner. */
  licensed?: boolean;
  /** Figma `PVC`: show the personal-voice-clone badge beside the title. */
  pvc?: boolean;
  /** Formatted usage/generation metric (e.g. `"181.3K"`). */
  usageCount?: React.ReactNode;
  /** Formatted favourite/like metric (e.g. `"1.3K"`). */
  likeCount?: React.ReactNode;
  /** Trailing usage/clone/bookmark actions revealed on hover, focus-within, playing or selected. */
  actions?: React.ReactNode;
  /** Controlled preview playback state (`state=Playing`). */
  playing?: boolean;
  /** Initial preview playback state when uncontrolled. */
  defaultPlaying?: boolean;
  /** Called when the avatar preview `AudioButton` toggles. */
  onPlayingChange?: (playing: boolean) => void;
  /** Optional progressive `<audio>` URL for voice sample preview. */
  previewSrc?: string;
  /** Buffering state on the avatar preview `AudioButton`. */
  previewLoading?: boolean;
  /** Selected state for speaker-picker grids (`ring-inset border-inputFocus`). */
  selected?: boolean;
  /** Makes the card surface selectable via click or Enter/Space (ignoring clicks on nested buttons). */
  onSelect?: () => void;
  /** Figma `state=Loading`: render skeleton placeholders with `aria-busy="true"`. */
  loading?: boolean;
  /** Accessible play label for the avatar preview button. */
  playLabel?: string;
  /** Accessible pause label for the avatar preview button. */
  pauseLabel?: string;
  classNames?: SlotClasses<VoiceCardSlot>;
  override?: SlotClasses<VoiceCardSlot>;
}

export interface VoiceCardThemeConfig {
  defaultProps?: Pick<VoiceCardProps, "playLabel" | "pauseLabel">;
  classNames?: SlotClasses<VoiceCardSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    VoiceCard?: VoiceCardThemeConfig;
  }
}

const VoiceCard = React.forwardRef<HTMLElement, VoiceCardProps>(
  function VoiceCard(props, ref) {
    const config = useComponentConfig("VoiceCard");
    const isCompact = useFishTheme().density === "compact";
    const avatarSize = isCompact ? "36" : "48";
    const avatarPx = isCompact ? 36 : 48;
    const {
      title,
      author,
      description,
      avatarSrc,
      avatarAlt,
      avatarFallback,
      tags,
      tagsSlot,
      licensed = false,
      pvc = false,
      usageCount,
      likeCount,
      actions,
      playing: controlledPlaying,
      defaultPlaying = false,
      onPlayingChange,
      previewSrc,
      previewLoading = false,
      selected = false,
      onSelect,
      loading = false,
      playLabel = config.defaultProps?.playLabel,
      pauseLabel = config.defaultProps?.pauseLabel,
      className,
      classNames,
      override,
      onClick,
      onKeyDown,
      ...rest
    } = props;

    const audioRef = React.useRef<HTMLAudioElement | null>(null);
    const [internalPlaying, setInternalPlaying] =
      React.useState(defaultPlaying);
    const [mediaLoading, setMediaLoading] = React.useState(false);

    const isPlaying = controlledPlaying ?? internalPlaying;
    const isPreviewLoading = previewLoading || mediaLoading;
    const selectable = Boolean(onSelect) && !loading;

    React.useEffect(() => {
      const audio = audioRef.current;
      if (!previewSrc || !audio || controlledPlaying === undefined) return;
      if (controlledPlaying) {
        void audio.play()?.catch(() => undefined);
      } else {
        audio.pause();
      }
    }, [previewSrc, controlledPlaying]);

    const handleTogglePreview = (
      event: React.MouseEvent<HTMLButtonElement>,
    ) => {
      event.stopPropagation();
      if (loading || isPreviewLoading) return;
      const next = !isPlaying;
      if (previewSrc && audioRef.current) {
        if (next) {
          void audioRef.current.play()?.catch(() => undefined);
        } else {
          audioRef.current.pause();
        }
      }
      if (controlledPlaying === undefined) setInternalPlaying(next);
      onPlayingChange?.(next);
    };

    const classes = voiceCardRecipe(
      {
        playing: isPlaying,
        selected,
        loading,
        selectable,
      },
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

    if (loading) {
      return (
        <article
          {...rest}
          ref={ref}
          aria-busy="true"
          data-fish-component="VoiceCard"
          data-loading="true"
          className={classes.root}
        >
          <Skeleton rounded="full" width={avatarPx} height={avatarPx} />
          <div data-slot="body" className={classes.body}>
            <div className="flex flex-col gap-1.5">
              <Skeleton width="45%" height={16} />
              <Skeleton width="80%" height={14} />
            </div>
            <div className="flex items-center gap-1">
              <Skeleton rounded="full" width={52} height={18} />
              <Skeleton rounded="full" width={48} height={18} />
              <Skeleton rounded="full" width={44} height={18} />
            </div>
            <Skeleton width="35%" height={14} />
          </div>
        </article>
      );
    }

    const titleText = typeof title === "string" ? title : "voice sample";
    const resolvedPlayLabel = playLabel ?? `Preview ${titleText}`;
    const resolvedPauseLabel = pauseLabel ?? `Pause ${titleText}`;
    const hasTags = Boolean(tags?.length) || tagsSlot != null;
    const hasMetrics = usageCount != null || likeCount != null;

    return (
      <article
        {...rest}
        ref={ref}
        tabIndex={selectable ? (rest.tabIndex ?? 0) : rest.tabIndex}
        data-fish-component="VoiceCard"
        data-playing={isPlaying || undefined}
        data-selected={selected || undefined}
        className={classes.root}
        onClick={(event) => {
          onClick?.(event);
          if (
            event.defaultPrevented ||
            !selectable ||
            isInteractiveTarget(event.target, event.currentTarget)
          ) {
            return;
          }
          onSelect?.();
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (
            event.defaultPrevented ||
            !selectable ||
            event.target !== event.currentTarget
          ) {
            return;
          }
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelect?.();
          }
        }}
      >
        {previewSrc ? (
          <audio
            ref={audioRef}
            src={previewSrc}
            preload="none"
            onPlay={() => {
              if (controlledPlaying === undefined) setInternalPlaying(true);
            }}
            onPause={() => {
              if (controlledPlaying === undefined) setInternalPlaying(false);
            }}
            onEnded={() => {
              if (controlledPlaying === undefined) setInternalPlaying(false);
              onPlayingChange?.(false);
            }}
            onWaiting={() => setMediaLoading(true)}
            onPlaying={() => setMediaLoading(false)}
            onCanPlay={() => setMediaLoading(false)}
          />
        ) : null}

        <div data-slot="avatar" className={classes.avatar}>
          <Avatar size={avatarSize}>
            {avatarSrc ? (
              <AvatarImage
                src={avatarSrc}
                alt={avatarAlt ?? (typeof title === "string" ? title : "")}
              />
            ) : null}
            <AvatarFallback>
              {avatarFallback ?? initialsOf(title)}
            </AvatarFallback>
          </Avatar>
          <AudioButton
            size={avatarSize}
            variant="overlay"
            playing={isPlaying}
            loading={isPreviewLoading}
            playLabel={resolvedPlayLabel}
            pauseLabel={resolvedPauseLabel}
            onClick={handleTogglePreview}
            className={classes.playOverlay}
          />
          {licensed ? (
            <span
              data-slot="licensed-badge"
              title="Licensed voice"
              aria-label="Licensed voice"
              className={classes.licensedBadge}
            >
              <Check aria-hidden="true" strokeWidth={3} />
            </span>
          ) : null}
        </div>

        <div data-slot="body" className={classes.body}>
          <div data-slot="header" className={classes.header}>
            <div data-slot="title-row" className={classes.titleRow}>
              <span data-slot="label" className={classes.label}>
                {title}
              </span>
              {pvc ? (
                <Badge size="16" variant="warning" appearance="soft">
                  PVC
                </Badge>
              ) : null}
              {author != null ? (
                <span data-slot="author" className={classes.author}>
                  · {author}
                </span>
              ) : null}
            </div>
            {description != null ? (
              <p data-slot="description" className={classes.description}>
                {description}
              </p>
            ) : null}
          </div>

          {hasTags ? (
            <div data-slot="tags" className={classes.tags}>
              {tags?.map((tag) => (
                <Badge key={tag} size="16" appearance="outline">
                  {tag}
                </Badge>
              ))}
              {tagsSlot}
            </div>
          ) : null}

          {hasMetrics ? (
            <div data-slot="footer" className={classes.footer}>
              <div data-slot="metrics" className={classes.metrics}>
                {usageCount != null ? (
                  <span data-slot="metric-usage" className={classes.metricItem}>
                    <ChartNoAxesColumn aria-hidden="true" />
                    <span>{usageCount}</span>
                  </span>
                ) : null}
                {usageCount != null && likeCount != null ? (
                  <span aria-hidden="true" className={classes.metricDivider} />
                ) : null}
                {likeCount != null ? (
                  <span data-slot="metric-likes" className={classes.metricItem}>
                    <Heart aria-hidden="true" />
                    <span>{likeCount}</span>
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        {actions != null ? (
          <div data-slot="actions" className={classes.actions}>
            {actions}
          </div>
        ) : null}
      </article>
    );
  },
);

export { VoiceCard, voiceCardRecipe };

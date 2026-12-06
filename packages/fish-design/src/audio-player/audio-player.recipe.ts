import { defineRecipe } from "../system/recipe";

/**
 * Recipes for `@fishaudio/design/audio-player`:
 * - `audioButtonRecipe`: the design's `audio-button`
 * - `waveformRecipe`: the design's `waveform`
 * - `audioPlayerRecipe`: the design's `Audio`
 *
 * Every colour resolves to a semantic-v2 token; every radius, type level and
 * duration comes from `@fishaudio/design-tokens/scale`.
 */
const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus";

const audioButtonSizeStyles = {
  "24": { root: "size-control-xs", icon: "size-icon-xs" },
  "32": { root: "size-control-sm", icon: "size-icon-sm" },
  "36": { root: "size-control-md", icon: "size-icon-md" },
  "40": { root: "size-control-lg", icon: "size-icon-lg" },
  "48": { root: "size-control-xl", icon: "size-icon-xl" },
} as const;

export const audioButtonRecipe = defineRecipe({
  slots: {
    root: [
      "relative inline-flex shrink-0 items-center justify-center rounded-full",
      "transition-[background-color,color,opacity,transform] duration-fast ease-snappy motion-reduce:transition-none",
      "disabled:cursor-not-allowed",
      focusRing,
    ].join(" "),
    icon: "flex items-center justify-center [&>svg]:size-full",
    progressRing:
      "pointer-events-none absolute inset-0 size-full -rotate-90 text-semantic-v2-border-inputFocus",
  },
  variants: {
    variant: {
      strong: [
        "bg-semantic-v2-action-primary-background-default text-semantic-v2-action-primary-foreground-default",
        "hover:bg-semantic-v2-action-primary-background-hover",
        "active:bg-semantic-v2-action-primary-background-pressed",
        "disabled:bg-semantic-v2-action-primary-background-disabled disabled:text-semantic-v2-action-primary-foreground-disabled",
      ].join(" "),
      weak: [
        "bg-semantic-v2-action-secondary-background-default text-semantic-v2-action-secondary-foreground-default",
        "hover:bg-semantic-v2-action-secondary-background-hover",
        "active:bg-semantic-v2-action-secondary-background-pressed",
        "disabled:bg-semantic-v2-action-secondary-background-disabled disabled:text-semantic-v2-action-secondary-foreground-disabled",
      ].join(" "),
      overlay: [
        "bg-semantic-v2-utility-overlay text-semantic-v2-utility-white backdrop-blur-xs",
        "hover:opacity-90 active:opacity-80 disabled:opacity-50",
      ].join(" "),
    },
    size: {
      ...audioButtonSizeStyles,
      xs: audioButtonSizeStyles["24"],
      sm: audioButtonSizeStyles["32"],
      md: audioButtonSizeStyles["36"],
      lg: audioButtonSizeStyles["40"],
      xl: audioButtonSizeStyles["48"],
    },
  },
  responsive: ["size"],
  defaultVariants: {
    variant: "strong",
    size: "32",
  },
});

const waveformSizeStyles = {
  "24": { root: "h-control-xs" },
  "32": { root: "h-control-sm" },
  "36": { root: "h-control-md" },
  "40": { root: "h-control-lg" },
  "48": { root: "h-control-xl" },
} as const;

export const waveformRecipe = defineRecipe({
  slots: {
    root: [
      "group/waveform relative flex min-w-0 flex-1 select-none items-center justify-between gap-[3px]",
      "transition-opacity duration-fast ease-snappy motion-reduce:transition-none",
      focusRing,
    ].join(" "),
    bar: [
      "min-h-1 min-w-[2px] max-w-[3px] flex-1 rounded-full bg-semantic-v2-fill-medium",
      "transition-[background-color,height,opacity] duration-fast ease-snappy motion-reduce:transition-none",
    ].join(" "),
  },
  variants: {
    variant: {
      default: {
        bar: "data-[played=true]:bg-semantic-v2-action-primary-background-default",
      },
      accent: {
        bar: "data-[played=true]:bg-semantic-v2-accent-default",
      },
      title: {
        bar: "data-[played=true]:bg-semantic-v2-text-title",
      },
    },
    size: {
      ...waveformSizeStyles,
      xs: waveformSizeStyles["24"],
      sm: waveformSizeStyles["32"],
      md: waveformSizeStyles["36"],
      lg: waveformSizeStyles["40"],
      xl: waveformSizeStyles["48"],
    },
    interactive: {
      true: { root: "cursor-pointer touch-none" },
      false: { root: "cursor-default" },
    },
    loading: {
      true: {
        bar: "animate-pulse bg-semantic-v2-fill-medium motion-reduce:animate-none",
      },
      false: {},
    },
    disabled: {
      true: { root: "pointer-events-none cursor-not-allowed opacity-50" },
      false: {},
    },
  },
  responsive: ["size"],
  defaultVariants: {
    variant: "default",
    size: "32",
    interactive: true,
    loading: false,
    disabled: false,
  },
});

export const audioPlayerRecipe = defineRecipe({
  slots: {
    root: "min-w-0 shadow-[inset_0_0_0_1px_var(--fish-v2-border-border-light)] transition-[background-color,box-shadow] duration-fast ease-snappy motion-reduce:transition-none",
    main: "flex min-h-[52px] w-full min-w-0 items-center gap-3 py-2 pl-3 pr-2",
    slotLeft:
      "flex shrink-0 items-center gap-2 font-description text-body-xs font-bold text-semantic-v2-text-description",
    titleGroup: "flex min-w-0 flex-1 flex-col",
    title:
      "truncate font-body text-body-xs font-medium text-semantic-v2-text-title",
    description:
      "flex items-center gap-2 truncate font-description text-body-micro text-semantic-v2-text-helper",
    waveform: "min-w-0 flex-1",
    slotRight: "flex shrink-0 items-center gap-3",
    time: "shrink-0 font-description text-body-xs tabular-nums text-semantic-v2-text-description",
    actions: "flex shrink-0 items-center gap-1",
    footer:
      "flex items-center gap-3 border-t border-semantic-v2-border-light px-3 py-2 font-description text-body-micro text-semantic-v2-text-description",
  },
  variants: {
    variant: {
      waveform: {
        root: "flex h-control-xl w-full items-center gap-3 rounded-full bg-semantic-v2-fill-weak p-2 [[data-fish-density=compact]_&]:h-control-lg [[data-fish-density=compact]_&]:gap-2.5 [[data-fish-density=compact]_&]:py-1 [[data-fish-density=compact]_&]:pl-1 [[data-fish-density=compact]_&]:pr-3",
      },
      "text-preview": {
        root: "flex w-full flex-col overflow-hidden rounded-fish-xl bg-semantic-v2-elevated-default",
      },
    },
    disabled: {
      true: { root: "opacity-60" },
      false: {},
    },
  },
  defaultVariants: {
    variant: "waveform",
    disabled: false,
  },
});

type AudioButtonVariants = NonNullable<
  (typeof audioButtonRecipe)["config"]["variants"]
>;
export type AudioButtonSlot = (typeof audioButtonRecipe.slots)[number];
export type AudioButtonVariant = keyof AudioButtonVariants["variant"];
export type AudioButtonSize = keyof AudioButtonVariants["size"];

type WaveformVariants = NonNullable<
  (typeof waveformRecipe)["config"]["variants"]
>;
export type WaveformSlot = (typeof waveformRecipe.slots)[number];
export type WaveformVariant = keyof WaveformVariants["variant"];
export type WaveformSize = keyof WaveformVariants["size"];

type AudioPlayerVariants = NonNullable<
  (typeof audioPlayerRecipe)["config"]["variants"]
>;
export type AudioPlayerSlot = (typeof audioPlayerRecipe.slots)[number];
export type AudioPlayerVariant = keyof AudioPlayerVariants["variant"];

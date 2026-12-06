import { defineRecipe } from "../system/recipe";

/**
 * Recipe for `@fishaudio/design/voice-card`, bound to the design's
 * `Voice Model` component. Every colour resolves to a semantic-v2 token;
 * every radius, type level and duration comes from
 * `@fishaudio/design-tokens/scale`.
 */
const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus";

export const voiceCardRecipe = defineRecipe({
  slots: {
    root: [
      "group/voice-card relative flex w-full min-w-0 items-start gap-3 rounded-fish-xl p-3 [[data-fish-density=compact]_&]:gap-2.5 [[data-fish-density=compact]_&]:p-2",
      "transition-[background-color,box-shadow] duration-fast ease-snappy motion-reduce:transition-none",
      "hover:bg-semantic-v2-fill-weak",
      focusRing,
    ].join(" "),
    avatar:
      "relative size-control-xl shrink-0 rounded-full [[data-fish-density=compact]_&]:size-control-md",
    playOverlay: [
      "absolute inset-0 opacity-0 transition-opacity duration-fast ease-snappy motion-reduce:transition-none",
      "group-hover/voice-card:opacity-100 group-focus-within/voice-card:opacity-100 focus-visible:opacity-100",
    ].join(" "),
    licensedBadge: [
      "pointer-events-none absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full [[data-fish-density=compact]_&]:size-3.5",
      "bg-semantic-v2-status-success-hover text-semantic-v2-utility-white ring-1 ring-semantic-v2-background-weak",
      "[&>svg]:size-2.5 [[data-fish-density=compact]_&]:[&>svg]:size-2",
    ].join(" "),
    body: "flex min-w-0 flex-1 flex-col gap-3 [[data-fish-density=compact]_&]:gap-1.5",
    header: "flex min-w-0 flex-col",
    titleRow: "flex min-w-0 items-center gap-1.5",
    label:
      "truncate font-body text-body-xs font-medium text-semantic-v2-text-title",
    author:
      "min-w-0 truncate font-description text-body-micro text-semantic-v2-text-description",
    description:
      "truncate font-description text-body-micro text-semantic-v2-text-description",
    tags: "flex min-w-0 flex-wrap items-center gap-1",
    footer: "flex min-h-4 min-w-0 items-center justify-between gap-3",
    metrics:
      "flex min-w-0 items-center gap-3 font-description text-body-micro tabular-nums text-semantic-v2-text-description",
    metricItem:
      "inline-flex items-center gap-1 [&>svg]:size-3.5 [&>svg]:shrink-0",
    metricDivider: "h-2.5 w-px shrink-0 bg-semantic-v2-border-default",
    actions: [
      "absolute bottom-2.5 right-3 flex items-center gap-1 opacity-0",
      "transition-opacity duration-fast ease-snappy motion-reduce:transition-none",
      "group-hover/voice-card:opacity-100 group-focus-within/voice-card:opacity-100",
    ].join(" "),
  },
  variants: {
    playing: {
      true: {
        root: "bg-semantic-v2-fill-weak",
        playOverlay: "opacity-100",
        actions: "opacity-100",
      },
      false: {},
    },
    selected: {
      true: {
        root: "bg-semantic-v2-fill-weak shadow-[inset_0_0_0_1px_var(--fish-v2-border-input-focus)]",
        actions: "opacity-100",
      },
      false: {},
    },
    loading: {
      true: {
        root: "pointer-events-none bg-semantic-v2-fill-weak",
      },
      false: {},
    },
    selectable: {
      true: {
        root: "cursor-pointer",
      },
      false: {},
    },
  },
  defaultVariants: {
    playing: false,
    selected: false,
    loading: false,
    selectable: false,
  },
});

export type VoiceCardSlot = (typeof voiceCardRecipe.slots)[number];

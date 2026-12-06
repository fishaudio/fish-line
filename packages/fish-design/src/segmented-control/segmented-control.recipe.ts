import { defineRecipe } from "../system/recipe";

/**
 * Segmented Control recipe. Size names are the design's component-set
 * property `Size` of `Segmented`; `distribution` is a product layout variant
 * without a design property. The shell is the design's layout: 2px padding
 * and gap, full radius, and a 0.5px inside stroke drawn as an inset ring so
 * the layout box keeps the designed height. The row's typography lives on
 * the root and every item inherits it; items own state colours and the
 * sliding selected surface. Every colour resolves to a semantic-v2 token.
 */
const segmentedControlSizeStyles = {
  // No design specimen: the 32px shell scaled to the 24px control, 12px icons.
  "24": {
    root: "h-control-xs text-body-micro",
    item: "h-5 min-w-5 px-1.5",
    label: "gap-1 [&_svg]:mx-0 [&_svg]:size-icon-xs",
  },
  "32": {
    root: "h-control-sm text-body-micro",
    item: "h-7 min-w-7 px-2",
    label: "gap-1 [&_svg]:mx-0 [&_svg]:size-4",
  },
  "36": {
    root: "h-control-md text-body-xs",
    item: "h-8 min-w-8 px-3",
    label: "gap-1 [&_svg]:mx-0 [&_svg]:size-4",
  },
  "40": {
    root: "h-control-lg text-body-xs",
    item: "h-9 min-w-9 px-3",
    label: "gap-2 [&_svg]:mx-0 [&_svg]:size-4",
  },
  "48": {
    root: "h-control-xl text-body-md",
    item: "h-11 min-w-11 px-4",
    label: "gap-2 [&_svg]:mx-0.5 [&_svg]:size-4",
  },
} as const;

export const segmentedControlRecipe = defineRecipe({
  slots: {
    root: [
      "isolate inline-flex items-center gap-0.5 rounded-full p-0.5",
      "bg-semantic-v2-fill-weak ring-[0.5px] ring-inset ring-semantic-v2-border-light",
      "font-body font-medium",
    ].join(" "),
    item: [
      "relative inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full",
      "text-semantic-v2-text-description transition-colors duration-fast ease-enter motion-reduce:transition-none",
      "hover:text-semantic-v2-text-title data-[state=checked]:text-semantic-v2-text-title data-[state=active]:text-semantic-v2-text-title",
      "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-semantic-v2-border-inputFocus",
      "disabled:cursor-not-allowed disabled:text-semantic-v2-text-disabled disabled:hover:text-semantic-v2-text-disabled data-[state=checked]:disabled:text-semantic-v2-text-disabled data-[state=active]:disabled:text-semantic-v2-text-disabled",
    ].join(" "),
    indicator:
      "pointer-events-none absolute inset-0 -z-10 rounded-full bg-semantic-v2-segmented-indicator shadow-semantic-v2-default",
    label:
      "relative z-raised inline-flex min-w-0 items-center justify-center [text-box:trim-both_cap_alphabetic] [&_svg]:shrink-0",
  },
  variants: {
    size: {
      ...segmentedControlSizeStyles,
      xs: segmentedControlSizeStyles["24"],
      sm: segmentedControlSizeStyles["32"],
      md: segmentedControlSizeStyles["36"],
      lg: segmentedControlSizeStyles["40"],
      xl: segmentedControlSizeStyles["48"],
    },
    distribution: {
      content: { root: "w-fit", item: "" },
      equal: { root: "flex w-full", item: "flex-1" },
    },
  },
  responsive: ["size"],
  defaultVariants: {
    size: "40",
    distribution: "content",
  },
});

type SegmentedControlVariants = NonNullable<
  (typeof segmentedControlRecipe)["config"]["variants"]
>;
export type SegmentedControlSlot =
  (typeof segmentedControlRecipe.slots)[number];
export type SegmentedControlSize = keyof SegmentedControlVariants["size"];
export type SegmentedControlDistribution =
  keyof SegmentedControlVariants["distribution"];

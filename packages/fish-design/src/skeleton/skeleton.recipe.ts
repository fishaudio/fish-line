import { defineRecipe } from "../system/recipe";

/**
 * Skeleton recipe. The design library has no Skeleton component set; the
 * block follows the library's `loading Animation`: a band of `fill/default`
 * fading in from `elevated/default-0` and out to `elevated/strong-0` sweeps
 * across a block with an 8px radius. The resting fill is `fill/weak`, the
 * fill of the product's loading placeholders. `rounded` names the measured
 * radius in px, as sizes do elsewhere; the default is the 8px of the loading
 * block. Every colour is a semantic-v2 token.
 */
export const skeletonRecipe = defineRecipe({
  slots: {
    root: "relative h-4 w-full overflow-hidden bg-semantic-v2-fill-weak",
    shimmer:
      "pointer-events-none absolute inset-0 -translate-x-full animate-skeleton-shimmer bg-gradient-to-r from-semantic-v2-elevated-default-0 via-semantic-v2-fill-default to-semantic-v2-elevated-strong-0 motion-reduce:hidden",
  },
  variants: {
    rounded: {
      none: "rounded-none",
      "4": "rounded-fish-xs",
      "8": "rounded-fish-md",
      "12": "rounded-fish-lg",
      "16": "rounded-fish-xl",
      full: "rounded-full",
    },
  },
  defaultVariants: {
    rounded: "8",
  },
});

/** A column of text lines; the lines are Skeletons and take the Skeleton theme. */
export const skeletonGroupRecipe = defineRecipe({
  slots: {
    root: "flex flex-col",
    line: "",
  },
  variants: {
    spacing: {
      sm: "gap-1",
      md: "gap-2",
      lg: "gap-4",
    },
  },
  defaultVariants: {
    spacing: "md",
  },
});

type SkeletonVariants = NonNullable<
  (typeof skeletonRecipe)["config"]["variants"]
>;
export type SkeletonSlot = (typeof skeletonRecipe.slots)[number];
export type SkeletonRounded = keyof SkeletonVariants["rounded"];

type SkeletonGroupVariants = NonNullable<
  (typeof skeletonGroupRecipe)["config"]["variants"]
>;
export type SkeletonGroupSlot = (typeof skeletonGroupRecipe.slots)[number];
export type SkeletonGroupSpacing = keyof SkeletonGroupVariants["spacing"];

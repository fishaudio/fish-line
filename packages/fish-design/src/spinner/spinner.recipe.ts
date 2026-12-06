import { defineRecipe } from "../system/recipe";

/**
 * Spinner recipe. The glyph is the design's icon component `Icon / lucide /
 * loader-circle`; the library has no Spinner set, so the size scale is the
 * product's measured scale (12 / 14 / 16 / 20 / 24, the icon master and its
 * Upload instance being 24 and the audio-button instance 16) and the tones
 * are the text roles standalone loaders use. The arc is stroked with
 * `currentColor`, so `inherit` adds no colour; every other colour resolves
 * to a semantic-v2 token.
 */
const spinnerSizeStyles = {
  "12": "size-3",
  "14": "size-3.5",
  "16": "size-4",
  "20": "size-5",
  "24": "size-6",
} as const;

export const spinnerRecipe = defineRecipe({
  slots: {
    root: "animate-spin motion-reduce:animate-none",
    arc: "",
  },
  variants: {
    size: {
      ...spinnerSizeStyles,
      xs: spinnerSizeStyles["12"],
      sm: spinnerSizeStyles["14"],
      md: spinnerSizeStyles["16"],
      lg: spinnerSizeStyles["20"],
      xl: spinnerSizeStyles["24"],
    },
    tone: {
      inherit: "",
      description: "text-semantic-v2-text-description",
      helper: "text-semantic-v2-text-helper",
    },
  },
  responsive: ["size"],
  defaultVariants: {
    size: "16",
    tone: "inherit",
  },
});

type SpinnerVariants = NonNullable<
  (typeof spinnerRecipe)["config"]["variants"]
>;
export type SpinnerSlot = (typeof spinnerRecipe.slots)[number];
export type SpinnerSize = keyof SpinnerVariants["size"];
export type SpinnerRecipeTone = keyof SpinnerVariants["tone"];

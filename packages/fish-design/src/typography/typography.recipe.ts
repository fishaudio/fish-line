import { defineRecipe } from "../system/recipe";

/**
 * Heading recipe: pairs `font-heading` (Onest) with the Web component library's
 * Display and Head scale tokens and Semantic V2 text/status tones.
 */
export const headingRecipe = defineRecipe({
  slots: {
    root: "font-heading tracking-normal",
  },
  variants: {
    size: {
      "display-1": "text-display-1",
      "display-2": "text-display-2",
      "display-3": "text-display-3",
      "head-1": "text-head-1",
      "head-2": "text-head-2",
      "head-3": "text-head-3",
      "head-4": "text-head-4",
      "head-5": "text-head-5",
    },
    tone: {
      title: "text-semantic-v2-text-title",
      subtitle: "text-semantic-v2-text-subtitle",
      description: "text-semantic-v2-text-description",
      danger: "text-semantic-v2-status-danger-default",
      accent: "text-semantic-v2-accent-default",
    },
    truncate: {
      false: "",
      true: "truncate",
    },
  },
  defaultVariants: {
    size: "head-2",
    tone: "title",
    truncate: false,
  },
  responsive: ["size"],
});

/**
 * Text recipe: maps `body` (Onest), `description` (Lato) and `code` (Geist Mono)
 * across the 16/24, 14/20 and 12/16 body scale. Lato `description` +
 * `medium` resolves to `font-bold` (700).
 */
export const textRecipe = defineRecipe({
  slots: {
    root: "tracking-normal",
  },
  variants: {
    variant: {
      body: "font-body",
      description: "font-description",
      code: "font-code",
    },
    size: {
      lg: "text-body-lg",
      md: "text-body-md",
      sm: "text-body-xs",
      xs: "text-body-micro",
    },
    weight: {
      regular: "font-normal",
      medium: "font-medium",
      bold: "font-bold",
    },
    tone: {
      title: "text-semantic-v2-text-title",
      body: "text-semantic-v2-text-body",
      subtitle: "text-semantic-v2-text-subtitle",
      description: "text-semantic-v2-text-description",
      helper: "text-semantic-v2-text-helper",
      disabled: "text-semantic-v2-text-disabled",
      accent: "text-semantic-v2-accent-default",
      danger: "text-semantic-v2-status-danger-default",
      success: "text-semantic-v2-status-success-default",
      warning: "text-semantic-v2-status-warning-default",
      info: "text-semantic-v2-status-info-default",
    },
    truncate: {
      false: "",
      true: "truncate",
    },
    tabular: {
      false: "",
      true: "tabular-nums",
    },
    block: {
      false: "",
      true: "block",
    },
  },
  compoundVariants: [
    {
      variant: "description",
      weight: "medium",
      class: "font-bold",
    },
  ],
  defaultVariants: {
    variant: "body",
    size: "sm",
    weight: "regular",
    tone: "body",
    truncate: false,
    tabular: false,
    block: false,
  },
  responsive: ["size"],
});

/**
 * InlineCode recipe: inline code token span on `fill/weak` with a hairline
 * `border-light` stroke in Geist Mono 12/16.
 */
export const inlineCodeRecipe = defineRecipe({
  slots: {
    root: "font-code text-body-micro rounded-fish-xs border-hairline border-semantic-v2-border-light bg-semantic-v2-fill-weak px-1.5 py-0.5 text-semantic-v2-text-title",
  },
});

type HeadingVariants = NonNullable<
  (typeof headingRecipe)["config"]["variants"]
>;
export type HeadingSlot = (typeof headingRecipe.slots)[number];
export type HeadingSize = keyof HeadingVariants["size"];
export type HeadingTone = keyof HeadingVariants["tone"];

type TextVariants = NonNullable<(typeof textRecipe)["config"]["variants"]>;
export type TextSlot = (typeof textRecipe.slots)[number];
export type TextVariant = keyof TextVariants["variant"];
export type TextSize = keyof TextVariants["size"];
export type TextWeight = keyof TextVariants["weight"];
export type TextTone = keyof TextVariants["tone"];

export type InlineCodeSlot = (typeof inlineCodeRecipe.slots)[number];

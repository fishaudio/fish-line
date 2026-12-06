import { defineRecipe } from "../system/recipe";

/**
 * Badge recipe. Variant, appearance and size names are the design's
 * component-set properties of `Tag / Basic`: Type, Theme (outlined outline,
 * tinted soft, filled solid) and Size. The set has no State property: a
 * badge is a static label. Every colour resolves to a semantic-v2 token.
 */
const badgeSizeStyles = {
  // 14 and 28 have no design specimen.
  "14": {
    root: "h-3.5 gap-0.5 px-1 py-0 text-body-micro font-normal",
    icon: "size-2.5",
    close: "size-2.5",
  },
  "16": {
    root: "h-4 gap-0.5 px-1 py-px text-body-micro font-normal",
    icon: "size-2.5",
    close: "size-2.5",
  },
  "20": {
    root: "h-5 gap-1 px-2 py-px text-body-micro font-medium",
    icon: "size-3",
    close: "size-3",
  },
  "24": {
    root: "h-6 gap-1 px-2 py-px text-body-xs font-medium",
    icon: "size-3.5",
    close: "size-3.5",
  },
  "28": {
    root: "h-7 gap-1 px-2.5 py-px text-body-xs font-medium",
    icon: "size-4",
    close: "size-4",
  },
} as const;

export const badgeRecipe = defineRecipe({
  slots: {
    root: [
      "inline-flex shrink-0 items-center whitespace-nowrap",
      "rounded-full border border-transparent font-body",
    ].join(" "),
    icon: "flex shrink-0 items-center justify-center [&>svg]:size-full",
    close: [
      "flex shrink-0 cursor-pointer items-center justify-center rounded-full",
      "hover:opacity-70 active:opacity-50",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus",
      "[&>svg]:size-full",
    ].join(" "),
  },
  variants: {
    variant: {
      default: "",
      success: "",
      warning: "",
      error: "",
      info: "",
    },
    appearance: {
      outline: "bg-transparent",
      soft: "",
      solid: "",
    },
    size: {
      ...badgeSizeStyles,
      xs: badgeSizeStyles["14"],
      sm: badgeSizeStyles["16"],
      md: badgeSizeStyles["20"],
      lg: badgeSizeStyles["24"],
      xl: badgeSizeStyles["28"],
    },
  },
  compoundVariants: [
    {
      variant: "default",
      appearance: "outline",
      class:
        "border-semantic-v2-border-light text-semantic-v2-text-description",
    },
    {
      variant: "default",
      appearance: "soft",
      class: "bg-semantic-v2-fill-default text-semantic-v2-text-description",
    },
    {
      variant: "default",
      appearance: "solid",
      class:
        "bg-semantic-v2-action-primary-background-default text-semantic-v2-action-primary-foreground-default",
    },
    {
      variant: "success",
      appearance: "outline",
      class:
        "border-semantic-v2-status-success-border text-semantic-v2-status-success-foreground",
    },
    {
      variant: "success",
      appearance: "soft",
      class:
        "bg-semantic-v2-status-success-background text-semantic-v2-status-success-foreground",
    },
    {
      variant: "success",
      appearance: "solid",
      class:
        "bg-semantic-v2-status-success-default text-semantic-v2-action-primary-foreground-default",
    },
    {
      variant: "warning",
      appearance: "outline",
      class:
        "border-semantic-v2-status-warning-border text-semantic-v2-status-warning-foreground",
    },
    {
      variant: "warning",
      appearance: "soft",
      class:
        "bg-semantic-v2-status-warning-background text-semantic-v2-status-warning-foreground",
    },
    {
      variant: "warning",
      appearance: "solid",
      class:
        "bg-semantic-v2-status-warning-default text-semantic-v2-action-primary-foreground-default",
    },
    {
      variant: "error",
      appearance: "outline",
      class:
        "border-semantic-v2-status-danger-border text-semantic-v2-status-danger-foreground",
    },
    {
      variant: "error",
      appearance: "soft",
      class:
        "bg-semantic-v2-status-danger-background text-semantic-v2-status-danger-foreground",
    },
    {
      variant: "error",
      appearance: "solid",
      class:
        "bg-semantic-v2-status-danger-default text-semantic-v2-action-primary-foreground-default",
    },
    {
      variant: "info",
      appearance: "outline",
      class:
        "border-semantic-v2-status-info-border text-semantic-v2-status-info-foreground",
    },
    {
      variant: "info",
      appearance: "soft",
      class:
        "bg-semantic-v2-status-info-background text-semantic-v2-status-info-foreground",
    },
    {
      variant: "info",
      appearance: "solid",
      class:
        "bg-semantic-v2-status-info-default text-semantic-v2-action-primary-foreground-default",
    },
  ],
  responsive: ["size"],
  defaultVariants: {
    variant: "default",
    appearance: "solid",
    size: "20",
  },
});

type BadgeVariants = NonNullable<(typeof badgeRecipe)["config"]["variants"]>;
export type BadgeSlot = (typeof badgeRecipe.slots)[number];
export type BadgeRecipeVariant = keyof BadgeVariants["variant"];
export type BadgeAppearance = keyof BadgeVariants["appearance"];
export type BadgeSize = keyof BadgeVariants["size"];

import { defineRecipe } from "../system/recipe";

/**
 * Alert recipe. Variant names are the design's component-set properties of
 * `Alert`: Type and Banner. The set has no State property: an alert is a
 * static notice whose nested controls own their own states. The anatomy is
 * the design's row: a 20px icon frame, an 8px gap and the copy column inside
 * 12px / 8px padding. The card's 1px inside stroke is an inset ring so the
 * padding stays the layout input. Every colour resolves to a semantic-v2
 * token.
 */
export const alertRecipe = defineRecipe({
  slots: {
    root: [
      "flex w-full min-w-0 items-start gap-2 break-words px-3 py-2",
      "font-description text-body-xs",
    ].join(" "),
    icon: "flex size-5 shrink-0 items-center justify-center [&>svg]:size-4",
    content: "flex min-w-0 flex-1 flex-col",
    title:
      "min-w-0 font-body text-body-xs font-medium tracking-normal [font-feature-settings:'liga'_0]",
    description:
      "flex min-h-5 min-w-0 flex-col items-start justify-center font-description text-body-xs font-normal text-semantic-v2-text-body [overflow-wrap:anywhere] [&_p]:leading-5",
  },
  variants: {
    variant: {
      default: {
        root: "bg-semantic-v2-elevated-strong text-semantic-v2-text-title ring-semantic-v2-border-light",
        icon: "text-semantic-v2-accent-default",
      },
      info: {
        root: "bg-semantic-v2-status-info-background text-semantic-v2-status-info-foreground ring-semantic-v2-status-info-border",
        icon: "text-semantic-v2-status-info-default",
      },
      success: {
        root: "bg-semantic-v2-status-success-background text-semantic-v2-status-success-foreground ring-semantic-v2-status-success-border",
        icon: "text-semantic-v2-status-success-default",
      },
      warning: {
        root: "bg-semantic-v2-status-warning-background text-semantic-v2-status-warning-foreground ring-semantic-v2-status-warning-border",
        icon: "text-semantic-v2-status-warning-default",
      },
      error: {
        root: "bg-semantic-v2-status-danger-background text-semantic-v2-status-danger-foreground ring-semantic-v2-status-danger-border",
        icon: "text-semantic-v2-status-danger-default",
      },
    },
    banner: {
      false: "rounded-fish-lg ring-1 ring-inset",
      true: "rounded-none",
    },
  },
  defaultVariants: {
    variant: "default",
    banner: false,
  },
});

type AlertVariants = NonNullable<(typeof alertRecipe)["config"]["variants"]>;
export type AlertSlot = (typeof alertRecipe.slots)[number];
export type AlertRecipeVariant = keyof AlertVariants["variant"];

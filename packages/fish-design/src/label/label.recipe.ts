import { defineRecipe } from "../system/recipe";

/**
 * Label recipe. Size names are the design's component-set property `Size` of
 * `.Field-label`; the boolean `*`, `Info` and `Option` properties are the
 * `required`, `info` and `annotation` slots. The set has no State property;
 * `peer-disabled` is a repository extension. `large` (16/24) is the label of
 * a 48px field; the component set has no such size yet. Every colour
 * resolves to a semantic-v2 token.
 */
const labelSizeStyles = {
  default: "text-body-xs",
  small: "text-body-micro",
  large: "text-body-md",
} as const;

export const labelRecipe = defineRecipe({
  slots: {
    root: [
      "relative inline-flex items-center gap-2 font-body font-normal text-semantic-v2-text-title",
      "peer-disabled:cursor-not-allowed peer-disabled:text-semantic-v2-text-disabled",
    ].join(" "),
    required:
      "absolute -left-3 top-1/2 size-2 -translate-y-1/2 text-semantic-v2-status-danger-default [&>svg]:size-full",
    label: "inline-flex min-w-0 items-center gap-1",
    info: "flex size-3.5 shrink-0 items-center justify-center text-semantic-v2-text-helper [&>svg]:size-full",
    annotation:
      "min-w-0 flex-1 font-description text-body-micro font-normal text-semantic-v2-text-helper",
  },
  variants: {
    size: {
      ...labelSizeStyles,
      md: labelSizeStyles["default"],
      sm: labelSizeStyles["small"],
      lg: labelSizeStyles["large"],
      // 12px is the smallest type level; xl is 18/26.
      xs: labelSizeStyles["small"],
      xl: "text-head-4",
    },
  },
  responsive: ["size"],
  defaultVariants: {
    size: "default",
  },
});

type LabelVariants = NonNullable<(typeof labelRecipe)["config"]["variants"]>;
export type LabelSlot = (typeof labelRecipe.slots)[number];
export type LabelSize = keyof LabelVariants["size"];

import { defineRecipe } from "../system/recipe";

/**
 * Separator recipe. The design library draws dividers as a 1px line in
 * `border/divider`; a line that replaces a legacy border inside a surface
 * uses `border/border-light` (`tone="light"`). `flexItem` follows MUI's
 * Divider: a vertical line in a flex row stretches to the row's height.
 */
export const separatorRecipe = defineRecipe({
  slots: { root: "shrink-0 border-0" },
  variants: {
    orientation: {
      horizontal: "h-px w-full",
      vertical: "h-full w-px",
    },
    tone: {
      default: "bg-semantic-v2-border-divider",
      light: "bg-semantic-v2-border-light",
    },
    flexItem: { true: "h-auto self-stretch", false: "" },
  },
  defaultVariants: {
    orientation: "horizontal",
    tone: "default",
    flexItem: false,
  },
});

type SeparatorVariants = NonNullable<
  (typeof separatorRecipe)["config"]["variants"]
>;
export type SeparatorSlot = (typeof separatorRecipe.slots)[number];
export type SeparatorOrientation = keyof SeparatorVariants["orientation"];
export type SeparatorTone = keyof SeparatorVariants["tone"];

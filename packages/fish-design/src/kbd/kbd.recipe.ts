import { defineRecipe } from "../system/recipe";

/**
 * Kbd recipe: keycap indicator built on Geist Mono 12/16 (`font-code text-body-micro`)
 * and Semantic V2 fill, border and elevated tokens.
 */
export const kbdRecipe = defineRecipe({
  slots: {
    root: "inline-flex select-none items-center justify-center whitespace-nowrap font-code text-body-micro font-medium text-semantic-v2-text-title",
  },
  variants: {
    size: {
      sm: "h-5 min-w-5 rounded-fish-xs px-1",
      md: "h-control-xs min-w-6 rounded-fish-sm px-1.5",
    },
    variant: {
      subtle:
        "border-hairline border-semantic-v2-border-light bg-semantic-v2-fill-weak",
      outline: "border border-semantic-v2-border-default bg-transparent",
      elevated:
        "border-hairline border-semantic-v2-border-default bg-semantic-v2-elevated-default shadow-semantic-v2-default",
    },
  },
  defaultVariants: {
    size: "md",
    variant: "subtle",
  },
  responsive: ["size"],
});

export const kbdGroupRecipe = defineRecipe({
  slots: {
    root: "inline-flex items-center gap-1",
    separator: "font-code text-body-micro text-semantic-v2-text-helper",
  },
});

type KbdVariants = NonNullable<(typeof kbdRecipe)["config"]["variants"]>;
export type KbdSlot = (typeof kbdRecipe.slots)[number];
export type KbdSize = keyof KbdVariants["size"];
export type KbdVariant = keyof KbdVariants["variant"];
export type KbdGroupSlot = (typeof kbdGroupRecipe.slots)[number];

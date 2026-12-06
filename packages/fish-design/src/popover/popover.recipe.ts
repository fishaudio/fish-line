import { defineRecipe } from "../system/recipe";

/**
 * Popover recipe. The design's `Popover` component is a single shell with
 * one `slot`: a 320px `elevated/strong` surface with a 0.5px inside
 * `border/border-light` stroke, 16px radius, 12px padding and the popover
 * shadow. It has no variant, state or size property; the colours resolve to
 * semantic-v2 tokens. The inside stroke is an inset ring so the box stays
 * exactly as tall as its padded content. HoverCard shares this surface (the
 * design has no HoverCard component).
 *
 * `variant` carries the design's shell as `default`; apps register padding
 * variants for compositions that fill the shell with their own panel.
 * `elevation="none"` is the product extension for a transparent positioning
 * wrapper whose inner panel owns the shell.
 */

/** Named class groups: the recipe composes them, compositions may reuse them. */
export const popoverClasses = {
  /** Shell surface: `elevated/strong`, 0.5px inside `border/border-light`, 16px radius, popover shadow. */
  shell:
    "rounded-fish-xl bg-semantic-v2-elevated-strong text-semantic-v2-text-title shadow-semantic-v2-popover ring-[0.5px] ring-inset ring-semantic-v2-border-light",
  /** Open/close motion; `fill-mode-forwards` keeps the exit frame when an unmount is deferred by a route change. */
  motion:
    "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:fill-mode-forwards",
} as const;

export const popoverRecipe = defineRecipe({
  slots: {
    content: [
      "z-popup w-80 outline-none",
      popoverClasses.shell,
      popoverClasses.motion,
    ].join(" "),
  },
  variants: {
    // The design shell's 12px padding; registered variants replace it.
    variant: {
      default: "p-3",
    },
    elevation: {
      popover: "",
      none: "bg-transparent p-0 shadow-none ring-0",
    },
  },
  defaultVariants: {
    variant: "default",
    elevation: "popover",
  },
});

type PopoverVariants = NonNullable<
  (typeof popoverRecipe)["config"]["variants"]
>;
export type PopoverSlot = (typeof popoverRecipe.slots)[number];
export type PopoverRecipeVariant = keyof PopoverVariants["variant"];
export type PopoverElevation = keyof PopoverVariants["elevation"];

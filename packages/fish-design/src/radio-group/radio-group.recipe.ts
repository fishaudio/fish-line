import { defineRecipe } from "../system/recipe";

/**
 * Radio Group recipe. The design's `Radio` set has no Type or Size property:
 * `Checked` (checked) is Radix `data-state`, `Disabled` is `disabled`. Each
 * variant is a row (control, 8px gap, Onest 14/20 label), so an item is the
 * row and the 16px circle is the `control` slot; the group is the related
 * `Radio-group` component, a column by default and the design's row (16px
 * gap, 6px vertical padding) when horizontal. The checked circle is the
 * design's 5px inside stroke with a transparent centre, not a filled disc.
 * Every colour resolves to a semantic-v2 token, and the colours are shared
 * with Checkbox. Hover, pressed and focus-visible are the product extension
 * the design does not define.
 */
export const radioGroupRecipe = defineRecipe({
  slots: {
    root: "flex",
    item: [
      "inline-flex cursor-pointer items-center gap-2",
      "font-body text-body-xs font-normal text-semantic-v2-text-body",
      "data-[disabled]:cursor-not-allowed data-[disabled]:text-semantic-v2-text-disabled",
      "has-[:disabled]:cursor-not-allowed has-[:disabled]:text-semantic-v2-text-disabled",
    ].join(" "),
    control: [
      "peer aspect-square size-4 shrink-0 cursor-pointer rounded-full",
      "border border-semantic-v2-border-default bg-transparent",
      "transition-[border-color,border-width] duration-fast ease-enter motion-reduce:transition-none",
      "hover:border-semantic-v2-border-inputHover",
      "active:border-semantic-v2-border-inputFocus",
      "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-semantic-v2-border-inputFocus",
      "data-[state=checked]:border-[5px] data-[state=checked]:border-semantic-v2-action-primary-background-default data-[state=checked]:hover:border-semantic-v2-action-primary-background-hover data-[state=checked]:active:border-semantic-v2-action-primary-background-pressed",
      "disabled:cursor-not-allowed disabled:border-semantic-v2-border-default disabled:hover:border-semantic-v2-border-default disabled:active:border-semantic-v2-border-default",
      "data-[state=checked]:disabled:border-semantic-v2-fill-strong data-[state=checked]:disabled:hover:border-semantic-v2-fill-strong data-[state=checked]:disabled:active:border-semantic-v2-fill-strong",
    ].join(" "),
    label:
      "min-w-0 peer-disabled:cursor-not-allowed peer-disabled:text-semantic-v2-text-disabled",
  },
  variants: {
    orientation: {
      vertical: { root: "flex-col gap-2" },
      horizontal: { root: "flex-row items-center gap-4 py-1.5" },
    },
  },
  defaultVariants: {
    orientation: "vertical",
  },
});

type RadioGroupVariants = NonNullable<
  (typeof radioGroupRecipe)["config"]["variants"]
>;
export type RadioGroupSlot = (typeof radioGroupRecipe.slots)[number];
export type RadioGroupOrientation = keyof RadioGroupVariants["orientation"];

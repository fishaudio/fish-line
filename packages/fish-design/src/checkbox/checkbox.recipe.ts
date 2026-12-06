import { defineRecipe } from "../system/recipe";

/**
 * Checkbox recipe. The design's `Checkbox` set has no Type or Size property:
 * `Checked` (checked) and `Indeterminate` (indeterminate) are Radix
 * `data-state`, `Disabled` is `disabled`. Each variant is a row (control, 8px
 * gap, Onest 14/20 label), so the root is the row and the 16px box is the
 * `control` slot. Every colour resolves to a semantic-v2 token. Hover,
 * pressed and focus-visible are the product extension the design does not
 * define.
 */
export const checkboxRecipe = defineRecipe({
  slots: {
    root: [
      "inline-flex cursor-pointer items-center gap-2",
      "font-body text-body-xs font-normal text-semantic-v2-text-body",
      "data-[disabled]:cursor-not-allowed data-[disabled]:text-semantic-v2-text-disabled",
    ].join(" "),
    control: [
      "peer inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-fish-xs",
      "border border-semantic-v2-border-default bg-transparent text-semantic-v2-elevated-default",
      "transition-colors duration-fast ease-enter motion-reduce:transition-none",
      "hover:border-semantic-v2-border-inputHover hover:bg-semantic-v2-fill-weak",
      "active:border-semantic-v2-border-inputFocus active:bg-semantic-v2-fill-default",
      "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-semantic-v2-border-inputFocus",
      "data-[state=checked]:border-transparent data-[state=checked]:bg-semantic-v2-action-primary-background-default data-[state=checked]:hover:bg-semantic-v2-action-primary-background-hover data-[state=checked]:active:bg-semantic-v2-action-primary-background-pressed",
      "data-[state=indeterminate]:border-transparent data-[state=indeterminate]:bg-semantic-v2-action-primary-background-default data-[state=indeterminate]:hover:bg-semantic-v2-action-primary-background-hover data-[state=indeterminate]:active:bg-semantic-v2-action-primary-background-pressed",
      "disabled:cursor-not-allowed disabled:border-semantic-v2-border-default disabled:bg-transparent",
      "data-[state=checked]:disabled:border-transparent data-[state=checked]:disabled:bg-semantic-v2-fill-strong data-[state=checked]:disabled:text-semantic-v2-text-helper",
      "data-[state=indeterminate]:disabled:border-transparent data-[state=indeterminate]:disabled:bg-semantic-v2-fill-strong data-[state=indeterminate]:disabled:text-semantic-v2-text-helper",
    ].join(" "),
    indicator: [
      "flex size-3 items-center justify-center text-current [&>svg]:size-full",
      "[&[data-state=checked]>[data-icon=minus]]:hidden [&[data-state=indeterminate]>[data-icon=check]]:hidden",
    ].join(" "),
    label: "min-w-0",
  },
});

export type CheckboxSlot = (typeof checkboxRecipe.slots)[number];

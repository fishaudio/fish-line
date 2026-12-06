import { defineRecipe } from "../system/recipe";

/**
 * Switch recipe. Size names are the design's component-set property `Size`
 * of `Switch`; the `On` (checked) and `Disabled` (disabled) properties are
 * Radix `data-state` and `disabled`. Every colour of the track and knob
 * resolves to a semantic-v2 token.
 */
const switchSizeStyles = {
  // 12 and 40 have no design specimen.
  "12": {
    root: "h-3 w-7 gap-0.5 p-0.5",
    thumb:
      "h-2 w-3.5 data-[state=checked]:translate-x-2.5 rtl:data-[state=checked]:-translate-x-2.5",
    spinner: "size-1.5",
  },
  "16": {
    root: "h-4 w-9 gap-0.5 p-0.5",
    thumb:
      "h-3 w-[18px] data-[state=checked]:translate-x-[14px] rtl:data-[state=checked]:-translate-x-[14px]",
    spinner: "size-2",
  },
  "24": {
    root: "h-6 w-[42px] gap-0.5 p-[3px]",
    thumb:
      "size-[18px] data-[state=checked]:translate-x-[18px] rtl:data-[state=checked]:-translate-x-[18px]",
    spinner: "size-3",
  },
  "32": {
    root: "h-8 w-14 gap-[3px] p-1",
    thumb:
      "size-6 data-[state=checked]:translate-x-6 rtl:data-[state=checked]:-translate-x-6",
    spinner: "size-3",
  },
  "40": {
    root: "h-10 w-[70px] gap-1 p-1",
    thumb:
      "size-8 data-[state=checked]:translate-x-[30px] rtl:data-[state=checked]:-translate-x-[30px]",
    spinner: "size-4",
  },
} as const;

export const switchRecipe = defineRecipe({
  slots: {
    root: [
      "peer inline-flex shrink-0 cursor-pointer items-center rounded-fish-3xl",
      "transition-colors duration-fast ease-enter motion-reduce:transition-none",
      "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-semantic-v2-border-inputFocus focus-visible:transition-none",
      "disabled:cursor-not-allowed",
      "data-[state=unchecked]:bg-semantic-v2-border-default data-[state=checked]:bg-semantic-v2-action-primary-background-default",
      "disabled:data-[state=unchecked]:bg-semantic-v2-action-secondary-background-disabled disabled:data-[state=checked]:bg-semantic-v2-action-primary-background-disabled",
      "motion-safe:[&:enabled:not(:focus-visible):active>span]:scale-[0.96] motion-safe:[&:enabled:not(:focus-visible):active>span]:duration-fast motion-safe:[&:enabled:not(:focus-visible):active>span]:ease-enter [&:focus-visible>span]:transition-none",
    ].join(" "),
    thumb: [
      "pointer-events-none flex shrink-0 items-center justify-center rounded-full",
      "bg-semantic-v2-action-primary-foreground-default shadow-semantic-v2-default ring-0",
      "transition-transform duration-normal ease-standard motion-reduce:transition-none",
      "data-[state=unchecked]:translate-x-0",
    ].join(" "),
    spinner:
      "animate-spin text-semantic-v2-action-primary-background-default motion-reduce:animate-none",
  },
  variants: {
    size: {
      ...switchSizeStyles,
      xs: switchSizeStyles["12"],
      sm: switchSizeStyles["16"],
      md: switchSizeStyles["24"],
      lg: switchSizeStyles["32"],
      xl: switchSizeStyles["40"],
    },
  },
  responsive: ["size"],
  defaultVariants: {
    size: "24",
  },
});

type SwitchVariants = NonNullable<(typeof switchRecipe)["config"]["variants"]>;
export type SwitchSlot = (typeof switchRecipe.slots)[number];
export type SwitchSize = keyof SwitchVariants["size"];

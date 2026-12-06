import { defineRecipe } from "../system/recipe";

/**
 * Chip recipes. Variant and size names are the design's component-set
 * properties of `Tag / Action Chip`: Style (Outlined, Filled), Size and
 * State, whose `active` value is the chosen chip. The related
 * `Tag / Filter Chip` shares the Outlined shell and the primary chosen fill.
 * Every colour resolves to a semantic-v2 token.
 *
 * The design draws the hairline as an inside stroke that takes no layout
 * space, so it is an inset box-shadow: a CSS border would move the label by
 * half a pixel when the stroke changes between states, and a Tailwind ring
 * would be replaced by the focus ring. A hover that the design paints as
 * `fill/default` over `elevated/medium` is a gradient overlay above the
 * elevated background, so the background colour stays the design's base
 * paint.
 */
const shell = {
  /** Outlined and Filter Chip `default`, `hover`, pressed and `disabled`; the disabled fill is per master. */
  outlined: [
    "bg-semantic-v2-elevated-medium text-semantic-v2-text-subtitle shadow-[inset_0_0_0_0.5px_var(--fish-v2-border-border)]",
    "hover:bg-[linear-gradient(var(--fish-v2-fill-default),var(--fish-v2-fill-default))] hover:text-semantic-v2-text-title",
    "active:bg-[linear-gradient(var(--fish-v2-fill-medium),var(--fish-v2-fill-medium))] active:text-semantic-v2-text-title",
    "disabled:bg-none disabled:text-semantic-v2-text-disabled disabled:shadow-[inset_0_0_0_0.5px_var(--fish-v2-border-border-light)]",
  ].join(" "),
  /** Filled and Filter Chip `active`: the Button Primary family. */
  primary: [
    "bg-semantic-v2-action-primary-background-default text-semantic-v2-action-primary-foreground-default shadow-none",
    "hover:bg-semantic-v2-action-primary-background-hover hover:bg-none hover:text-semantic-v2-action-primary-foreground-default",
    "active:bg-semantic-v2-action-primary-background-pressed active:bg-none active:text-semantic-v2-action-primary-foreground-default",
    "focus-visible:bg-semantic-v2-action-primary-background-focus",
  ].join(" "),
};

const chipSizeStyles = {
  "24": {
    root: "h-control-xs gap-0 px-1.5 text-body-micro font-normal",
    icon: "size-icon-xs",
  },
  "32": {
    root: "h-control-sm gap-0.5 px-2 text-body-xs font-normal",
    icon: "size-icon-sm",
  },
  "36": {
    root: "h-control-md gap-1 px-2.5 text-body-xs font-medium",
    icon: "size-icon-md",
  },
  // 40 and 48 have no design specimen: the Button rows of the same height.
  "40": {
    root: "h-control-lg gap-1 px-3 text-body-xs font-medium",
    icon: "size-icon-lg",
  },
  "48": {
    root: "h-control-xl gap-1 px-4 text-body-md font-medium",
    icon: "size-icon-xl",
  },
} as const;

export const chipRecipe = defineRecipe({
  slots: {
    root: [
      "inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-body",
      "transition-[color,background-color,box-shadow] duration-fast motion-reduce:transition-none",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus",
      "disabled:cursor-not-allowed",
    ].join(" "),
    icon: "flex shrink-0 items-center justify-center [&>svg]:size-full",
    text: "flex min-w-0 items-center px-1",
    label: "min-w-0 [text-box:trim-both_cap_alphabetic]",
  },
  variants: {
    variant: {
      outlined: `${shell.outlined} disabled:bg-transparent`,
      filled: [
        "bg-semantic-v2-fill-weak text-semantic-v2-text-title shadow-[inset_0_0_0_0.5px_var(--fish-v2-border-border-light)]",
        "hover:bg-semantic-v2-fill-default hover:shadow-[inset_0_0_0_1px_var(--fish-v2-action-primary-background-default)]",
        "active:bg-semantic-v2-fill-medium active:shadow-[inset_0_0_0_1px_var(--fish-v2-action-primary-background-default)]",
        "disabled:bg-semantic-v2-fill-default disabled:text-semantic-v2-text-disabled disabled:shadow-[inset_0_0_0_0.5px_var(--fish-v2-border-border-light)]",
      ].join(" "),
    },
    size: {
      ...chipSizeStyles,
      xs: chipSizeStyles["24"],
      sm: chipSizeStyles["32"],
      md: chipSizeStyles["36"],
      lg: chipSizeStyles["40"],
      xl: chipSizeStyles["48"],
    },
    selected: {
      true: "",
      false: "",
    },
  },
  compoundVariants: [
    {
      variant: "outlined",
      selected: true,
      class:
        "bg-[linear-gradient(var(--fish-v2-fill-default),var(--fish-v2-fill-default))] text-semantic-v2-text-title shadow-[inset_0_0_0_1px_var(--fish-v2-action-primary-background-default)] disabled:bg-semantic-v2-elevated-medium disabled:bg-none disabled:text-semantic-v2-text-disabled disabled:shadow-[inset_0_0_0_1px_var(--fish-v2-action-primary-background-disabled)]",
    },
    {
      variant: "filled",
      selected: true,
      class: `${shell.primary} disabled:bg-semantic-v2-action-primary-background-disabled disabled:text-semantic-v2-action-primary-foreground-disabled disabled:shadow-none`,
    },
  ],
  responsive: ["size"],
  defaultVariants: {
    variant: "outlined",
    size: "32",
    selected: false,
  },
});

/**
 * Filter chip: the Outlined shell that turns primary once a value is set
 * (`State=active`) and shows `× label | value ⌄`. The × is a separate
 * button laid over the `clear-space` slot, so the trigger has no nested
 * interactive content and the label starts where the design puts it.
 */
const filterChipSizeStyles = {
  "24": {
    trigger: "h-control-xs gap-0 px-1.5 text-body-micro",
    clearSpace: "size-icon-xs",
    divider: "h-3",
    chevron: "size-icon-xs",
    clear: "w-[18px] ps-1.5 [&>svg]:size-3",
  },
  "32": {
    trigger: "h-control-sm gap-0.5 px-2 text-body-xs",
    clearSpace: "size-icon-sm",
    divider: "h-4",
    chevron: "size-icon-sm",
    clear: "w-[26px] ps-2 pe-0.5 [&>svg]:size-4",
  },
  "36": {
    trigger: "h-control-md gap-1 px-2.5 text-body-xs",
    clearSpace: "size-icon-md",
    divider: "h-4",
    chevron: "size-icon-md",
    clear: "w-[30px] ps-2.5 pe-1 [&>svg]:size-4",
  },
  "40": {
    trigger: "h-control-lg gap-1 px-3 text-body-xs",
    clearSpace: "size-icon-lg",
    divider: "h-4",
    chevron: "size-icon-lg",
    clear: "w-[34px] ps-3 pe-1 [&>svg]:size-icon-lg",
  },
  "48": {
    trigger: "h-control-xl gap-1 px-4 text-body-md",
    clearSpace: "size-icon-xl",
    divider: "h-5",
    chevron: "size-icon-xl",
    clear: "w-[42px] ps-4 pe-1 [&>svg]:size-icon-xl",
  },
} as const;

export const filterChipRecipe = defineRecipe({
  slots: {
    root: "relative inline-flex min-w-0 max-w-full",
    trigger: [
      "group flex min-w-0 max-w-full items-center overflow-hidden whitespace-nowrap rounded-full font-body font-normal",
      "transition-[color,background-color,box-shadow] duration-fast motion-reduce:transition-none",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus",
      "disabled:cursor-not-allowed disabled:bg-semantic-v2-fill-default",
      shell.outlined,
    ].join(" "),
    clearSpace: "shrink-0",
    text: "flex min-w-0 items-center gap-2 px-1",
    label: "truncate",
    divider: "w-px shrink-0 bg-semantic-v2-border-divider",
    value: "min-w-0 max-w-48 truncate",
    chevron: "flex shrink-0 items-center justify-center [&>svg]:size-full",
    clear: [
      "absolute inset-y-0 start-0 flex items-center justify-center rounded-full",
      "text-semantic-v2-action-primary-foreground-default transition-opacity duration-fast ease-enter motion-reduce:transition-none",
      "enabled:hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-semantic-v2-border-inputFocus",
      "disabled:cursor-not-allowed disabled:text-semantic-v2-text-disabled [&>svg]:shrink-0",
    ].join(" "),
    menu: "w-[180px] max-w-[calc(100vw-2rem)]",
  },
  variants: {
    size: {
      ...filterChipSizeStyles,
      xs: filterChipSizeStyles["24"],
      sm: filterChipSizeStyles["32"],
      md: filterChipSizeStyles["36"],
      lg: filterChipSizeStyles["40"],
      xl: filterChipSizeStyles["48"],
    },
    selected: {
      true: { trigger: shell.primary, label: "max-w-32 shrink-0" },
      false: { label: "min-w-0", clear: "pointer-events-none opacity-0" },
    },
  },
  responsive: ["size"],
  defaultVariants: {
    size: "32",
    selected: false,
  },
});

type ChipVariants = NonNullable<(typeof chipRecipe)["config"]["variants"]>;
export type ChipSlot = (typeof chipRecipe.slots)[number];
export type ChipRecipeVariant = keyof ChipVariants["variant"];
export type ChipSize = keyof ChipVariants["size"];

type FilterChipVariants = NonNullable<
  (typeof filterChipRecipe)["config"]["variants"]
>;
export type FilterChipSlot = (typeof filterChipRecipe.slots)[number];
export type FilterChipSize = keyof FilterChipVariants["size"];

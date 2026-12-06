import { defineRecipe } from "../system/recipe";

/**
 * Button recipe. Variant and size names are the design's component-set
 * properties of `Button`: Destructive, Type, Size, State, iconOnly. Every
 * colour in the state map resolves to a semantic-v2 token. Destructive=True
 * exists in the design only for Type=Primary and Type=Ghost, so it is a
 * compound of those two variants and leaves the others unchanged.
 */
const buttonSizeStyles = {
  "24": {
    root: "h-control-xs gap-0 px-1.5 text-body-micro",
    label: "px-1",
    iconLeft: "size-icon-xs",
    iconRight: "size-icon-xs",
    icon: "size-icon-xs",
    spinner: "size-icon-xs",
  },
  "32": {
    root: "h-control-sm gap-0.5 px-2 text-body-xs",
    label: "px-1",
    iconLeft: "size-icon-sm",
    iconRight: "size-icon-sm",
    icon: "size-icon-sm",
    spinner: "size-icon-sm",
  },
  "36": {
    root: "h-control-md gap-1 px-2.5 text-body-xs",
    label: "px-1",
    iconLeft: "size-icon-md",
    iconRight: "size-icon-md",
    icon: "size-icon-md",
    spinner: "size-icon-md",
  },
  "40": {
    root: "h-control-lg gap-1 px-3 text-body-xs",
    label: "px-1",
    iconLeft: "size-icon-lg",
    iconRight: "size-icon-lg",
    icon: "size-icon-lg",
    spinner: "size-icon-lg",
  },
  "48": {
    root: "h-control-xl gap-1 px-4 text-body-md",
    label: "px-1.5",
    iconLeft: "size-icon-xl",
    iconRight: "size-icon-xl",
    icon: "size-icon-xl",
    spinner: "size-icon-xl",
  },
} as const;

export const buttonRecipe = defineRecipe({
  slots: {
    root: [
      "inline-flex items-center justify-center overflow-clip whitespace-nowrap",
      "border border-transparent font-body font-medium",
      "transition-colors duration-fast",
      "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-semantic-v2-border-inputFocus",
      "disabled:pointer-events-none",
    ].join(" "),
    label: "min-w-0 [text-box:trim-both_cap_alphabetic]",
    iconLeft: "flex shrink-0 items-center justify-center [&>svg]:size-full",
    iconRight: "flex shrink-0 items-center justify-center [&>svg]:size-full",
    icon: "flex shrink-0 items-center justify-center [&>svg]:size-full",
    spinner: "animate-spin motion-reduce:animate-none",
  },
  variants: {
    variant: {
      primary:
        "bg-semantic-v2-action-primary-background-default text-semantic-v2-action-primary-foreground-default hover:bg-semantic-v2-action-primary-background-hover active:bg-semantic-v2-action-primary-background-pressed focus-visible:bg-semantic-v2-action-primary-background-focus disabled:bg-semantic-v2-action-primary-background-disabled disabled:text-semantic-v2-action-primary-foreground-disabled",
      secondary:
        "bg-semantic-v2-action-secondary-background-default text-semantic-v2-action-secondary-foreground-default hover:bg-semantic-v2-action-secondary-background-hover active:bg-semantic-v2-action-secondary-background-pressed focus-visible:bg-semantic-v2-action-secondary-background-focus disabled:bg-semantic-v2-fill-weak disabled:text-semantic-v2-action-secondary-foreground-disabled",
      outline:
        "border-semantic-v2-border-default bg-transparent text-semantic-v2-action-tertiary-foreground-default hover:bg-semantic-v2-action-tertiary-background-hover hover:text-semantic-v2-action-tertiary-foreground-hover active:bg-semantic-v2-action-tertiary-background-pressed active:text-semantic-v2-action-tertiary-foreground-hover focus-visible:bg-semantic-v2-action-tertiary-background-focus disabled:bg-transparent disabled:text-semantic-v2-action-tertiary-foreground-disabled",
      ghost:
        "bg-transparent text-semantic-v2-action-tertiary-foreground-default hover:bg-semantic-v2-action-tertiary-background-hover hover:text-semantic-v2-action-tertiary-foreground-hover active:bg-semantic-v2-action-tertiary-background-pressed active:text-semantic-v2-action-tertiary-foreground-hover focus-visible:bg-semantic-v2-action-tertiary-background-focus disabled:bg-transparent disabled:text-semantic-v2-action-tertiary-foreground-disabled",
      opacity:
        "bg-semantic-v2-utility-black/40 text-semantic-v2-text-invert hover:bg-semantic-v2-utility-black/30 active:bg-semantic-v2-utility-black/60 disabled:bg-semantic-v2-utility-black/40 disabled:text-semantic-v2-text-disabled",
    },
    destructive: {
      true: "",
      false: "",
    },
    size: {
      ...buttonSizeStyles,
      xs: buttonSizeStyles["24"],
      sm: buttonSizeStyles["32"],
      md: buttonSizeStyles["36"],
      lg: buttonSizeStyles["40"],
      xl: buttonSizeStyles["48"],
    },
    shape: {
      pill: "rounded-full",
      rounded: "",
    },
    iconOnly: {
      true: "gap-0 px-0",
      false: "",
    },
    selected: {
      true: "",
      false: "",
    },
    truncate: {
      true: { root: "min-w-0", label: "truncate" },
      false: "",
    },
    wrap: {
      true: {
        root: "h-auto min-w-0 max-w-full whitespace-normal text-center",
        label: "[overflow-wrap:anywhere]",
      },
      false: "",
    },
  },
  compoundVariants: [
    {
      shape: "rounded",
      size: ["24", "32", "xs", "sm"],
      class: "rounded-fish-md",
    },
    {
      shape: "rounded",
      size: ["36", "40", "48", "md", "lg", "xl"],
      class: "rounded-fish-lg",
    },
    { iconOnly: true, size: ["24", "xs"], class: "w-control-xs" },
    { iconOnly: true, size: ["32", "sm"], class: "w-control-sm" },
    { iconOnly: true, size: ["36", "md"], class: "w-control-md" },
    { iconOnly: true, size: ["40", "lg"], class: "w-control-lg" },
    { iconOnly: true, size: ["48", "xl"], class: "w-control-xl" },
    { wrap: true, size: ["24", "xs"], class: "min-h-control-xs py-[3px]" },
    { wrap: true, size: ["32", "sm"], class: "min-h-control-sm py-[5px]" },
    { wrap: true, size: ["36", "md"], class: "min-h-control-md py-[7px]" },
    { wrap: true, size: ["40", "lg"], class: "min-h-control-lg py-[9px]" },
    { wrap: true, size: ["48", "xl"], class: "min-h-control-xl py-[11px]" },
    {
      variant: "outline",
      selected: true,
      class:
        "border-semantic-v2-action-primary-background-default bg-semantic-v2-fill-weak text-semantic-v2-text-title disabled:border-semantic-v2-border-light",
    },
    { variant: "ghost", selected: true, class: "bg-semantic-v2-fill-weak" },
    {
      variant: "primary",
      destructive: true,
      class:
        "bg-semantic-v2-status-danger-default text-semantic-v2-text-invert hover:bg-semantic-v2-status-danger-hover active:bg-semantic-v2-status-danger-pressed focus-visible:bg-semantic-v2-status-danger-focus disabled:bg-semantic-v2-action-primary-background-disabled disabled:text-semantic-v2-text-invert",
    },
    {
      variant: "ghost",
      destructive: true,
      class:
        "text-semantic-v2-status-danger-default hover:bg-semantic-v2-status-danger-background hover:text-semantic-v2-status-danger-default active:bg-semantic-v2-status-danger-border active:text-semantic-v2-status-danger-default focus-visible:bg-semantic-v2-status-danger-background disabled:bg-transparent disabled:text-semantic-v2-action-tertiary-foreground-disabled",
    },
  ],
  responsive: ["size"],
  defaultVariants: {
    variant: "primary",
    size: "40",
    shape: "pill",
    iconOnly: false,
    destructive: false,
    selected: false,
    truncate: false,
    wrap: false,
  },
});

type ButtonVariants = NonNullable<(typeof buttonRecipe)["config"]["variants"]>;
export type ButtonSlot = (typeof buttonRecipe.slots)[number];
export type ButtonRecipeVariant = keyof ButtonVariants["variant"];
export type ButtonSize = keyof ButtonVariants["size"];
export type ButtonShape = keyof ButtonVariants["shape"];

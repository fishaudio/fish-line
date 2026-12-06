import { defineRecipe } from "../system/recipe";

/**
 * InputNumber recipe. Geometry follows the design's `Input number` component
 * set (variants `Size=24px`, `Size=32px`, `Size=40px`), extended with the
 * shared `36` (`md`) and `48` (`xl`) control sizes, `shape` (`rounded`
 * master default or `pill`), and `variant` (`default` bordered or
 * `borderless`). Every colour resolves to a semantic-v2 token.
 */
const inputNumberSizeStyles = {
  "24": {
    root: "h-control-xs text-body-micro",
    decrement: "h-control-xs w-control-xs",
    decrementIcon: "size-icon-xs",
    field: "h-control-xs px-2",
    input: "text-body-micro",
    increment: "h-control-xs w-control-xs",
    incrementIcon: "size-icon-xs",
  },
  "32": {
    root: "h-control-sm text-body-xs",
    decrement: "h-control-sm w-control-sm",
    decrementIcon: "size-icon-sm",
    field: "h-control-sm px-3",
    input: "text-body-xs",
    increment: "h-control-sm w-control-sm",
    incrementIcon: "size-icon-sm",
  },
  "36": {
    root: "h-control-md text-body-xs",
    decrement: "h-control-md w-control-md",
    decrementIcon: "size-icon-md",
    field: "h-control-md px-3",
    input: "text-body-xs",
    increment: "h-control-md w-control-md",
    incrementIcon: "size-icon-md",
  },
  "40": {
    root: "h-control-lg text-body-xs",
    decrement: "h-control-lg w-control-lg",
    decrementIcon: "size-icon-lg",
    field: "h-control-lg px-3",
    input: "text-body-xs",
    increment: "h-control-lg w-control-lg",
    incrementIcon: "size-icon-lg",
  },
  "48": {
    root: "h-control-xl text-body-md",
    decrement: "h-control-xl w-control-xl",
    decrementIcon: "size-icon-xl",
    field: "h-control-xl px-4",
    input: "text-body-md",
    increment: "h-control-xl w-control-xl",
    incrementIcon: "size-icon-xl",
  },
} as const;

const stepperBase = [
  "relative inline-flex shrink-0 items-center justify-center transition-colors duration-fast",
  "focus-visible:z-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-semantic-v2-border-inputFocus",
  "disabled:pointer-events-none",
].join(" ");

const stepperBordered = [
  "border-semantic-v2-border-input bg-transparent text-semantic-v2-action-tertiary-foreground-default",
  "hover:bg-semantic-v2-action-tertiary-background-hover hover:text-semantic-v2-action-tertiary-foreground-hover",
  "active:bg-semantic-v2-action-tertiary-background-pressed active:text-semantic-v2-action-tertiary-foreground-hover",
  "disabled:bg-semantic-v2-fill-weak disabled:text-semantic-v2-text-disabled",
  "group-data-[invalid=true]:border-semantic-v2-status-danger-default group-data-[invalid=true]:disabled:border-semantic-v2-status-danger-disabled",
].join(" ");

const stepperBorderless = [
  "border-transparent bg-transparent text-semantic-v2-action-tertiary-foreground-default",
  "hover:bg-semantic-v2-fill-weak hover:text-semantic-v2-action-tertiary-foreground-hover",
  "active:bg-semantic-v2-action-tertiary-background-pressed active:text-semantic-v2-action-tertiary-foreground-hover",
  "disabled:bg-transparent disabled:text-semantic-v2-text-disabled",
].join(" ");

export const inputNumberRecipe = defineRecipe({
  slots: {
    root: [
      "group inline-flex w-full items-center font-body font-normal",
      "transition-colors motion-reduce:transition-none",
      "data-[disabled=true]:cursor-not-allowed",
    ].join(" "),
    decrement: `${stepperBase} border border-r-0`,
    decrementIcon: "shrink-0",
    field:
      "relative flex min-w-0 flex-1 items-center border transition-colors duration-fast",
    input: [
      "w-full min-w-0 flex-1 border-0 bg-transparent p-0 text-center font-body font-normal text-semantic-v2-text-title outline-none",
      "placeholder:text-semantic-v2-text-helper",
      "disabled:cursor-not-allowed disabled:text-semantic-v2-text-disabled disabled:placeholder:text-semantic-v2-text-disabled",
      "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
    ].join(" "),
    increment: `${stepperBase} border border-l-0`,
    incrementIcon: "shrink-0",
  },
  variants: {
    size: {
      ...inputNumberSizeStyles,
      xs: inputNumberSizeStyles["24"],
      sm: inputNumberSizeStyles["32"],
      md: inputNumberSizeStyles["36"],
      lg: inputNumberSizeStyles["40"],
      xl: inputNumberSizeStyles["48"],
    },
    shape: {
      rounded: {},
      pill: {
        decrement: "rounded-l-full",
        increment: "rounded-r-full",
      },
    },
    variant: {
      default: {
        decrement: stepperBordered,
        field: [
          "border-semantic-v2-border-input bg-semantic-v2-elevated-medium",
          "[&:hover:not(:focus-within):not(:has(input:disabled))]:border-semantic-v2-border-inputHover",
          "focus-within:z-raised focus-within:border-semantic-v2-border-inputFocus focus-within:ring-2 focus-within:ring-semantic-v2-border-inputFocus/15",
          "group-data-[invalid=true]:border-semantic-v2-status-danger-default group-data-[invalid=true]:[&:hover:not(:focus-within)]:border-semantic-v2-status-danger-default group-data-[invalid=true]:focus-within:border-semantic-v2-status-danger-default group-data-[invalid=true]:focus-within:ring-semantic-v2-status-danger-default/15",
          "has-[input:disabled]:bg-semantic-v2-fill-weak group-data-[invalid=true]:has-[input:disabled]:border-semantic-v2-status-danger-disabled",
        ].join(" "),
        increment: stepperBordered,
      },
      borderless: {
        decrement: stepperBorderless,
        field: [
          "border-transparent bg-transparent",
          "[&:hover:not(:focus-within):not(:has(input:disabled))]:bg-semantic-v2-fill-weak",
          "focus-within:bg-semantic-v2-fill-weak",
          "group-data-[invalid=true]:bg-semantic-v2-status-danger-background group-data-[invalid=true]:focus-within:bg-semantic-v2-fill-weak",
          "has-[input:disabled]:bg-semantic-v2-fill-weak",
        ].join(" "),
        increment: stepperBorderless,
      },
    },
  },
  compoundVariants: [
    {
      shape: "rounded",
      size: ["24", "xs"],
      class: {
        decrement: "rounded-l-fish-sm",
        increment: "rounded-r-fish-sm",
      },
    },
    {
      shape: "rounded",
      size: ["32", "36", "40", "sm", "md", "lg"],
      class: {
        decrement: "rounded-l-fish-md",
        increment: "rounded-r-fish-md",
      },
    },
    {
      shape: "rounded",
      size: ["48", "xl"],
      class: {
        decrement: "rounded-l-fish-lg",
        increment: "rounded-r-fish-lg",
      },
    },
  ],
  responsive: ["size"],
  defaultVariants: {
    size: "40",
    shape: "rounded",
    variant: "default",
  },
});

type InputNumberVariants = NonNullable<
  (typeof inputNumberRecipe)["config"]["variants"]
>;
export type InputNumberSlot = (typeof inputNumberRecipe.slots)[number];
export type InputNumberSize = keyof InputNumberVariants["size"];
export type InputNumberShape = keyof InputNumberVariants["shape"];
export type InputNumberRecipeVariant = keyof InputNumberVariants["variant"];

import { cn } from "../system/cn";
import { defineRecipe } from "../system/recipe";

/**
 * Input recipe. Height, shape and the default/borderless appearances are
 * the design's component-set properties of `Input`: Size, Full radius,
 * Borderless; State (Default/Hover/Focus/Error) maps to :hover, :focus-within
 * and aria-invalid. `compact`, `menu-search` and `inline` are repository
 * extensions with no design specimen. Every colour resolves to a semantic-v2
 * token.
 */

/** The native control: value, placeholder and disabled text roles. */
const control =
  "outline-none placeholder:text-semantic-v2-text-helper disabled:cursor-not-allowed disabled:text-semantic-v2-text-disabled disabled:placeholder:text-semantic-v2-text-disabled aria-[disabled=true]:text-semantic-v2-text-disabled aria-[disabled=true]:placeholder:text-semantic-v2-text-disabled";

/** Bordered family: rest, hover, focus, invalid, disabled and invalid-disabled. */
const bordered = [
  "border-semantic-v2-border-input bg-semantic-v2-elevated-medium",
  "[&:hover:not(:focus-within):not(:disabled):not(:has(input:disabled)):not([aria-invalid=true]):not(:has([aria-invalid=true]))]:border-semantic-v2-border-inputHover focus-within:border-semantic-v2-border-inputFocus",
  "aria-[invalid=true]:border-semantic-v2-status-danger-default aria-[invalid=true]:focus-within:border-semantic-v2-status-danger-default has-[[aria-invalid=true]]:border-semantic-v2-status-danger-default has-[[aria-invalid=true]]:focus-within:border-semantic-v2-status-danger-default",
  "aria-[disabled=true]:bg-semantic-v2-fill-weak aria-[disabled=true]:text-semantic-v2-text-disabled disabled:cursor-not-allowed disabled:bg-semantic-v2-fill-weak disabled:text-semantic-v2-text-disabled has-[input:disabled]:bg-semantic-v2-fill-weak",
  "aria-[invalid=true]:disabled:border-semantic-v2-status-danger-disabled has-[[aria-invalid=true]]:has-[input:disabled]:border-semantic-v2-status-danger-disabled",
].join(" ");

const iconSize = {
  "24": "size-icon-xs",
  "32": "size-icon-sm",
  "36": "size-icon-md",
  "40": "size-icon-lg",
  // The design binds 20px here, not the control scale's 22px.
  "48": "size-5",
} as const;

export const inputRecipe = defineRecipe({
  slots: {
    root: [
      "group border border-transparent font-body font-normal text-semantic-v2-text-title",
      "transition-colors motion-reduce:transition-none",
      "has-[input:disabled]:cursor-not-allowed has-[input:disabled]:text-semantic-v2-text-disabled",
    ].join(" "),
    input: cn(
      control,
      "w-0 min-w-2 flex-1 border-0 bg-transparent p-0",
      "file:border-0 file:bg-transparent file:font-description file:text-body-xs file:font-bold",
    ),
    iconLeft:
      "-order-1 flex shrink-0 items-center justify-center text-semantic-v2-text-helper group-has-[input:disabled]:text-semantic-v2-text-disabled [&>svg]:size-full",
    prefix:
      "-order-1 shrink-0 select-none text-semantic-v2-text-description group-has-[input:disabled]:text-semantic-v2-text-disabled",
    suffix:
      "shrink-0 select-none text-semantic-v2-text-description group-has-[input:disabled]:text-semantic-v2-text-disabled",
    clear:
      "flex size-6 shrink-0 items-center justify-center rounded-full text-semantic-v2-text-helper transition-colors hover:bg-semantic-v2-fill-weak hover:text-semantic-v2-text-title focus-visible:outline focus-visible:outline-1 focus-visible:outline-semantic-v2-border-inputFocus disabled:cursor-not-allowed disabled:text-semantic-v2-text-disabled motion-reduce:transition-none [&>svg]:size-4",
    slot: "size-6 shrink-0 text-center leading-6 text-semantic-v2-text-description group-has-[input:disabled]:text-semantic-v2-text-disabled",
  },
  variants: {
    height: {
      "24": {
        root: "h-control-xs gap-1 px-2 py-1 text-body-micro",
        iconLeft: iconSize["24"],
        clear: "size-4 [&>svg]:size-3",
      },
      "32": {
        root: "h-control-sm gap-2 px-3 py-1 text-body-xs",
        iconLeft: iconSize["32"],
      },
      // No design specimen: the 32px row with 6px vertical padding.
      "36": {
        root: "h-control-md gap-2 px-3 py-1.5 text-body-xs",
        iconLeft: iconSize["36"],
      },
      "40": {
        root: "h-control-lg gap-2 px-3 py-2 text-body-xs",
        iconLeft: iconSize["40"],
      },
      "48": {
        root: "h-control-xl gap-2 px-4 py-3 text-body-md",
        iconLeft: iconSize["48"],
      },
    },
    shape: {
      pill: "rounded-fish-3xl",
      rounded: "",
    },
    variant: {
      default: bordered,
      borderless: [
        "bg-transparent focus-within:bg-semantic-v2-fill-weak",
        "[&:hover:not(:focus-within):not([aria-invalid=true]):not(:has([aria-invalid=true]))]:bg-semantic-v2-fill-weak",
        "[&:hover:not(:focus-within):not(:has(input:disabled))_input]:placeholder:text-semantic-v2-text-description",
        "aria-[invalid=true]:bg-semantic-v2-status-danger-background aria-[invalid=true]:focus-within:bg-semantic-v2-fill-weak has-[[aria-invalid=true]]:bg-semantic-v2-status-danger-background has-[[aria-invalid=true]]:focus-within:bg-semantic-v2-fill-weak",
        "disabled:cursor-not-allowed disabled:bg-semantic-v2-fill-weak disabled:text-semantic-v2-text-disabled has-[input:disabled]:bg-semantic-v2-fill-weak",
      ].join(" "),
      compact: cn(
        bordered,
        "bg-transparent py-1.5",
        "has-[[aria-invalid=true]]:border-semantic-v2-status-danger-border aria-[invalid=true]:border-semantic-v2-status-danger-border has-[[aria-invalid=true]]:[&:hover:not(:focus-within):not(:has(input:disabled))]:border-semantic-v2-status-danger-hover aria-[invalid=true]:[&:hover:not(:focus-within):not(:disabled)]:border-semantic-v2-status-danger-hover aria-[invalid=true]:focus-within:border-semantic-v2-status-danger-default",
      ),
      "menu-search":
        "bg-transparent disabled:cursor-not-allowed disabled:text-semantic-v2-text-disabled",
      inline: "border-0 bg-transparent p-0",
    },
    clearable: {
      true: { input: "[&::-webkit-search-cancel-button]:appearance-none" },
      false: "",
    },
    side: {
      left: { slot: "-order-1" },
      right: "",
    },
  },
  compoundVariants: [
    { shape: "rounded", height: ["24", "32"], class: "rounded-fish-md" },
    {
      shape: "rounded",
      height: ["36", "40", "48"],
      class: "rounded-fish-lg",
    },
  ],
  responsive: ["height"],
  defaultVariants: {
    variant: "default",
    clearable: false,
    side: "right",
  },
});

type InputVariants = NonNullable<(typeof inputRecipe)["config"]["variants"]>;
export type InputSlotName = (typeof inputRecipe.slots)[number];
export type InputRecipeVariant = keyof InputVariants["variant"];
export type InputRecipeHeight = keyof InputVariants["height"];
export type InputHeight = 24 | 32 | 36 | 40 | 48;
export const inputSizeHeights = {
  xs: 24,
  sm: 32,
  md: 36,
  lg: 40,
  xl: 48,
} as const;
export type InputNamedSize = keyof typeof inputSizeHeights;
export type InputSize = InputRecipeHeight | InputNamedSize;
export type InputShape = keyof InputVariants["shape"];

export function resolveInputHeight(
  value: InputHeight | InputSize,
): InputHeight {
  if (typeof value === "number") return value;
  if (value in inputSizeHeights) {
    return inputSizeHeights[value as InputNamedSize];
  }
  return Number(value) as InputHeight;
}

export interface InputStyleOptions {
  size?: InputSize;
  height?: InputHeight;
  shape?: InputShape;
  variant?: InputRecipeVariant;
  /** Reserve start padding for an absolutely positioned leading icon. */
  leadingIcon?: boolean;
  /** Reserve end padding for an absolutely positioned trailing control. */
  trailingAction?: boolean;
}

/** Defaults: 40px, pill for the bordered default, 32px rounded for compact. */
export function resolveInputVariants({
  variant = "default",
  size,
  height: heightProp,
  shape = variant === "default" ? "pill" : "rounded",
}: Pick<InputStyleOptions, "size" | "height" | "shape" | "variant"> = {}) {
  const height =
    size !== undefined
      ? resolveInputHeight(size)
      : (heightProp ?? (variant === "compact" ? 32 : 40));
  return { variant, height, shape };
}

/** Recipe props for the resolved options; `inline` has no height or shape. */
export function inputRecipeProps(
  options: Pick<
    InputStyleOptions,
    "size" | "height" | "shape" | "variant"
  > = {},
) {
  const { variant, height, shape } = resolveInputVariants(options);
  return variant === "inline"
    ? { variant }
    : { variant, height: String(height) as InputRecipeHeight, shape };
}

const reserved = {
  24: { leading: "ps-6", trailing: "pe-7" },
  32: { leading: "ps-9", trailing: "pe-11" },
  36: { leading: "ps-9", trailing: "pe-11" },
  40: { leading: "ps-[38px]", trailing: "pe-11" },
  48: { leading: "ps-11", trailing: "pe-12" },
} as const;

function root(options: InputStyleOptions = {}) {
  const { height } = resolveInputVariants(options);
  return cn(
    inputRecipe(inputRecipeProps(options)).root,
    options.leadingIcon && reserved[height].leading,
    options.trailingAction && reserved[height].trailing,
  );
}

function icon(size: InputHeight | InputSize = 40) {
  const height = resolveInputHeight(size);
  return cn(
    iconSize[String(height) as InputRecipeHeight],
    "shrink-0 text-semantic-v2-text-helper",
  );
}

/**
 * Classes for native compositions that paint the frame themselves: a
 * standalone `<input className={inputStyles.field(...)}>`, or a frame with
 * `inputStyles.root(...)` around `<input className={inputStyles.embedded}>`.
 */
export const inputStyles = {
  root,
  field: (options?: InputStyleOptions) => cn(root(options), control, "min-w-0"),
  embedded: cn(
    "font-body font-normal",
    control,
    "min-w-0 border-0 bg-transparent p-0",
  ),
  /** Inline error border for compositions that cannot set aria-invalid on the frame. */
  invalid:
    "border border-semantic-v2-status-danger-default hover:border-semantic-v2-status-danger-default focus-within:border-semantic-v2-status-danger-default",
  icon,
  icon40: icon(40),
} as const;

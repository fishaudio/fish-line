import * as React from "react";

import { cn } from "../system/cn";
import {
  isResponsiveMap,
  mapResponsive,
  type Responsive,
  responsiveAttr,
  type SlotClasses,
  type SlotValue,
} from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  type InputHeight,
  inputRecipe,
  type InputRecipeHeight,
  type InputRecipeVariant,
  type InputShape,
  type InputSize,
  inputSizeHeights,
  type InputSlotName,
  type InputStyleOptions,
  inputStyles,
  resolveInputHeight,
} from "./input.recipe";

/**
 * Augment this interface to register app-level Input variants:
 *
 * ```ts
 * declare module "@fishaudio/design/input" {
 *   interface InputVariantOverrides { toolbar: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.Input.variants.toolbar`), never at the call site.
 */
export interface InputVariantOverrides {}

export type InputVariant = InputRecipeVariant | keyof InputVariantOverrides;
export type {
  InputHeight,
  InputShape,
  InputSize,
  InputSlotName,
  InputStyleOptions,
};

export interface InputProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "height" | "size" | "prefix"
> {
  /** Named control size (`"xs".."xl"`) or pixel size (`"24".."48"`), a breakpoint map or a theme preset. A numeric value retains the native input's character-width attribute. */
  size?: FishSize<InputSize> | number;
  /** Figma `Size` in px, a breakpoint map (`{ base: 40, md: 48 }`) or a theme size preset. Backward-compatible alias for `size`. Default 40, or 32 for `compact`. */
  height?: FishSize<InputHeight>;
  /** Figma `Full radius`: `pill` (On) or `rounded` (Off). Default `pill` for the bordered default, otherwise `rounded`. */
  shape?: InputShape;
  /** Figma `Borderless`: `default` (false) or `borderless` (true). `compact`, `menu-search` and `inline` are repository extensions. */
  variant?: InputVariant;
  /** Figma `State=Error`: merges into `aria-invalid` and applies the danger state. */
  invalid?: boolean;
  /** Decorative leading icon in the row's icon slot; hidden from assistive technology. */
  iconLeft?: React.ReactNode;
  /** Figma `Prefix`: leading affix rendered in `text/description` before the input. */
  prefix?: React.ReactNode;
  /** Figma `Suffix`: trailing affix rendered in `text/description` after the input. */
  suffix?: React.ReactNode;
  /** Trailing content, or `InputSlot side="left"` for leading content (styled in `text/description` by default). */
  children?: React.ReactNode;
  /** Controlled clear action: shows `InputClearButton` while the value is non-empty. */
  clearAction?: { label: string; onClear: () => void };
  /** Per-slot class overrides. `className` targets the root frame. */
  classNames?: SlotClasses<InputSlotName>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<InputSlotName>;
}

export interface InputThemeConfig {
  defaultProps?: Pick<InputProps, "size" | "height" | "shape" | "variant">;
  classNames?: SlotClasses<InputSlotName>;
  /** Classes for variants registered through `InputVariantOverrides`. */
  variants?: Partial<
    Record<keyof InputVariantOverrides, SlotValue<InputSlotName>>
  >;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Input?: InputThemeConfig;
  }
}

const INPUT_HEIGHTS = [
  ...Object.keys(inputRecipe.config.variants!.height),
  ...Object.keys(inputSizeHeights),
];

function useInputClasses(
  options: Pick<InputProps, "size" | "height" | "shape" | "variant">,
  className?: string,
  classNames?: SlotClasses<InputSlotName>,
  extra?: Partial<{ clearable: boolean; side: "left" | "right" }>,
  override?: SlotClasses<InputSlotName>,
) {
  const config = useComponentConfig("Input");
  const variant = (options.variant ??
    config.defaultProps?.variant ??
    "default") as InputRecipeVariant;
  const defaultHeight = variant === "compact" ? 32 : 40;
  const requestedSize = useSizeValue<InputHeight | InputSize>(
    (typeof options.size === "number" ? undefined : options.size) ??
      options.height,
    (typeof config.defaultProps?.size === "number"
      ? undefined
      : config.defaultProps?.size) ?? config.defaultProps?.height,
    defaultHeight,
    INPUT_HEIGHTS,
  );
  const size = isResponsiveMap(requestedSize)
    ? { ...requestedSize, base: requestedSize.base ?? defaultHeight }
    : requestedSize;
  const height = mapResponsive(size, resolveInputHeight);
  const shape =
    options.shape ??
    config.defaultProps?.shape ??
    (variant === "default" ? "pill" : "rounded");
  const resolved = { variant, size, height, shape };
  const recipeProps =
    variant === "inline"
      ? { variant }
      : {
          variant,
          height: mapResponsive(
            height,
            String,
          ) as Responsive<InputRecipeHeight>,
          shape,
        };
  const classes = inputRecipe(
    { ...recipeProps, ...extra },
    {
      extend: config.variants
        ? {
            variant: config.variants as Record<
              string,
              SlotValue<InputSlotName>
            >,
          }
        : undefined,
      classNames: {
        ...config.classNames,
        ...classNames,
        root: [config.classNames?.root, classNames?.root, className]
          .filter(Boolean)
          .join(" "),
      },
      override,
    },
  );
  return { resolved, classes };
}

/**
 * One single-line field: the root frame owns border, fill, radius, height,
 * padding, typography and every state; the native input inside it takes
 * every native prop, the ref and the ARIA attributes.
 */
const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input(props, ref) {
    const {
      height,
      size,
      shape,
      variant,
      invalid,
      iconLeft,
      prefix,
      suffix,
      children,
      clearAction,
      className,
      classNames,
      override,
      "aria-invalid": ariaInvalid,
      ...rest
    } = props;
    const inputRef = React.useRef<HTMLInputElement>(null);
    React.useImperativeHandle(ref, () => inputRef.current!);
    const { resolved, classes } = useInputClasses(
      { size, height, shape, variant },
      className,
      classNames,
      { clearable: clearAction != null },
      override,
    );

    return (
      <div
        data-fish-component="Input"
        data-variant={resolved.variant}
        data-height={responsiveAttr(resolved.height)}
        data-size={responsiveAttr(resolved.size)}
        data-shape={resolved.shape}
        className={cn("flex w-full items-center overflow-hidden", classes.root)}
      >
        <input
          {...rest}
          aria-invalid={invalid || ariaInvalid}
          size={typeof size === "number" ? size : undefined}
          ref={inputRef}
          data-slot="input"
          className={classes.input}
        />
        {iconLeft != null ? (
          <div
            aria-hidden="true"
            data-slot="icon-left"
            className={classes.iconLeft}
          >
            {iconLeft}
          </div>
        ) : null}
        {prefix != null ? (
          <span data-slot="prefix" className={classes.prefix}>
            {prefix}
          </span>
        ) : null}
        {clearAction ? (
          <InputClearButton
            value={rest.value}
            inputRef={inputRef}
            onClear={clearAction.onClear}
            label={clearAction.label}
            disabled={rest.disabled || rest.readOnly}
            height={resolved.height}
            className={classNames?.clear}
          />
        ) : null}
        {suffix != null ? (
          <span data-slot="suffix" className={classes.suffix}>
            {suffix}
          </span>
        ) : null}
        {children}
      </div>
    );
  },
);

export interface InputClearButtonProps {
  size?: FishSize<InputSize>;
  value: React.InputHTMLAttributes<HTMLInputElement>["value"];
  inputRef: React.RefObject<HTMLInputElement | null>;
  onClear: () => void;
  /** Localized accessible name; the icon is decorative. */
  label: string;
  disabled?: boolean;
  /** Row height of the composition, for the 24px glyph size. */
  height?: FishSize<InputHeight>;
  className?: string;
}

/**
 * The shared trailing clear action for a search field. Renders nothing while
 * the value is empty; activation clears and refocuses the input without
 * blurring it first and never submits a surrounding form.
 */
export function InputClearButton({
  size,
  value,
  inputRef,
  onClear,
  label,
  disabled,
  height,
  className,
}: InputClearButtonProps) {
  const { classes } = useInputClasses({ size, height }, undefined, {
    clear: className,
  });
  if (value == null || String(value).length === 0) return null;

  return (
    <button
      type="button"
      data-slot="clear"
      data-mascot="ignore"
      aria-label={label}
      disabled={disabled}
      className={classes.clear}
      onPointerDown={(event) => {
        if (event.button === 0) event.preventDefault();
      }}
      onClick={(event) => {
        event.preventDefault();
        const input = inputRef.current;
        if (!input || input.disabled || input.readOnly) return;
        onClear();
        input.focus({ preventScroll: true });
      }}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M18 6 6 18M6 6l12 12" />
      </svg>
    </button>
  );
}

export interface InputSlotProps extends React.HTMLAttributes<HTMLDivElement> {
  /** `left` orders the slot before the input. */
  side?: "left" | "right";
}

/** A 24px content slot inside the frame (Figma `slot`): an affix, a unit, an action. */
const InputSlot = React.forwardRef<HTMLDivElement, InputSlotProps>(
  function InputSlot({ className, side = "right", ...props }, ref) {
    const { classes } = useInputClasses(
      {},
      undefined,
      { slot: className },
      {
        side,
      },
    );
    return (
      <div
        {...props}
        ref={ref}
        data-slot="slot"
        data-side={side}
        className={classes.slot}
      />
    );
  },
);

/** @deprecated Use `Input`; the wrapper API is the same. */
const InputV2 = Input;
/** @deprecated Use `InputSlot`. */
const InputV2Slot = InputSlot;

export { Input, inputRecipe, InputSlot, inputStyles, InputV2, InputV2Slot };

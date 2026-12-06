import { Slot, Slottable } from "@radix-ui/react-slot";
import * as React from "react";

import { SpinnerGlyph } from "../spinner/spinner-glyph";
import {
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
  buttonRecipe,
  type ButtonRecipeVariant,
  type ButtonShape,
  type ButtonSize,
  type ButtonSlot,
} from "./button.recipe";

/**
 * Augment this interface to register app-level Button variants:
 *
 * ```ts
 * declare module "@fishaudio/design/button" {
 *   interface ButtonVariantOverrides { link: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.Button.variants.link`), never at the call site.
 */
export interface ButtonVariantOverrides {}

export type ButtonVariant = ButtonRecipeVariant | keyof ButtonVariantOverrides;
export type { ButtonShape, ButtonSize, ButtonSlot };

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Figma `Type`. */
  variant?: ButtonVariant;
  /** Figma `Destructive`: the red treatment for a delete-like action. The design defines it for `primary` and `ghost`; other types ignore it. */
  destructive?: boolean;
  /** Named size or the design's pixel size, a breakpoint map (`{ base: "40", md: "48" }`) or a theme size preset. */
  size?: FishSize<ButtonSize>;
  /**
   * Corner geometry: `pill` (`rounded-full`, default) is the standard Fish Audio button shape across product pages;
   * `rounded` (`8px` at 24/32, `12px` at 36/40/48) is not recommended for general product pages and should be restricted to preserve cross-page visual consistency.
   */
  shape?: ButtonShape;
  /** Figma `iconOnly`: a square button whose child is the icon. Needs an accessible name. */
  iconOnly?: boolean;
  /**
   * Active toggle state for Outline and Ghost buttons (e.g. active filter triggers, formatting toggles, view switchers, or open popover triggers).
   * Pair with `aria-pressed` (toggle) or `aria-current` (pagination).
   */
  selected?: boolean;
  /** Disabled treatment plus a spinner; keeps the button's dimensions. */
  loading?: boolean;
  /** Leading icon rendered in the sized `icon-left` slot before the label. */
  iconLeft?: React.ReactNode;
  /** Trailing icon rendered in the sized `icon-right` slot after the label (e.g. next-step arrow or menu chevron). */
  iconRight?: React.ReactNode;
  /** Ellipsize a long label instead of growing. */
  truncateLabel?: boolean;
  /** Let a long label wrap; the button grows vertically. */
  wrapLabel?: boolean;
  /** Render the child element as the button root (Radix Slot). */
  asChild?: boolean;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<ButtonSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<ButtonSlot>;
}

export interface ButtonThemeConfig {
  defaultProps?: Pick<
    ButtonProps,
    "variant" | "size" | "shape" | "truncateLabel" | "wrapLabel"
  >;
  classNames?: SlotClasses<ButtonSlot>;
  /** Classes for variants registered through `ButtonVariantOverrides`. */
  variants?: Partial<
    Record<keyof ButtonVariantOverrides, SlotValue<ButtonSlot>>
  >;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Button?: ButtonThemeConfig;
  }
}

const BUTTON_SIZES = Object.keys(buttonRecipe.config.variants!.size);

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(props, ref) {
    const config = useComponentConfig("Button");
    const {
      variant = config.defaultProps?.variant ?? "primary",
      size: sizeProp,
      shape = config.defaultProps?.shape ?? "pill",
      iconOnly = false,
      destructive = false,
      selected = false,
      loading = false,
      iconLeft,
      iconRight,
      truncateLabel = config.defaultProps?.truncateLabel ?? false,
      wrapLabel = config.defaultProps?.wrapLabel ?? false,
      asChild = false,
      className,
      classNames,
      override,
      children,
      disabled,
      ...rest
    } = props;

    if (
      process.env.NODE_ENV !== "production" &&
      iconOnly &&
      !rest["aria-label"] &&
      !rest["aria-labelledby"]
    ) {
      console.warn(
        "[fish-design] Button iconOnly needs aria-label or aria-labelledby.",
      );
    }

    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "40",
      BUTTON_SIZES,
    );
    const wrap = wrapLabel && !truncateLabel && !iconOnly;
    const classes = buttonRecipe(
      {
        variant: variant as ButtonRecipeVariant,
        size,
        shape,
        iconOnly,
        destructive,
        selected,
        truncate: truncateLabel && !iconOnly,
        wrap,
      },
      {
        extend: config.variants
          ? {
              variant: config.variants as Record<string, SlotValue<ButtonSlot>>,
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

    const spinner = (
      <SpinnerGlyph
        aria-hidden="true"
        data-slot="spinner"
        className={classes.spinner}
      />
    );
    const leftSlot =
      loading || iconLeft != null ? (
        <span data-slot="icon-left" className={classes.iconLeft}>
          {loading ? spinner : iconLeft}
        </span>
      ) : null;
    const rightSlot =
      iconRight != null ? (
        <span data-slot="icon-right" className={classes.iconRight}>
          {iconRight}
        </span>
      ) : null;

    const dataAttributes = {
      "data-fish-component": "Button",
      "data-variant": variant,
      "data-size": responsiveAttr(size),
      "data-shape": shape,
      "data-icon-only": iconOnly || undefined,
      "data-destructive": destructive || undefined,
      "data-selected": selected || undefined,
      "data-state": loading ? "loading" : undefined,
    };
    const shared = {
      ...rest,
      ...dataAttributes,
      ref,
      className: classes.root,
      disabled: disabled || loading,
      "aria-busy": loading || rest["aria-busy"],
    };

    if (iconOnly) {
      const iconSlot = (content: React.ReactNode) => (
        <span data-slot="icon" className={classes.icon}>
          {loading ? spinner : content}
        </span>
      );
      if (asChild) {
        const child = React.isValidElement<{ children?: React.ReactNode }>(
          children,
        )
          ? React.cloneElement(
              children,
              undefined,
              iconSlot(children.props.children),
            )
          : children;
        return <Slot {...shared}>{child}</Slot>;
      }
      return (
        <button type="button" {...shared}>
          {iconSlot(children)}
        </button>
      );
    }

    if (asChild) {
      const child = React.isValidElement<{ children?: React.ReactNode }>(
        children,
      )
        ? React.cloneElement(
            children,
            undefined,
            <span data-slot="label" className={classes.label}>
              {children.props.children}
            </span>,
          )
        : children;
      return (
        <Slot {...shared}>
          {leftSlot}
          <Slottable>{child}</Slottable>
          {rightSlot}
        </Slot>
      );
    }

    return (
      <button type="button" {...shared}>
        {leftSlot}
        {children != null ? (
          <span data-slot="label" className={classes.label}>
            {children}
          </span>
        ) : null}
        {rightSlot}
      </button>
    );
  },
);

/** Root classes for callers that style a non-Button element like a Button. No theme, so no size presets. */
function buttonVariants(
  props: Pick<
    ButtonProps,
    "variant" | "shape" | "iconOnly" | "destructive" | "selected"
  > & {
    size?: Responsive<ButtonSize>;
    className?: string;
  } = {},
) {
  const { className, variant, ...rest } = props;
  return buttonRecipe(
    { ...rest, variant: variant as ButtonRecipeVariant },
    { classNames: { root: className } },
  ).root;
}

export { Button, buttonRecipe, buttonVariants };

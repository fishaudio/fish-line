import * as React from "react";

import {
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
  type BadgeAppearance,
  badgeRecipe,
  type BadgeRecipeVariant,
  type BadgeSize,
  type BadgeSlot,
} from "./badge.recipe";

/**
 * Augment this interface to register app-level Badge variants:
 *
 * ```ts
 * declare module "@fishaudio/design/badge" {
 *   interface BadgeVariantOverrides { beta: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.Badge.variants.beta`), never at the call site.
 */
export interface BadgeVariantOverrides {}

export type BadgeVariant = BadgeRecipeVariant | keyof BadgeVariantOverrides;
export type { BadgeAppearance, BadgeSize, BadgeSlot };

/**
 * @deprecated Former `variant` values:
 * `secondary` is `appearance="soft"`, `outline` is `appearance="outline"`,
 * `destructive` is `variant="error"`. Still mapped for callers that compute
 * the value.
 */
export type BadgeLegacyVariant = "secondary" | "destructive" | "outline";
/**
 * @deprecated Former `theme` prop: the colour is `variant` (`success`,
 * `destructive` → `error`, `blue` → `info`, `info` and `default` → `default`)
 * and the tint is `appearance="soft"`, or `"outline"` next to an outline
 * `type` or `variant`.
 */
export type BadgeLegacyTheme =
  | "default"
  | "info"
  | "blue"
  | "destructive"
  | "success";
/**
 * @deprecated Former `type` prop. Figma `Tag / Basic` is always a pill; the
 * value only selects `appearance="outline"` next to `theme`.
 */
export type BadgeLegacyType =
  | "outline"
  | "square"
  | "circle"
  | "outline-circle";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Figma `Type`. Legacy values are mapped, see `BadgeLegacyVariant`. */
  variant?: BadgeVariant | BadgeLegacyVariant;
  /** Figma `Theme`: `outline` (outlined), `soft` (tinted) or `solid` (filled). */
  appearance?: BadgeAppearance;
  /** Named size or the design's pixel size, a breakpoint map (`{ base: "16", md: "20" }`) or a theme size preset. */
  size?: FishSize<BadgeSize>;
  /** Figma `Icon`: a leading icon, sized per row. */
  icon?: React.ReactNode;
  /** Figma `Close`: renders the trailing close button. Give it a name with `closeLabel`. */
  onClose?: React.MouseEventHandler<HTMLButtonElement>;
  /** Accessible name of the close button. */
  closeLabel?: string;
  /** @deprecated Use `variant` for the colour and `appearance="soft"` or `"outline"` for the tint. */
  theme?: BadgeLegacyTheme;
  /** @deprecated Every Badge is a pill; next to `theme`, `outline` / `outline-circle` select `appearance="outline"`. */
  type?: BadgeLegacyType;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<BadgeSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<BadgeSlot>;
}

export interface BadgeThemeConfig {
  defaultProps?: Pick<BadgeProps, "variant" | "appearance" | "size">;
  classNames?: SlotClasses<BadgeSlot>;
  /** Classes for variants registered through `BadgeVariantOverrides`. */
  variants?: Partial<Record<keyof BadgeVariantOverrides, SlotValue<BadgeSlot>>>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Badge?: BadgeThemeConfig;
  }
}

const BADGE_SIZES = Object.keys(badgeRecipe.config.variants!.size);

const LEGACY_THEME: Record<BadgeLegacyTheme, BadgeRecipeVariant> = {
  default: "default",
  info: "default",
  blue: "info",
  destructive: "error",
  success: "success",
};
const LEGACY_VARIANT: Record<
  BadgeLegacyVariant,
  { variant: BadgeRecipeVariant; appearance: BadgeAppearance }
> = {
  secondary: { variant: "default", appearance: "soft" },
  destructive: { variant: "error", appearance: "solid" },
  outline: { variant: "default", appearance: "outline" },
};

/** The design variant and appearance a former `variant` / `theme` / `type` combination rendered. */
function legacyProps(
  variant: BadgeProps["variant"],
  theme: BadgeLegacyTheme | undefined,
  type: BadgeLegacyType | undefined,
) {
  if (theme && theme !== "default") {
    const outline =
      variant === "outline" || type === "outline" || type === "outline-circle";
    return {
      variant: LEGACY_THEME[theme],
      appearance: (outline ? "outline" : "soft") as BadgeAppearance,
    };
  }
  return variant && variant in LEGACY_VARIANT
    ? LEGACY_VARIANT[variant as BadgeLegacyVariant]
    : null;
}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  function Badge(props, ref) {
    const config = useComponentConfig("Badge");
    const {
      variant: variantProp,
      appearance: appearanceProp,
      size: sizeProp,
      icon,
      onClose,
      closeLabel,
      theme,
      type,
      className,
      classNames,
      override,
      children,
      ...rest
    } = props;

    if (process.env.NODE_ENV !== "production" && onClose && !closeLabel) {
      console.warn("[fish-design] Badge onClose needs closeLabel.");
    }

    const legacy = legacyProps(variantProp, theme, type);
    const variant =
      legacy?.variant ??
      variantProp ??
      config.defaultProps?.variant ??
      "default";
    const appearance =
      appearanceProp ??
      legacy?.appearance ??
      config.defaultProps?.appearance ??
      "solid";
    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "20",
      BADGE_SIZES,
    );
    const classes = badgeRecipe(
      { variant: variant as BadgeRecipeVariant, appearance, size },
      {
        extend: config.variants
          ? {
              variant: config.variants as Record<string, SlotValue<BadgeSlot>>,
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

    return (
      <span
        {...rest}
        ref={ref}
        className={classes.root}
        data-fish-component="Badge"
        data-variant={variant}
        data-appearance={appearance}
        data-size={responsiveAttr(size)}
      >
        {icon != null ? (
          <span data-slot="icon" className={classes.icon}>
            {icon}
          </span>
        ) : null}
        {children}
        {onClose ? (
          <button
            type="button"
            data-slot="close"
            className={classes.close}
            aria-label={closeLabel}
            onClick={onClose}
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
        ) : null}
      </span>
    );
  },
);

export { Badge, badgeRecipe };

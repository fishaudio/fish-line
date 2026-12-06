import { Check, Plus } from "lucide-react";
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
  chipRecipe,
  type ChipRecipeVariant,
  type ChipSize,
  type ChipSlot,
} from "./chip.recipe";

/**
 * Augment this interface to register app-level Chip variants:
 *
 * ```ts
 * declare module "@fishaudio/design/chip" {
 *   interface ChipVariantOverrides { brand: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.Chip.variants.brand`), never at the call site.
 */
export interface ChipVariantOverrides {}

export type ChipVariant = ChipRecipeVariant | keyof ChipVariantOverrides;
export type { ChipSize, ChipSlot };

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Figma `Style`. */
  variant?: ChipVariant;
  /**
   * Figma `Size` (`24`–`48` or `xs`–`xl`), a breakpoint map (`{ base: "24", md: "32" }`) or a theme size preset.
   * Product pages primarily use compact sizes (`24` / `xs` and `32` / `sm`); the full scale is retained for alignment with `Button`.
   */
  size?: FishSize<ChipSize>;
  /** Figma `State=active`: the chosen chip. Callers own `aria-pressed` or `aria-checked`. */
  selected?: boolean;
  /**
   * Figma `Icon`. Omitted renders the master glyph (plus; check when
   * selected), a node renders that node, `null` or `false` renders no icon.
   */
  icon?: React.ReactNode;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<ChipSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<ChipSlot>;
}

export interface ChipThemeConfig {
  defaultProps?: Pick<ChipProps, "variant" | "size">;
  classNames?: SlotClasses<ChipSlot>;
  /** Classes for variants registered through `ChipVariantOverrides`. */
  variants?: Partial<Record<keyof ChipVariantOverrides, SlotValue<ChipSlot>>>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Chip?: ChipThemeConfig;
  }
}

const CHIP_SIZES = Object.keys(chipRecipe.config.variants!.size);

const Chip = React.forwardRef<HTMLButtonElement, ChipProps>(
  function Chip(props, ref) {
    const config = useComponentConfig("Chip");
    const {
      variant = config.defaultProps?.variant ?? "outlined",
      size: sizeProp,
      selected = false,
      icon,
      className,
      classNames,
      override,
      children,
      ...rest
    } = props;

    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "32",
      CHIP_SIZES,
    );
    const classes = chipRecipe(
      { variant: variant as ChipRecipeVariant, size, selected },
      {
        extend: config.variants
          ? {
              variant: config.variants as Record<string, SlotValue<ChipSlot>>,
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

    const glyph =
      icon === undefined ? (
        selected ? (
          <Check aria-hidden="true" />
        ) : (
          <Plus aria-hidden="true" />
        )
      ) : (
        icon
      );

    return (
      <button
        type="button"
        {...rest}
        ref={ref}
        className={classes.root}
        data-fish-component="Chip"
        data-variant={variant}
        data-size={responsiveAttr(size)}
        data-selected={selected || undefined}
      >
        {glyph != null && glyph !== false ? (
          <span data-slot="icon" className={classes.icon}>
            {glyph}
          </span>
        ) : null}
        <span data-slot="text" className={classes.text}>
          <span data-slot="label" className={classes.label}>
            {children}
          </span>
        </span>
      </button>
    );
  },
);

export { Chip, chipRecipe };

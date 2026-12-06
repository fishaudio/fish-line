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
  textareaRecipe,
  type TextareaRecipeVariant,
  type TextareaSize,
  type TextareaSlot,
} from "./textarea.recipe";

/**
 * Augment this interface to register app-level Textarea variants:
 *
 * ```ts
 * declare module "@fishaudio/design/textarea" {
 *   interface TextareaVariantOverrides { field: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.Textarea.variants.field`), never at the call site.
 */
export interface TextareaVariantOverrides {}

export type TextareaVariant =
  | TextareaRecipeVariant
  | keyof TextareaVariantOverrides;
export type { TextareaSize, TextareaSlot };

const TEXTAREA_SIZES = Object.keys(textareaRecipe.config.variants!.size);

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Field appearance: `default` (the design's bordered field) or `borderless`. Apps register more through `TextareaVariantOverrides`. */
  variant?: TextareaVariant;
  /** The field size it sits beside: `24` (12/16), `32`, `36`, `40` (14/20, the design's master) or `48` (16/24); a breakpoint map or a theme preset. */
  size?: FishSize<TextareaSize>;
  /** Figma `State=Error`: forwards `aria-invalid` and applies the danger treatment. */
  invalid?: boolean;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<TextareaSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<TextareaSlot>;
}

export interface TextareaThemeConfig {
  defaultProps?: Pick<TextareaProps, "variant" | "size">;
  classNames?: SlotClasses<TextareaSlot>;
  /** Classes for variants registered through `TextareaVariantOverrides`. */
  variants?: Partial<
    Record<keyof TextareaVariantOverrides, SlotValue<TextareaSlot>>
  >;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Textarea?: TextareaThemeConfig;
  }
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(props, ref) {
    const config = useComponentConfig("Textarea");
    const {
      variant = config.defaultProps?.variant ?? "default",
      size: sizeProp,
      invalid,
      rows,
      className,
      classNames,
      override,
      "aria-invalid": ariaInvalid,
      ...rest
    } = props;

    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "40",
      TEXTAREA_SIZES,
    );
    const classes = textareaRecipe(
      {
        variant: variant as TextareaRecipeVariant,
        size,
        height: rows === undefined ? "default" : "rows",
      },
      {
        extend: config.variants
          ? {
              variant: config.variants as Record<
                string,
                SlotValue<TextareaSlot>
              >,
            }
          : undefined,
        classNames: {
          root: [config.classNames?.root, classNames?.root, className]
            .filter(Boolean)
            .join(" "),
        },
        override,
      },
    );

    return (
      <textarea
        {...rest}
        aria-invalid={invalid || ariaInvalid}
        data-fish-component="Textarea"
        data-variant={variant}
        data-size={responsiveAttr(size)}
        rows={rows}
        ref={ref}
        className={classes.root}
      />
    );
  },
);

export { Textarea, textareaRecipe };

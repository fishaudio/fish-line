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
import { SpinnerGlyph } from "./spinner-glyph";
import {
  spinnerRecipe,
  type SpinnerRecipeTone,
  type SpinnerSize,
  type SpinnerSlot,
} from "./spinner.recipe";

/**
 * Augment this interface to register app-level Spinner tones:
 *
 * ```ts
 * declare module "@fishaudio/design/spinner" {
 *   interface SpinnerToneOverrides { invert: true }
 * }
 * ```
 *
 * The classes for a registered tone live in the app theme
 * (`components.Spinner.tones.invert`), never at the call site.
 */
export interface SpinnerToneOverrides {}

export type SpinnerTone = SpinnerRecipeTone | keyof SpinnerToneOverrides;
export type { SpinnerSize, SpinnerSlot };

export interface SpinnerProps extends Omit<
  React.ComponentPropsWithoutRef<"svg">,
  "children"
> {
  /** The box in px, a breakpoint map (`{ base: "24", md: "16" }`) or a theme size preset. */
  size?: FishSize<SpinnerSize>;
  /** The arc colour: the context's `currentColor`, or a text role for a spinner standing alone. */
  tone?: SpinnerTone;
  /** Accessible name. With it the root is `role="status"`; without it the spinner is `aria-hidden`. */
  label?: string;
  /** Per-slot class overrides. `className` targets the root (the svg). */
  classNames?: SlotClasses<SpinnerSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SpinnerSlot>;
}

export interface SpinnerThemeConfig {
  defaultProps?: Pick<SpinnerProps, "size" | "tone">;
  classNames?: SlotClasses<SpinnerSlot>;
  /** Classes for tones registered through `SpinnerToneOverrides`. */
  tones?: Partial<Record<keyof SpinnerToneOverrides, SlotValue<SpinnerSlot>>>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Spinner?: SpinnerThemeConfig;
  }
}

const SPINNER_SIZES = Object.keys(spinnerRecipe.config.variants!.size);

const Spinner = React.forwardRef<SVGSVGElement, SpinnerProps>(
  function Spinner(props, ref) {
    const config = useComponentConfig("Spinner");
    const {
      size: sizeProp,
      tone = config.defaultProps?.tone ?? "inherit",
      label,
      className,
      classNames,
      override,
      ...rest
    } = props;

    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "16",
      SPINNER_SIZES,
    );
    const classes = spinnerRecipe(
      { size, tone: tone as SpinnerRecipeTone },
      {
        extend: config.tones
          ? { tone: config.tones as Record<string, SlotValue<SpinnerSlot>> }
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
      <SpinnerGlyph
        aria-hidden={label == null ? true : undefined}
        {...rest}
        ref={ref}
        role={label == null ? rest.role : "status"}
        aria-label={label ?? rest["aria-label"]}
        className={classes.root}
        arcClassName={classes.arc}
        data-fish-component="Spinner"
        data-size={responsiveAttr(size)}
        data-tone={tone}
      />
    );
  },
);

export { Spinner, spinnerRecipe };

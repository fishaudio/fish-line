import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as React from "react";

import { SpinnerGlyph } from "../spinner/spinner-glyph";
import type { SlotClasses } from "../system/recipe";
import { responsiveAttr } from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  switchRecipe,
  type SwitchSize,
  type SwitchSlot,
} from "./switch.recipe";

export type { SwitchSize, SwitchSlot };

export interface SwitchProps extends React.ComponentPropsWithoutRef<
  typeof SwitchPrimitive.Root
> {
  /** Figma `Size`: the track height in px. 16 uses an oval thumb. */
  size?: FishSize<SwitchSize>;
  /** Pending feedback: disabled, `aria-busy`, a spinner in the thumb; the value and thumb position stay. */
  loading?: boolean;
  /** Per-slot class overrides. `className` targets the root (track). */
  classNames?: SlotClasses<SwitchSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SwitchSlot>;
}

export interface SwitchThemeConfig {
  defaultProps?: Pick<SwitchProps, "size">;
  classNames?: SlotClasses<SwitchSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Switch?: SwitchThemeConfig;
  }
}

const SWITCH_SIZES = Object.keys(switchRecipe.config.variants!.size);

const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  function Switch(props, ref) {
    const config = useComponentConfig("Switch");
    const {
      size: sizeProp,
      loading = false,
      className,
      classNames,
      override,
      disabled,
      ...rest
    } = props;

    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "24",
      SWITCH_SIZES,
    );
    const classes = switchRecipe(
      { size },
      {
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
      <SwitchPrimitive.Root
        {...rest}
        ref={ref}
        className={classes.root}
        disabled={disabled || loading}
        aria-busy={loading || rest["aria-busy"]}
        data-fish-component="Switch"
        data-size={responsiveAttr(size)}
        data-loading={loading || undefined}
      >
        <SwitchPrimitive.Thumb data-slot="thumb" className={classes.thumb}>
          {loading ? (
            <SpinnerGlyph
              aria-hidden="true"
              data-slot="spinner"
              className={classes.spinner}
            />
          ) : null}
        </SwitchPrimitive.Thumb>
      </SwitchPrimitive.Root>
    );
  },
);

export { Switch, switchRecipe };

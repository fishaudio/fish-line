import * as LabelPrimitive from "@radix-ui/react-label";
import * as React from "react";

import { responsiveAttr, type SlotClasses } from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import { labelRecipe, type LabelSize, type LabelSlot } from "./label.recipe";

export type { LabelSize, LabelSlot };

export interface LabelProps extends Omit<
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>,
  "asChild"
> {
  /** Figma `Size`: Default (Onest 14/20) or Small (Onest 12/16); `large` (16/24) is the label of a 48px field. A breakpoint map or a theme size preset. */
  size?: FishSize<LabelSize>;
  /** Figma `*`: the danger asterisk hanging left of the row. Decorative; expose the requirement on the control. */
  required?: boolean;
  /** Figma `Info`: a 14px affordance after the text, an `aria-hidden` icon or a tooltip trigger. */
  info?: React.ReactNode;
  /** Figma `Option`: Lato 12/16 helper copy after the title; part of the accessible name. */
  annotation?: React.ReactNode;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<LabelSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<LabelSlot>;
}

export interface LabelThemeConfig {
  defaultProps?: Pick<LabelProps, "size">;
  classNames?: SlotClasses<LabelSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Label?: LabelThemeConfig;
  }
}

const LABEL_SIZES = Object.keys(labelRecipe.config.variants!.size);

const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  function Label(props, ref) {
    const config = useComponentConfig("Label");
    const {
      size: sizeProp,
      required = false,
      info,
      annotation,
      className,
      classNames,
      override,
      children,
      ...rest
    } = props;

    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "default",
      LABEL_SIZES,
    );
    const classes = labelRecipe(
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
      <LabelPrimitive.Root
        {...rest}
        ref={ref}
        className={classes.root}
        data-fish-component="Label"
        data-size={responsiveAttr(size)}
        data-required={required || undefined}
      >
        {required ? (
          <span
            data-slot="required"
            aria-hidden="true"
            className={classes.required}
          >
            <svg
              viewBox="0 0 8 8"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.25}
              strokeLinecap="round"
            >
              <path d="M4 1v6M1.4 2.5l5.2 3M6.6 2.5l-5.2 3" />
            </svg>
          </span>
        ) : null}
        <span data-slot="label" className={classes.label}>
          {children}
          {info != null ? (
            <span data-slot="info" className={classes.info}>
              {info}
            </span>
          ) : null}
        </span>
        {annotation != null ? (
          <span data-slot="annotation" className={classes.annotation}>
            {annotation}
          </span>
        ) : null}
      </LabelPrimitive.Root>
    );
  },
);

export { Label, labelRecipe };

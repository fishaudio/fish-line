import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";
import * as React from "react";

import { splitRootAttributes } from "../system/attributes";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import { checkboxRecipe, type CheckboxSlot } from "./checkbox.recipe";

export type { CheckboxSlot };

export interface CheckboxProps extends React.ComponentPropsWithoutRef<
  typeof CheckboxPrimitive.Root
> {
  /**
   * Figma `Option`: the label text. With children the root is a `<label>`
   * wrapping the control, so the text toggles and names it; without children
   * only the control renders and the caller names it.
   */
  children?: React.ReactNode;
  /**
   * Per-slot class overrides. `className` targets the root: the label row,
   * or the control when there is no label.
   */
  classNames?: SlotClasses<CheckboxSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<CheckboxSlot>;
}

export interface CheckboxThemeConfig {
  classNames?: SlotClasses<CheckboxSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Checkbox?: CheckboxThemeConfig;
  }
}

const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  function Checkbox(props, ref) {
    const config = useComponentConfig("Checkbox");
    const { className, classNames, override, children, disabled, ...rest } =
      props;
    const labelled = children != null;
    const classes = checkboxRecipe(
      {},
      {
        classNames: {
          ...config.classNames,
          ...classNames,
          root: [config.classNames?.root, classNames?.root, className]
            .filter(Boolean)
            .join(" "),
          control: [
            config.classNames?.control,
            classNames?.control,
            labelled ? undefined : className,
          ]
            .filter(Boolean)
            .join(" "),
        },
        override,
      },
    );
    const attributes = splitRootAttributes(rest);

    const control = (
      <CheckboxPrimitive.Root
        {...attributes.control}
        {...(labelled ? {} : attributes.root)}
        ref={ref}
        disabled={disabled}
        className={classes.control}
        data-slot="control"
        data-fish-component={labelled ? undefined : "Checkbox"}
      >
        <CheckboxPrimitive.Indicator
          data-slot="indicator"
          className={classes.indicator}
        >
          <Check data-icon="check" aria-hidden="true" />
          <Minus data-icon="minus" aria-hidden="true" />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
    );

    if (!labelled) return control;
    return (
      <label
        {...attributes.root}
        className={classes.root}
        data-fish-component="Checkbox"
        data-disabled={disabled || undefined}
      >
        {control}
        <span data-slot="label" className={classes.label}>
          {children}
        </span>
      </label>
    );
  },
);

export { Checkbox, checkboxRecipe };

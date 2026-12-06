import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import * as React from "react";

import { splitRootAttributes } from "../system/attributes";
import { cn, cnOverride } from "../system/cn";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  type RadioGroupOrientation,
  radioGroupRecipe,
  type RadioGroupSlot,
} from "./radio-group.recipe";

export type { RadioGroupOrientation, RadioGroupSlot };

export interface RadioGroupProps extends Omit<
  React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Root>,
  "orientation"
> {
  /**
   * Layout and arrow-key axis. The default stacks items with an 8px gap;
   * `horizontal` renders the Figma `Radio-group` row (16px gap, 6px vertical
   * padding).
   */
  orientation?: RadioGroupOrientation;
  /** Per-slot class overrides for the group and every item. `className` targets the root. */
  classNames?: SlotClasses<RadioGroupSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<RadioGroupSlot>;
}

export interface RadioGroupItemProps extends React.ComponentPropsWithoutRef<
  typeof RadioGroupPrimitive.Item
> {
  /**
   * Figma `Option`: the label text. With children the item is a `<label>`
   * wrapping the control, so the text selects and names it; without children
   * only the control renders and the caller names it.
   */
  children?: React.ReactNode;
  /**
   * Per-slot class overrides for this item. `className` targets the item
   * root: the label row, or the control when there is no label.
   */
  classNames?: SlotClasses<Exclude<RadioGroupSlot, "root">>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<Exclude<RadioGroupSlot, "root">>;
}

export interface RadioGroupThemeConfig {
  defaultProps?: Pick<RadioGroupProps, "orientation">;
  classNames?: SlotClasses<RadioGroupSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    RadioGroup?: RadioGroupThemeConfig;
  }
}

interface RadioGroupContextValue {
  classes: Record<RadioGroupSlot, string>;
  disabled?: boolean;
}

const RadioGroupContext = React.createContext<RadioGroupContextValue>({
  classes: radioGroupRecipe(),
});

const RadioGroup = React.forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Root>,
  RadioGroupProps
>(function RadioGroup(props, ref) {
  const config = useComponentConfig("RadioGroup");
  const {
    orientation = config.defaultProps?.orientation,
    disabled,
    className,
    classNames,
    override,
    ...rest
  } = props;
  const classes = radioGroupRecipe(
    { orientation: orientation ?? "vertical" },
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
  const ctx = React.useMemo(() => ({ classes, disabled }), [classes, disabled]);
  return (
    <RadioGroupContext.Provider value={ctx}>
      <RadioGroupPrimitive.Root
        {...rest}
        ref={ref}
        disabled={disabled}
        orientation={orientation}
        className={classes.root}
        data-fish-component="RadioGroup"
      />
    </RadioGroupContext.Provider>
  );
});

const RadioGroupItem = React.forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Item>,
  RadioGroupItemProps
>(function RadioGroupItem(props, ref) {
  const { className, classNames, override, children, disabled, ...rest } =
    props;
  const { classes, disabled: groupDisabled } =
    React.useContext(RadioGroupContext);
  const isDisabled = Boolean(groupDisabled || disabled);
  const labelled = children != null;
  const attributes = splitRootAttributes(rest);

  const control = (
    <RadioGroupPrimitive.Item
      {...attributes.control}
      {...(labelled ? {} : attributes.root)}
      ref={ref}
      disabled={isDisabled}
      className={cnOverride(
        cn(
          classes.control,
          classNames?.control,
          labelled ? undefined : className,
        ),
        override?.control,
      )}
      data-slot="control"
      data-fish-component={labelled ? undefined : "RadioGroupItem"}
    />
  );

  if (!labelled) return control;
  return (
    <label
      {...attributes.root}
      className={cnOverride(
        cn(classes.item, classNames?.item, className),
        override?.item,
      )}
      data-fish-component="RadioGroupItem"
      data-disabled={isDisabled || undefined}
    >
      {control}
      <span
        data-slot="label"
        className={cnOverride(
          cn(classes.label, classNames?.label),
          override?.label,
        )}
      >
        {children}
      </span>
    </label>
  );
});

export { RadioGroup, RadioGroupItem, radioGroupRecipe };

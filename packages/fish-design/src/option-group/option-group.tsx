import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { Check } from "lucide-react";
import * as React from "react";

import { cn, cnOverride } from "../system/cn";
import {
  isResponsiveMap,
  type Responsive,
  responsiveAttr,
  type SlotClasses,
} from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  type OptionGroupOrientation,
  optionGroupRecipe,
  type OptionGroupSlot,
  type OptionGroupType,
} from "./option-group.recipe";

export type { OptionGroupOrientation, OptionGroupSlot, OptionGroupType };

interface OptionGroupSharedProps {
  /** Figma `Direction`: `vertical` (stacked cards) or `horizontal` (equal-width row). */
  orientation?: Responsive<OptionGroupOrientation>;
  /** Disable every option card in the group. */
  disabled?: boolean;
  /** Whether option cards render their selection indicator (Figma `Check`, default `true`). */
  showIndicator?: boolean;
  /** Form field name forwarded to underlying inputs. */
  name?: string;
  /** Per-slot class overrides for the group and its items. `className` targets the root. */
  classNames?: SlotClasses<OptionGroupSlot>;
  /** Escape hatch: replaces the recipe's whole property family per slot. */
  override?: SlotClasses<OptionGroupSlot>;
}

export interface OptionGroupSingleProps
  extends
    OptionGroupSharedProps,
    Omit<
      React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Root>,
      | "type"
      | "orientation"
      | "disabled"
      | "name"
      | "value"
      | "defaultValue"
      | "onValueChange"
    > {
  /** Single-choice mode (`role="radiogroup"`, roving focus and arrow keys). */
  type?: "single";
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}

export interface OptionGroupMultipleProps
  extends
    OptionGroupSharedProps,
    Omit<React.ComponentPropsWithoutRef<"div">, "defaultValue" | "onChange"> {
  /** Multi-choice mode (`role="group"` with checkbox cards). */
  type: "multiple";
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
}

export type OptionGroupProps =
  | OptionGroupSingleProps
  | OptionGroupMultipleProps;

export interface OptionGroupItemProps extends Omit<
  React.ComponentPropsWithoutRef<"button">,
  "type" | "value" | "title" | "onChange"
> {
  /** Unique option value within the group. */
  value: string;
  /** Figma `Text`: primary option heading. */
  title?: React.ReactNode;
  /** Figma `Description`: supporting explanation below the title. */
  description?: React.ReactNode;
  /** Leading icon or media rendered before the text column. */
  icon?: React.ReactNode;
  /** Figma `Slot-right`: trailing badge, price or metadata in the title row. */
  addonRight?: React.ReactNode;
  /** Figma `Slot-below`: extra content rendered beneath the description. */
  addonBelow?: React.ReactNode;
  /** Override group-level `showIndicator` for this card. */
  showIndicator?: boolean;
  /** Per-slot class overrides for this item. `className` targets the card root. */
  classNames?: SlotClasses<Exclude<OptionGroupSlot, "root">>;
  /** Escape hatch: replaces the recipe's whole property family per slot. */
  override?: SlotClasses<Exclude<OptionGroupSlot, "root">>;
}

export interface OptionGroupThemeConfig {
  defaultProps?: Pick<OptionGroupSharedProps, "orientation" | "showIndicator">;
  classNames?: SlotClasses<OptionGroupSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    OptionGroup?: OptionGroupThemeConfig;
  }
}

interface OptionGroupContextValue {
  type: OptionGroupType;
  classes: Record<OptionGroupSlot, string>;
  override?: SlotClasses<OptionGroupSlot>;
  disabled?: boolean;
  showIndicator: boolean;
  name?: string;
  multipleValues: readonly string[];
  toggleMultiple?: (itemValue: string, checked: boolean) => void;
}

const OptionGroupContext = React.createContext<OptionGroupContextValue>({
  type: "single",
  classes: optionGroupRecipe(),
  showIndicator: true,
  multipleValues: [],
});

const OptionGroup = React.forwardRef<HTMLDivElement, OptionGroupProps>(
  function OptionGroup(props, ref) {
    const config = useComponentConfig("OptionGroup");
    const orientation =
      props.orientation ?? config.defaultProps?.orientation ?? "vertical";
    const showIndicator =
      props.showIndicator ?? config.defaultProps?.showIndicator ?? true;
    const mode: OptionGroupType =
      props.type === "multiple" ? "multiple" : "single";

    const [uncontrolledMultiple, setUncontrolledMultiple] = React.useState<
      string[]
    >(() => (props.type === "multiple" ? (props.defaultValue ?? []) : []));

    const multipleValues =
      props.type === "multiple"
        ? (props.value ?? uncontrolledMultiple)
        : uncontrolledMultiple;

    const onMultipleChange =
      props.type === "multiple" ? props.onValueChange : undefined;
    const isControlledMultiple =
      props.type === "multiple" && props.value !== undefined;

    const toggleMultiple = React.useCallback(
      (itemValue: string, checked: boolean) => {
        const next = checked
          ? multipleValues.includes(itemValue)
            ? [...multipleValues]
            : [...multipleValues, itemValue]
          : multipleValues.filter((v) => v !== itemValue);
        if (!isControlledMultiple) {
          setUncontrolledMultiple(next);
        }
        onMultipleChange?.(next);
      },
      [isControlledMultiple, multipleValues, onMultipleChange],
    );

    const classes = optionGroupRecipe(
      { orientation, type: mode },
      {
        classNames: {
          ...config.classNames,
          ...props.classNames,
          root: [
            config.classNames?.root,
            props.classNames?.root,
            props.className,
          ]
            .filter(Boolean)
            .join(" "),
        },
        override: props.override,
      },
    );

    const ctx = React.useMemo<OptionGroupContextValue>(
      () => ({
        type: mode,
        classes,
        override: props.override,
        disabled: props.disabled,
        showIndicator,
        name: props.name,
        multipleValues,
        toggleMultiple,
      }),
      [
        mode,
        classes,
        props.override,
        props.disabled,
        showIndicator,
        props.name,
        multipleValues,
        toggleMultiple,
      ],
    );

    if (props.type === "multiple") {
      const {
        type: _type,
        value: _value,
        defaultValue: _defaultValue,
        onValueChange: _onValueChange,
        orientation: _orientation,
        disabled,
        showIndicator: _showIndicator,
        name: _name,
        className: _className,
        classNames: _classNames,
        override: _override,
        ...rest
      } = props;
      return (
        <OptionGroupContext.Provider value={ctx}>
          <div
            {...rest}
            ref={ref}
            role="group"
            aria-disabled={disabled || undefined}
            data-fish-component="OptionGroup"
            data-slot="root"
            data-type="multiple"
            data-orientation={responsiveAttr(orientation)}
            className={classes.root}
          />
        </OptionGroupContext.Provider>
      );
    }

    const {
      type: _type,
      orientation: _orientation,
      showIndicator: _showIndicator,
      className: _className,
      classNames: _classNames,
      override: _override,
      ...singleRest
    } = props;
    const radixOrientation = isResponsiveMap(orientation)
      ? undefined
      : orientation;

    return (
      <OptionGroupContext.Provider value={ctx}>
        <RadioGroupPrimitive.Root
          {...singleRest}
          ref={ref}
          orientation={radixOrientation}
          data-fish-component="OptionGroup"
          data-slot="root"
          data-type="single"
          data-orientation={responsiveAttr(orientation)}
          className={classes.root}
        />
      </OptionGroupContext.Provider>
    );
  },
);
OptionGroup.displayName = "OptionGroup";

const OptionGroupItem = React.forwardRef<
  HTMLButtonElement,
  OptionGroupItemProps
>(function OptionGroupItem(
  {
    value,
    title,
    description,
    icon,
    addonRight,
    addonBelow,
    showIndicator: showIndicatorProp,
    disabled: disabledProp,
    children,
    className,
    classNames,
    override,
    "aria-labelledby": ariaLabelledBy,
    "aria-describedby": ariaDescribedBy,
    ...props
  },
  ref,
) {
  const ctx = React.useContext(OptionGroupContext);
  const titleId = React.useId();
  const descId = React.useId();
  const disabled = Boolean(ctx.disabled || disabledProp);
  const showIndicator = showIndicatorProp ?? ctx.showIndicator;

  const slotClass = <S extends Exclude<OptionGroupSlot, "root">>(
    slot: S,
    extra?: string,
  ) =>
    cnOverride(
      cn(ctx.classes[slot], classNames?.[slot], extra),
      override?.[slot] ?? ctx.override?.[slot],
    );

  const hasHeader = title != null || addonRight != null;

  const cardInner = (checked?: boolean) => (
    <>
      {showIndicator ? (
        <span data-slot="indicatorWrap" className={slotClass("indicatorWrap")}>
          <span
            aria-hidden="true"
            data-slot="indicator"
            className={slotClass("indicator")}
          >
            {ctx.type === "multiple" && checked ? (
              <Check className="size-3 stroke-[2.5]" />
            ) : null}
          </span>
        </span>
      ) : null}
      {icon != null ? (
        <span aria-hidden="true" data-slot="icon" className={slotClass("icon")}>
          {icon}
        </span>
      ) : null}
      <span data-slot="body" className={slotClass("body")}>
        {hasHeader ? (
          <span data-slot="header" className={slotClass("header")}>
            {title != null ? (
              <span
                id={titleId}
                data-slot="title"
                className={slotClass("title")}
              >
                {title}
              </span>
            ) : null}
            {addonRight != null ? (
              <span data-slot="addonRight" className={slotClass("addonRight")}>
                {addonRight}
              </span>
            ) : null}
          </span>
        ) : null}
        {description != null ? (
          <span
            id={descId}
            data-slot="description"
            className={slotClass("description")}
          >
            {description}
          </span>
        ) : null}
        {addonBelow != null ? (
          <span data-slot="addonBelow" className={slotClass("addonBelow")}>
            {addonBelow}
          </span>
        ) : null}
        {children}
      </span>
    </>
  );

  const labelledBy = ariaLabelledBy ?? (title != null ? titleId : undefined);
  const describedBy =
    ariaDescribedBy ?? (description != null ? descId : undefined);

  if (ctx.type === "multiple") {
    const checked = ctx.multipleValues.includes(value);
    return (
      <CheckboxPrimitive.Root
        {...props}
        ref={ref}
        name={ctx.name}
        value={value}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => ctx.toggleMultiple?.(value, next === true)}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        data-fish-component="OptionGroupItem"
        data-slot="item"
        className={slotClass("item", className)}
      >
        {cardInner(checked)}
      </CheckboxPrimitive.Root>
    );
  }

  return (
    <RadioGroupPrimitive.Item
      {...props}
      ref={ref}
      value={value}
      disabled={disabled}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      data-fish-component="OptionGroupItem"
      data-slot="item"
      className={slotClass("item", className)}
    >
      {cardInner(false)}
    </RadioGroupPrimitive.Item>
  );
});
OptionGroupItem.displayName = "OptionGroupItem";

export { OptionGroup, OptionGroupItem, optionGroupRecipe };

import { Check, ChevronDown, X } from "lucide-react";
import * as React from "react";
import { useMediaQuery } from "usehooks-ts";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../dropdown-menu/dropdown-menu";
import { responsiveAttr, type SlotClasses } from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  filterChipRecipe,
  type FilterChipSize,
  type FilterChipSlot,
} from "./chip.recipe";
import { useFilterChipMotion } from "./filter-chip-motion";

export type { FilterChipSize, FilterChipSlot };

export interface FilterChipProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "className" | "disabled" | "value"
> {
  /** The field; alone or with the value it is the trigger's accessible name and title. */
  label: string;
  /** Undefined means unfiltered; an empty string is a value. Formatting and counts belong to the caller. */
  valueLabel?: string;
  /** Accessible name of the × button. */
  clearLabel: string;
  onClear: () => void;
  disabled?: boolean;
  /** Figma `Size` in px, a breakpoint map (`{ base: "24", md: "32" }`) or a theme size preset. */
  size?: FishSize<FilterChipSize>;
  /** Layout only, on the outer wrapper: the chip owns its internal geometry and state styles. */
  className?: string;
  /** Disable for hidden layout measurements. */
  animateChanges?: boolean;
  "data-mascot-anchor"?: string;
  /** The actual menu button, for focus and explicit assistant activation. */
  triggerRef?: React.Ref<HTMLButtonElement>;
  /** DropdownMenu items; omitted renders no menu. */
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The menu's class (width); the same as `classNames.menu`. */
  menuClassName?: string;
  /** Per-slot class overrides. `className` targets the root wrapper. */
  classNames?: SlotClasses<FilterChipSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<FilterChipSlot>;
}

export interface FilterChipThemeConfig {
  defaultProps?: Pick<FilterChipProps, "size" | "animateChanges">;
  classNames?: SlotClasses<FilterChipSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    FilterChip?: FilterChipThemeConfig;
  }
}

const FILTER_CHIP_SIZES = Object.keys(filterChipRecipe.config.variants!.size);

/** Shared filter trigger and menu; callers own data and filtering rules. */
const FilterChip = React.forwardRef<HTMLDivElement, FilterChipProps>(
  function FilterChip(props, ref) {
    const config = useComponentConfig("FilterChip");
    const {
      label,
      valueLabel,
      clearLabel,
      onClear,
      disabled = false,
      size: sizeProp,
      className,
      animateChanges = config.defaultProps?.animateChanges ?? true,
      triggerRef,
      children,
      open,
      onOpenChange,
      menuClassName,
      classNames,
      override,
      ...rest
    } = props;
    const [internalOpen, setInternalOpen] = React.useState(false);
    const changeOpen = (next: boolean) => {
      setInternalOpen(next);
      onOpenChange?.(next);
    };
    const selected = valueLabel !== undefined;
    const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
    const [pointer, setPointer] = React.useState(false);
    const instant = !animateChanges || reduceMotion || !pointer;
    const rootRef = React.useRef<HTMLDivElement>(null);
    useFilterChipMotion(rootRef, valueLabel, instant);
    const setRootRef = (node: HTMLDivElement | null) => {
      rootRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    };

    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "32",
      FILTER_CHIP_SIZES,
    );
    const join = (...values: Array<string | false | undefined>) =>
      values.filter(Boolean).join(" ");
    const classes = filterChipRecipe(
      { size, selected },
      {
        classNames: {
          ...config.classNames,
          ...classNames,
          root: join(
            config.classNames?.root,
            classNames?.root,
            className,
            instant && "[&_*]:!transition-none",
          ),
          menu: join(
            config.classNames?.menu,
            classNames?.menu,
            menuClassName,
            instant && "[&_*]:!transition-none",
          ),
        },
        override,
      },
    );
    const name = selected ? `${label}: ${valueLabel}` : label;

    return (
      <DropdownMenu
        open={!disabled && (open ?? internalOpen)}
        onOpenChange={changeOpen}
      >
        <div
          ref={setRootRef}
          data-fish-component="FilterChip"
          data-mascot="ignore"
          data-size={responsiveAttr(size)}
          data-selected={selected || undefined}
          data-disabled={disabled || undefined}
          onPointerDownCapture={() => setPointer(true)}
          onKeyDownCapture={() => setPointer(false)}
          className={classes.root}
        >
          <DropdownMenuTrigger
            {...rest}
            ref={triggerRef}
            data-slot="trigger"
            disabled={disabled}
            aria-label={name}
            title={name}
            className={classes.trigger}
          >
            {selected ? (
              <span
                aria-hidden="true"
                data-slot="clear-space"
                className={classes.clearSpace}
              />
            ) : null}
            <span data-slot="text" className={classes.text}>
              <span data-slot="label" className={classes.label}>
                {label}
              </span>
              {selected ? (
                <>
                  <span
                    aria-hidden="true"
                    data-slot="divider"
                    className={classes.divider}
                  />
                  <span
                    data-slot="value"
                    className={classes.value}
                    title={valueLabel}
                  >
                    {valueLabel}
                  </span>
                </>
              ) : null}
            </span>
            <span data-slot="chevron" className={classes.chevron}>
              <ChevronDown
                aria-hidden="true"
                className="transition-transform duration-150 ease-out group-data-[state=open]:rotate-180 motion-reduce:transition-none"
              />
            </span>
          </DropdownMenuTrigger>
          <button
            type="button"
            data-slot="clear"
            aria-label={clearLabel}
            aria-hidden={!selected}
            disabled={disabled || !selected}
            tabIndex={selected && !disabled ? 0 : -1}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              rootRef.current
                ?.querySelector<HTMLElement>('[data-slot="trigger"]')
                ?.focus();
              changeOpen(false);
              onClear();
            }}
            className={classes.clear}
          >
            <X aria-hidden="true" />
          </button>
          {children ? (
            <DropdownMenuContent
              align="start"
              style={
                instant
                  ? { animationDuration: "0s", transition: "none" }
                  : undefined
              }
              className={classes.menu}
            >
              {children}
            </DropdownMenuContent>
          ) : null}
        </div>
      </DropdownMenu>
    );
  },
);

export interface FilterChipOption<Value> {
  value: Value;
  label: string;
  disabled?: boolean;
}

export interface FilterChipSelectProps<Value extends string> extends Omit<
  FilterChipProps,
  "children" | "valueLabel" | "onClear"
> {
  options: readonly FilterChipOption<Value>[];
  value: Value | null;
  onValueChange: (value: Value | null) => void;
  /** Sound Effects toggles a selected option off; History keeps it selected. */
  toggleable?: boolean;
  /** Optional explicit menu choice for the unfiltered (null) state. */
  emptyOptionLabel?: string;
}

function FilterChipSelect<Value extends string>({
  options,
  value,
  onValueChange,
  toggleable = false,
  emptyOptionLabel,
  ...props
}: FilterChipSelectProps<Value>) {
  const items: readonly FilterChipOption<Value | null>[] =
    emptyOptionLabel === undefined
      ? options
      : [{ value: null, label: emptyOptionLabel }, ...options];
  return (
    <FilterChip
      {...props}
      valueLabel={
        value === null
          ? undefined
          : (options.find((option) => option.value === value)?.label ?? value)
      }
      onClear={() => onValueChange(null)}
    >
      {items.map((option) => (
        <DropdownMenuItem
          key={JSON.stringify(option.value)}
          role="menuitemradio"
          aria-checked={value === option.value}
          selected={value === option.value}
          disabled={option.disabled}
          slotRight={
            value === option.value ? (
              <Check aria-hidden="true" className="size-4" />
            ) : undefined
          }
          onSelect={() =>
            onValueChange(
              toggleable && value === option.value ? null : option.value,
            )
          }
        >
          {option.label}
        </DropdownMenuItem>
      ))}
    </FilterChip>
  );
}

/** @deprecated Use `FilterChip`. */
const ToolFilterChip = FilterChip;
/** @deprecated Use `FilterChipSelect`. */
const ToolFilterChipSelect = FilterChipSelect;
/** @deprecated Use `FilterChipProps`. */
export type ToolFilterChipProps = FilterChipProps;
/** @deprecated Use `FilterChipSelectProps`. */
export type ToolFilterChipSelectProps<Value extends string> =
  FilterChipSelectProps<Value>;
/** @deprecated Use `FilterChipOption`. */
export type ToolFilterChipOption<Value> = FilterChipOption<Value>;

export {
  FilterChip,
  filterChipRecipe,
  FilterChipSelect,
  ToolFilterChip,
  ToolFilterChipSelect,
};

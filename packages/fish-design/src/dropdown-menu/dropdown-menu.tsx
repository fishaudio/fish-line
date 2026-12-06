import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight } from "lucide-react";
import * as React from "react";

import { cn } from "../system/cn";
import { FitText, useMenuLabelWrap } from "../system/fit-text";
import { useOverlayLayer } from "../system/overlay-layer";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig, useForcedLightTheme } from "../system/theme";
import {
  dropdownMenuClasses,
  dropdownMenuRecipe,
  type DropdownMenuSelectionAppearance,
  type DropdownMenuSlot,
} from "./dropdown-menu.recipe";

export type { DropdownMenuSelectionAppearance, DropdownMenuSlot };

/** The two colour families the former `variant` prop named; `destructive` is the Figma property. */
export type DropdownMenuItemVariant = "default" | "destructive";

export interface DropdownMenuContentProps extends React.ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitive.Content
> {
  /** The menu takes its trigger's width instead of the design's 200px default. */
  matchTriggerWidth?: boolean;
  container?: React.ComponentProps<
    typeof DropdownMenuPrimitive.Portal
  >["container"];
  /** Per-slot class overrides (`content`, `viewport`). `className` targets `content`. */
  classNames?: SlotClasses<DropdownMenuSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<DropdownMenuSlot>;
}

export interface DropdownMenuSubContentProps extends React.ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitive.SubContent
> {
  classNames?: SlotClasses<DropdownMenuSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<DropdownMenuSlot>;
}

interface MenuRowProps {
  /** Figma `Icon Left`: content of the 20px leading slot, a 16px icon. */
  iconLeft?: React.ReactNode;
  /** Per-slot class overrides. `className` targets the row (`item`). */
  classNames?: SlotClasses<DropdownMenuSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<DropdownMenuSlot>;
}

export interface DropdownMenuItemProps
  extends
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item>,
    MenuRowProps {
  /** Figma `Destructive`: danger foreground, danger background on highlight. */
  destructive?: boolean;
  /** @deprecated Use `destructive`; `variant="destructive"` is `destructive`. */
  variant?: DropdownMenuItemVariant;
  /** Figma `State=selected`: a caller-owned persistent selection (`fill/weak`). */
  selected?: boolean;
  /** `multiple` keeps a selected row distinguishable under highlight (`fill/default`). */
  selectionAppearance?: DropdownMenuSelectionAppearance;
  /** Figma `Show Description`: supporting copy under the label (Description/12). */
  description?: React.ReactNode;
  /** Figma `Slot Right`: a trailing non-interactive visual (shortcut, check, badge). */
  slotRight?: React.ReactNode;
  /** Figma `Slot Bottom`: a full-width row under the label (tags). */
  slotBottom?: React.ReactNode;
}

export interface DropdownMenuCheckboxItemProps
  extends
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>,
    MenuRowProps {
  /** Replaces the 16px check in the indicator slot (an indeterminate minus). */
  indicator?: React.ReactNode;
  selectionAppearance?: DropdownMenuSelectionAppearance;
}

export interface DropdownMenuRadioItemProps
  extends
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioItem>,
    MenuRowProps {}

export interface DropdownMenuSubTriggerProps
  extends
    React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.SubTrigger>,
    MenuRowProps {
  /** Render the trailing chevron; `false` when the content already shows a submenu affordance. */
  showChevron?: boolean;
}

export interface DropdownMenuLabelProps extends React.ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitive.Label
> {
  classNames?: SlotClasses<DropdownMenuSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<DropdownMenuSlot>;
}

export interface DropdownMenuSeparatorProps extends React.ComponentPropsWithoutRef<
  typeof DropdownMenuPrimitive.Separator
> {
  classNames?: SlotClasses<DropdownMenuSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<DropdownMenuSlot>;
}

export interface DropdownMenuThemeConfig {
  defaultProps?: Pick<
    DropdownMenuContentProps,
    "sideOffset" | "matchTriggerWidth"
  >;
  classNames?: SlotClasses<DropdownMenuSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    DropdownMenu?: DropdownMenuThemeConfig;
  }
}

function useMenuClasses(
  props: Parameters<typeof dropdownMenuRecipe>[0],
  classNames?: SlotClasses<DropdownMenuSlot>,
  override?: SlotClasses<DropdownMenuSlot>,
) {
  const config = useComponentConfig("DropdownMenu");
  const merged: SlotClasses<DropdownMenuSlot> = { ...config.classNames };
  for (const [slot, value] of Object.entries(classNames ?? {}) as Array<
    [DropdownMenuSlot, string | undefined]
  >) {
    merged[slot] = cn(merged[slot], value);
  }
  return dropdownMenuRecipe(props, { classNames: merged, override });
}

/** A row's text: one truncating line, or up to two wrapping lines inside a MenuLabelWrapProvider. */
function MenuLabel({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const wrap = useMenuLabelWrap();
  return (
    <FitText
      kind={wrap ? "label" : "chip"}
      data-slot="label"
      className={className}
    >
      {children}
    </FitText>
  );
}

const DropdownMenu = DropdownMenuPrimitive.Root;

/** Unstyled: each caller owns its trigger (a Button, an avatar, a chip). */
const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

const DropdownMenuPortal = DropdownMenuPrimitive.Portal;

const DropdownMenuSub = DropdownMenuPrimitive.Sub;

const DropdownMenuGroup = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.Group>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Group>
>(function DropdownMenuGroup({ className, ...props }, ref) {
  const classes = useMenuClasses({});
  return (
    <DropdownMenuPrimitive.Group
      ref={ref}
      data-slot="group"
      className={cn(classes.group, className)}
      {...props}
    />
  );
});

const DropdownMenuRadioGroup = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.RadioGroup>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.RadioGroup>
>(function DropdownMenuRadioGroup({ className, ...props }, ref) {
  const classes = useMenuClasses({});
  return (
    <DropdownMenuPrimitive.RadioGroup
      ref={ref}
      data-slot="group"
      className={cn(classes.group, className)}
      {...props}
    />
  );
});

const DropdownMenuContent = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.Content>,
  DropdownMenuContentProps
>(function DropdownMenuContent(props, ref) {
  const config = useComponentConfig("DropdownMenu");
  const {
    className,
    classNames,
    override,
    matchTriggerWidth = config.defaultProps?.matchTriggerWidth ?? false,
    sideOffset = config.defaultProps?.sideOffset ?? 4,
    style,
    container,
    onInteractOutside,
    children,
    ...rest
  } = props;
  const classes = useMenuClasses({ matchTriggerWidth }, classNames, override);
  const overlayLayer = useOverlayLayer();
  return (
    <DropdownMenuPrimitive.Portal container={container}>
      <DropdownMenuPrimitive.Content
        data-semantic-v2-force-light={useForcedLightTheme()}
        ref={ref}
        sideOffset={sideOffset}
        // A host can mark elements that must not dismiss the menu, such as a
        // guide card that sits beside it: pressing them keeps the menu open.
        onInteractOutside={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest(
              "[data-agent-guide-next], [data-agent-guide-card]",
            )
          ) {
            event.preventDefault();
          }
          onInteractOutside?.(event);
        }}
        // The layer wins over caller classes; a host context wins over both.
        className={cn(classes.content, className, dropdownMenuClasses.layer)}
        style={
          overlayLayer == null ? style : { ...style, zIndex: overlayLayer }
        }
        {...rest}
        data-fish-component="DropdownMenu"
        data-slot="content"
        data-match-trigger-width={matchTriggerWidth || undefined}
      >
        <div data-slot="viewport" className={classes.viewport}>
          {children}
        </div>
      </DropdownMenuPrimitive.Content>
    </DropdownMenuPrimitive.Portal>
  );
});

const DropdownMenuSubContent = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.SubContent>,
  DropdownMenuSubContentProps
>(function DropdownMenuSubContent(props, ref) {
  const { className, classNames, override, style, children, ...rest } = props;
  const classes = useMenuClasses({}, classNames, override);
  const overlayLayer = useOverlayLayer();
  return (
    <DropdownMenuPrimitive.SubContent
      data-semantic-v2-force-light={useForcedLightTheme()}
      ref={ref}
      className={cn(classes.content, className, dropdownMenuClasses.layer)}
      style={overlayLayer == null ? style : { ...style, zIndex: overlayLayer }}
      {...rest}
      data-fish-component="DropdownMenu"
      data-slot="content"
    >
      <div data-slot="viewport" className={classes.viewport}>
        {children}
      </div>
    </DropdownMenuPrimitive.SubContent>
  );
});

const DropdownMenuItem = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.Item>,
  DropdownMenuItemProps
>(function DropdownMenuItem(props, ref) {
  const {
    destructive: destructiveProp,
    variant,
    selected = false,
    selectionAppearance = "default",
    iconLeft,
    description,
    slotRight,
    slotBottom,
    className,
    classNames,
    override,
    children,
    asChild,
    ...rest
  } = props;
  const destructive = destructiveProp ?? variant === "destructive";
  const structured =
    iconLeft != null ||
    description != null ||
    slotRight != null ||
    slotBottom != null;
  const classes = useMenuClasses(
    { destructive, structured, selectionAppearance },
    classNames,
    override,
  );
  const childElement =
    asChild && React.isValidElement<{ children?: React.ReactNode }>(children)
      ? children
      : null;
  const contentChildren = childElement ? childElement.props.children : children;

  const structuredContent = (
    <>
      {iconLeft != null && (
        <span data-slot="icon" className={classes.icon}>
          {iconLeft}
        </span>
      )}
      <span data-slot="text" className={classes.text}>
        <span data-slot="title" className={classes.title}>
          <MenuLabel className={classes.label}>{contentChildren}</MenuLabel>
          {slotRight != null && (
            <span data-slot="slot-right" className={classes.slotRight}>
              {slotRight}
            </span>
          )}
        </span>
        {description != null && (
          <span data-slot="description" className={classes.description}>
            {description}
          </span>
        )}
        {slotBottom != null && (
          <span data-slot="slot-bottom" className={classes.slotBottom}>
            {slotBottom}
          </span>
        )}
      </span>
    </>
  );
  const renderedChildren = structured ? (
    structuredContent
  ) : childElement ? (
    children
  ) : (
    <MenuLabel className={classes.label}>{children}</MenuLabel>
  );

  return (
    <DropdownMenuPrimitive.Item
      ref={ref}
      asChild={asChild}
      className={cn(classes.item, className)}
      {...rest}
      data-slot="item"
      data-destructive={destructive || undefined}
      data-selected={selected || undefined}
      data-selection-appearance={
        selectionAppearance === "multiple" ? "multiple" : undefined
      }
    >
      {childElement && structured
        ? React.cloneElement(childElement, undefined, renderedChildren)
        : renderedChildren}
    </DropdownMenuPrimitive.Item>
  );
});

const DropdownMenuCheckboxItem = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.CheckboxItem>,
  DropdownMenuCheckboxItemProps
>(function DropdownMenuCheckboxItem(props, ref) {
  const {
    className,
    classNames,
    override,
    children,
    checked,
    iconLeft,
    indicator,
    selectionAppearance = "default",
    ...rest
  } = props;
  const classes = useMenuClasses({ selectionAppearance }, classNames, override);
  return (
    <DropdownMenuPrimitive.CheckboxItem
      ref={ref}
      className={cn(classes.item, className)}
      checked={checked}
      {...rest}
      data-slot="item"
      data-selected={
        selectionAppearance === "multiple" && checked === true
          ? true
          : undefined
      }
      data-selection-appearance={
        selectionAppearance === "multiple" ? "multiple" : undefined
      }
    >
      {iconLeft != null && (
        <span data-slot="icon" className={classes.icon}>
          {iconLeft}
        </span>
      )}
      <MenuLabel className={classes.label}>{children}</MenuLabel>
      <span data-slot="indicator" className={classes.indicator}>
        <DropdownMenuPrimitive.ItemIndicator>
          {indicator ?? <Check data-slot="check" className={classes.check} />}
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
    </DropdownMenuPrimitive.CheckboxItem>
  );
});

/** The checked row takes the selected surface; `menuitemradio` and `aria-checked` carry the state, no check slot. */
const DropdownMenuRadioItem = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.RadioItem>,
  DropdownMenuRadioItemProps
>(function DropdownMenuRadioItem(props, ref) {
  const { className, classNames, override, children, iconLeft, ...rest } =
    props;
  const classes = useMenuClasses({}, classNames, override);
  return (
    <DropdownMenuPrimitive.RadioItem
      ref={ref}
      className={cn(classes.item, className)}
      {...rest}
      data-slot="item"
    >
      {iconLeft != null && (
        <span data-slot="icon" className={classes.icon}>
          {iconLeft}
        </span>
      )}
      <MenuLabel className={classes.label}>{children}</MenuLabel>
    </DropdownMenuPrimitive.RadioItem>
  );
});

const DropdownMenuSubTrigger = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.SubTrigger>,
  DropdownMenuSubTriggerProps
>(function DropdownMenuSubTrigger(props, ref) {
  const {
    className,
    classNames,
    override,
    iconLeft,
    showChevron = true,
    children,
    ...rest
  } = props;
  // A text label goes through MenuLabel; custom children keep their layout
  // and the last content child truncates.
  const hasTextLabel =
    typeof children === "string" || typeof children === "number";
  const classes = useMenuClasses(
    {
      customLabel: hasTextLabel ? "none" : showChevron ? "chevron" : "plain",
    },
    classNames,
    override,
  );
  return (
    <DropdownMenuPrimitive.SubTrigger
      ref={ref}
      className={cn(classes.item, className)}
      {...rest}
      data-slot="item"
    >
      {iconLeft != null && (
        <span data-slot="icon" className={classes.icon}>
          {iconLeft}
        </span>
      )}
      {hasTextLabel ? (
        <MenuLabel className={classes.label}>{children}</MenuLabel>
      ) : (
        children
      )}
      {showChevron && (
        <span data-slot="indicator" className={classes.indicator}>
          <ChevronRight data-slot="chevron" className={classes.chevron} />
        </span>
      )}
    </DropdownMenuPrimitive.SubTrigger>
  );
});

/** Figma `Dropdown Menu / GroupTitle`: Body/12 Medium in `text/description`, 8px inset, 6px above and 2px below. */
const DropdownMenuLabel = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.Label>,
  DropdownMenuLabelProps
>(function DropdownMenuLabel(
  { className, classNames, override, ...props },
  ref,
) {
  const classes = useMenuClasses({}, classNames, override);
  return (
    <DropdownMenuPrimitive.Label
      ref={ref}
      data-slot="group-label"
      className={cn(classes.groupLabel, className)}
      {...props}
    />
  );
});

/** Figma `Dropdown Menu / Divider`: a 4px row with a 1px `border/border-light` line inset 8px. */
const DropdownMenuSeparator = React.forwardRef<
  React.ComponentRef<typeof DropdownMenuPrimitive.Separator>,
  DropdownMenuSeparatorProps
>(function DropdownMenuSeparator(
  { className, classNames, override, ...props },
  ref,
) {
  const classes = useMenuClasses({}, classNames, override);
  return (
    <DropdownMenuPrimitive.Separator
      ref={ref}
      data-slot="separator"
      className={cn(classes.separator, className)}
      {...props}
    >
      <span data-slot="line" className={classes.line} />
    </DropdownMenuPrimitive.Separator>
  );
});

/** Display-only key hint for `slotRight`; callers own the binding. */
function DropdownMenuShortcut({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  const classes = useMenuClasses({});
  return (
    <span
      data-slot="shortcut"
      className={cn(classes.shortcut, className)}
      {...props}
    />
  );
}

/**
 * @deprecated The shell is `dropdownMenuRecipe().content` around a
 * `viewport`; this single-element form serves Context Menu.
 */
const menuContentClassName = `flex w-[200px] flex-col gap-0.5 overflow-y-auto overflow-x-hidden p-1 ${dropdownMenuClasses.shell} ${dropdownMenuClasses.motion}`;

/** @deprecated The row is `dropdownMenuRecipe().item` (`dropdownMenuClasses.itemRow`). */
const menuItemClassName = dropdownMenuClasses.itemRow;

/** @deprecated The colour families are the recipe's `destructive` variant. */
const menuItemVariantClassName = {
  default: dropdownMenuClasses.itemDefault,
  destructive: dropdownMenuClasses.itemDestructive,
} as const;

/** @deprecated `dropdownMenuClasses.layer`; the content applies it after caller classes. */
const menuLayerClassName = dropdownMenuClasses.layer;

export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  dropdownMenuClasses,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  dropdownMenuRecipe,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  menuContentClassName,
  menuItemClassName,
  menuItemVariantClassName,
  menuLayerClassName,
};

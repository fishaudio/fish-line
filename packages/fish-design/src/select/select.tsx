import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import * as React from "react";

import { cn } from "../system/cn";
import { MenuLabel, useMenuLabelWrap } from "../system/fit-text";
import { responsiveAttr, type SlotClasses } from "../system/recipe";
import {
  useComponentConfig,
  useFishTheme,
  useForcedLightTheme,
  useSizeValue,
  type FishSize,
} from "../system/theme";
import {
  selectClasses,
  selectRecipe,
  type SelectDensity,
  type SelectShape,
  type SelectSize,
  type SelectSlot,
  type SelectVariant,
} from "./select.recipe";

export type {
  SelectDensity,
  SelectShape,
  SelectSize,
  SelectSlot,
  SelectVariant,
};

/** Unified `default | borderless` surface variants, plus deprecated `field | ghost` presets kept for legacy wrappers. */
export type SelectTriggerVariant = SelectVariant | "field" | "ghost";

interface SelectTriggerShapeProps {
  /** Named size or the design's trigger height in px, a breakpoint map or a theme size preset. */
  size?: FishSize<SelectSize>;
  /** Unified corner geometry: `pill` (`rounded-full`, default) or `rounded` (`8px` at 24/32, `12px` at 36/40/48). */
  shape?: SelectShape;
  /** Unified trigger surface: `default` (bordered) or `borderless`. Deprecated `field` (`shape="rounded"`) and `ghost` (`variant="borderless"`) remain supported. */
  variant?: SelectTriggerVariant;
  /** Figma `State=Error`: forwards `aria-invalid` and applies the danger treatment. */
  invalid?: boolean;
  /** Alias for `invalid` (`State=Error`). */
  error?: boolean;
  /** Figma `Full radius` alias for `shape`: full radius (`true`, default) or field radius (`false`). */
  pill?: boolean;
  /** Figma `Borderless` alias for `variant="borderless"`. */
  borderless?: boolean;
  /** Per-slot class overrides. `className` targets the root (trigger). */
  classNames?: SlotClasses<SelectSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SelectSlot>;
}

export interface SelectTriggerProps
  extends
    React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>,
    SelectTriggerShapeProps {}

export interface SelectButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    SelectTriggerShapeProps {
  /** Render the trailing chevron (follows `aria-expanded` / `data-state`). */
  chevron?: boolean;
}

export interface SelectThemeConfig {
  defaultProps?: Pick<
    SelectTriggerShapeProps,
    "size" | "shape" | "variant" | "pill" | "borderless"
  > & {
    density?: SelectDensity;
  };
  classNames?: SlotClasses<SelectSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Select?: SelectThemeConfig;
  }
}

const SelectDensityContext = React.createContext<SelectDensity>("default");

function useSelectClasses(
  props: Parameters<typeof selectRecipe>[0],
  classNames?: SlotClasses<SelectSlot>,
  override?: SlotClasses<SelectSlot>,
  className?: string,
) {
  const config = useComponentConfig("Select");
  const density = React.useContext(SelectDensityContext);
  return selectRecipe(
    { density, ...props },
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
}

const SELECT_SIZES = Object.keys(selectRecipe.config.variants!.size);

function useTriggerShape(props: SelectTriggerShapeProps) {
  const config = useComponentConfig("Select");
  const {
    shape: shapeProp,
    variant,
    pill: pillProp,
    borderless: borderlessProp,
  } = props;
  const size = useSizeValue(
    props.size,
    config.defaultProps?.size,
    "40",
    SELECT_SIZES,
  );
  const pill = shapeProp
    ? shapeProp === "pill"
    : pillProp !== undefined
      ? pillProp
      : variant === "field"
        ? false
        : config.defaultProps?.shape
          ? config.defaultProps.shape === "pill"
          : (config.defaultProps?.pill ?? true);
  const borderless =
    variant === "borderless" || variant === "ghost"
      ? true
      : variant === "default"
        ? false
        : borderlessProp !== undefined
          ? borderlessProp
          : config.defaultProps?.variant === "borderless" ||
              config.defaultProps?.variant === "ghost"
            ? true
            : (config.defaultProps?.borderless ?? false);
  const shape: SelectShape = pill ? "pill" : "rounded";
  const resolvedVariant: SelectVariant = borderless ? "borderless" : "default";
  return {
    size,
    shape,
    variant: resolvedVariant,
    pill,
    borderless,
    dataAttributes: {
      "data-fish-component": "Select",
      "data-size": responsiveAttr(size),
      "data-shape": shape,
      "data-variant": resolvedVariant,
      "data-pill": pill || undefined,
      "data-borderless": borderless || undefined,
    },
  };
}

const SelectInputMethodContext = React.createContext<React.MutableRefObject<
  "keyboard" | "pointer" | null
> | null>(null);

function Select(props: React.ComponentProps<typeof SelectPrimitive.Root>) {
  const inputMethodRef = React.useRef<"keyboard" | "pointer" | null>(null);
  return (
    <SelectInputMethodContext.Provider value={inputMethodRef}>
      <SelectPrimitive.Root {...props} />
    </SelectInputMethodContext.Provider>
  );
}

/** The unstyled Radix trigger for custom `asChild` triggers; records how the menu was opened. */
const SelectPrimitiveTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>
>(function SelectPrimitiveTrigger({ onKeyDown, onPointerDown, ...props }, ref) {
  const inputMethodRef = React.useContext(SelectInputMethodContext);
  return (
    <SelectPrimitive.Trigger
      ref={ref}
      {...props}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!event.defaultPrevented && inputMethodRef) {
          inputMethodRef.current = "keyboard";
        }
      }}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        if (!event.defaultPrevented && inputMethodRef) {
          inputMethodRef.current = "pointer";
        }
      }}
    />
  );
});

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  SelectTriggerProps
>(function SelectTrigger(props, ref) {
  const {
    size: sizeProp,
    shape: shapeProp,
    pill: pillProp,
    borderless: borderlessProp,
    variant,
    invalid,
    error,
    className,
    classNames,
    override,
    children,
    ...rest
  } = props;
  const { size, pill, borderless, dataAttributes } = useTriggerShape({
    size: sizeProp,
    shape: shapeProp,
    pill: pillProp,
    borderless: borderlessProp,
    variant,
  });
  const classes = useSelectClasses(
    { size, pill, borderless },
    classNames,
    override,
    className,
  );
  return (
    <SelectPrimitiveTrigger
      ref={ref}
      className={classes.root}
      {...rest}
      {...dataAttributes}
      aria-invalid={invalid || error || rest["aria-invalid"]}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDown data-slot="chevron" className={classes.chevron} />
      </SelectPrimitive.Icon>
    </SelectPrimitiveTrigger>
  );
});

/** A native button with the trigger's appearance for a separately composed picker (Popover, dialog, drawer). */
const SelectButton = React.forwardRef<HTMLButtonElement, SelectButtonProps>(
  function SelectButton(props, ref) {
    const {
      size: sizeProp,
      shape: shapeProp,
      pill: pillProp,
      borderless: borderlessProp,
      variant,
      invalid,
      error,
      chevron = true,
      className,
      classNames,
      override,
      children,
      ...rest
    } = props;
    const { size, pill, borderless, dataAttributes } = useTriggerShape({
      size: sizeProp,
      shape: shapeProp,
      pill: pillProp,
      borderless: borderlessProp,
      variant,
    });
    const classes = useSelectClasses(
      { size, pill, borderless },
      classNames,
      override,
      className,
    );
    const buttonProps: React.ButtonHTMLAttributes<HTMLButtonElement> = {
      ...rest,
      ...dataAttributes,
      "aria-invalid": invalid || error || rest["aria-invalid"],
    };
    return (
      <button ref={ref} type="button" className={classes.root} {...buttonProps}>
        {children}
        {chevron ? (
          <ChevronDown data-slot="chevron" className={classes.chevron} />
        ) : null}
      </button>
    );
  },
);

const SelectValue = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Value>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Value>
>(function SelectValue({ className, ...props }, ref) {
  const classes = useSelectClasses({});
  return (
    <SelectPrimitive.Value
      ref={ref}
      data-slot="value"
      className={cn(classes.value, className)}
      {...props}
    />
  );
});

const SelectGroup = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Group>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Group>
>(function SelectGroup({ className, ...props }, ref) {
  const classes = useSelectClasses({});
  return (
    <SelectPrimitive.Group
      ref={ref}
      data-slot="group"
      className={cn(classes.list, className)}
      {...props}
    />
  );
});

const SelectScrollUpButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(function SelectScrollUpButton({ className, ...props }, ref) {
  const classes = useSelectClasses({});
  return (
    <SelectPrimitive.ScrollUpButton
      ref={ref}
      data-slot="scroll-button"
      className={cn(classes.scrollButton, className)}
      {...props}
    >
      <ChevronUp data-slot="scroll-icon" className={classes.scrollIcon} />
    </SelectPrimitive.ScrollUpButton>
  );
});

const SelectScrollDownButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(function SelectScrollDownButton({ className, ...props }, ref) {
  const classes = useSelectClasses({});
  return (
    <SelectPrimitive.ScrollDownButton
      ref={ref}
      data-slot="scroll-button"
      className={cn(classes.scrollButton, className)}
      {...props}
    >
      <ChevronDown data-slot="scroll-icon" className={classes.scrollIcon} />
    </SelectPrimitive.ScrollDownButton>
  );
});

export interface SelectContentProps extends React.ComponentPropsWithoutRef<
  typeof SelectPrimitive.Content
> {
  container?: React.ComponentProps<typeof SelectPrimitive.Portal>["container"];
  /**
   * Menu density, inherited by its items. Pair `compact` with a 24px toolbar trigger.
   * @default "default"
   */
  density?: SelectDensity;
  /** Per-slot class overrides for the menu: `content`, `viewport`, `list`, `scrollButton`. */
  classNames?: SlotClasses<SelectSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SelectSlot>;
}

const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  SelectContentProps
>(function SelectContent(props, ref) {
  const {
    className,
    classNames,
    override,
    children,
    position = "popper",
    density: densityProp,
    container,
    onFocusCapture,
    onKeyDown,
    onPointerMove,
    onCloseAutoFocus,
    ...rest
  } = props;
  const config = useComponentConfig("Select");
  const theme = useFishTheme();
  const density =
    densityProp ??
    config.defaultProps?.density ??
    (theme.density === "compact" ? "compact" : "default");
  const [keyboardNav, setKeyboardNav] = React.useState(false);
  const inputMethodRef = React.useContext(SelectInputMethodContext);
  const classes = useSelectClasses({ position, density }, classNames, override);
  return (
    <SelectDensityContext.Provider value={density}>
      <SelectPrimitive.Portal container={container}>
        <SelectPrimitive.Content
          data-semantic-v2-force-light={useForcedLightTheme()}
          data-fish-density={
            theme.density === "compact" ? "compact" : undefined
          }
          ref={ref}
          data-slot="content"
          data-keyboard-nav={keyboardNav ? "true" : undefined}
          className={cn(classes.content, className)}
          position={position}
          onFocusCapture={(event) => {
            onFocusCapture?.(event);
            if (
              !event.defaultPrevented &&
              (inputMethodRef?.current === "keyboard" ||
                (!inputMethodRef?.current &&
                  event.target.matches(":focus-visible")))
            ) {
              setKeyboardNav(true);
            }
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if (event.defaultPrevented) return;
            if (
              event.key === "ArrowDown" ||
              event.key === "ArrowUp" ||
              event.key === "Home" ||
              event.key === "End" ||
              (!event.ctrlKey &&
                !event.altKey &&
                !event.metaKey &&
                event.key.length === 1)
            ) {
              setKeyboardNav(true);
            }
          }}
          onPointerMove={(event) => {
            setKeyboardNav(false);
            onPointerMove?.(event);
          }}
          onCloseAutoFocus={(event) => {
            setKeyboardNav(false);
            onCloseAutoFocus?.(event);
          }}
          {...rest}
        >
          <SelectScrollUpButton />
          <SelectPrimitive.Viewport
            data-slot="viewport"
            className={classes.viewport}
          >
            <div data-slot="list" className={classes.list}>
              {children}
            </div>
          </SelectPrimitive.Viewport>
          <SelectScrollDownButton />
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectDensityContext.Provider>
  );
});

const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(function SelectLabel({ className, ...props }, ref) {
  const classes = useSelectClasses({});
  return (
    <SelectPrimitive.Label
      ref={ref}
      data-slot="label"
      className={cn(classes.label, className)}
      {...props}
    />
  );
});

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item> & {
    classNames?: SlotClasses<SelectSlot>;
    /**
     * Escape hatch: per-slot classes that replace the recipe's whole property
     * family (every state and breakpoint), for a one-off the theme cannot
     * express. Prefer a variant, a size or a registered variant.
     */
    override?: SlotClasses<SelectSlot>;
  }
>(function SelectItem(
  { className, classNames, override, children, ...props },
  ref,
) {
  // Inside a MenuLabelWrapProvider (Image & Video) labels wrap and the row
  // grows; elsewhere it stays a single line at the menu's density.
  const wrap = useMenuLabelWrap();
  const classes = useSelectClasses({ wrap }, classNames, override);
  return (
    <SelectPrimitive.Item
      ref={ref}
      data-slot="item"
      className={cn(classes.item, className)}
      {...props}
    >
      <MenuLabel>
        <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      </MenuLabel>
      <span data-slot="indicator" className={classes.indicator}>
        <SelectPrimitive.ItemIndicator>
          <Check data-slot="check" className={classes.check} />
        </SelectPrimitive.ItemIndicator>
      </span>
    </SelectPrimitive.Item>
  );
});

const SelectSeparator = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(function SelectSeparator({ className, ...props }, ref) {
  const classes = useSelectClasses({});
  return (
    <SelectPrimitive.Separator
      ref={ref}
      data-slot="separator"
      className={cn(classes.separator, className)}
      {...props}
    />
  );
});

export interface SelectFieldProps {
  hint?: string;
  error?: string;
  className?: string;
  classNames?: SlotClasses<SelectSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SelectSlot>;
  children: React.ReactNode;
}

/** Hint or error copy under a trigger. The caller links the message with `aria-describedby`. */
function SelectField({
  hint,
  error,
  className,
  classNames,
  override,
  children,
}: SelectFieldProps) {
  const classes = useSelectClasses({}, classNames, override);
  return (
    <div data-slot="field" className={cn(classes.field, className)}>
      {children}
      {error && (
        <p data-slot="error" className={classes.error}>
          {error}
        </p>
      )}
      {!error && hint && (
        <p data-slot="hint" className={classes.hint}>
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * @deprecated Trigger classes for a non-Select element. Prefer `SelectButton`;
 * for a bare element use `selectRecipe({ size, pill, borderless }).root`.
 */
function selectTriggerVariants(
  props: {
    size?: SelectSize | null;
    shape?: SelectShape;
    variant?: SelectVariant;
    pill?: boolean;
    borderless?: boolean;
    className?: string;
  } = {},
) {
  const { className, size, shape, variant, pill, borderless } = props;
  const resolvedPill = shape ? shape === "pill" : (pill ?? true);
  const resolvedBorderless = variant
    ? variant === "borderless"
    : (borderless ?? false);
  return selectRecipe(
    {
      size: size ?? undefined,
      pill: resolvedPill,
      borderless: resolvedBorderless,
    },
    { classNames: { root: className } },
  ).root;
}

/** @deprecated The bordered surface is part of `selectRecipe` (`selectClasses.triggerSurface`). */
const semanticSelectTriggerClassName = selectClasses.triggerSurface;

/** @deprecated The error treatment is part of `selectRecipe` (`selectClasses.triggerInvalid`). */
const selectTriggerInvalidClassName = selectClasses.triggerInvalid;

/**
 * @deprecated Shared option-row classes for the cmdk compositions
 * (LanguageSelect, model menus); the same strings are `selectRecipe` slots.
 */
const selectOptionRowStyles = {
  base: selectClasses.optionRow,
  radix: selectClasses.optionRowRadix,
  cmdk: selectClasses.optionRowCmdk,
  keyboardNavContent: selectClasses.keyboardNavContent,
} as const;

/**
 * @deprecated Menu shell, search and row classes for the multi-value
 * compositions (LanguageMultiSelect, Forms MultiSelect, Image & Video
 * filters); the same strings are `selectRecipe` slots.
 */
const multiSelectStyles = {
  content: `${selectClasses.contentSurface} p-1`,
  searchInputOverride:
    "rounded-none border-0 border-b border-semantic-v2-border-default",
  searchInputIcon: "size-[18px] shrink-0 text-semantic-v2-text-helper",
  searchInputField:
    "min-w-0 flex-1 bg-transparent font-body text-sm font-normal leading-5 text-semantic-v2-text-title outline-none placeholder:text-semantic-v2-text-helper",
  commandSearch:
    "[&_[cmdk-input-wrapper]]:min-h-10 [&_[cmdk-input-wrapper]]:border-b [&_[cmdk-input-wrapper]]:border-semantic-v2-border-default [&_[cmdk-input-wrapper]_svg]:size-[18px] [&_[cmdk-input-wrapper]_svg]:text-semantic-v2-text-helper [&_[cmdk-input-wrapper]_svg]:opacity-100 [&_[cmdk-input]]:h-full [&_[cmdk-input]]:py-0",
  itemList: "flex flex-col gap-0.5",
  item: `${selectClasses.optionRow} shrink-0`,
  itemStateMultiple: {
    default: "hover:bg-semantic-v2-fill-weak",
    selected:
      "bg-semantic-v2-fill-weak hover:bg-semantic-v2-fill-default focus:bg-semantic-v2-fill-default active:bg-semantic-v2-fill-default data-[highlighted]:bg-semantic-v2-fill-default",
    disabled:
      "pointer-events-none bg-transparent text-semantic-v2-text-disabled",
  },
  iconSlot: "flex size-5 shrink-0 items-center justify-center",
  icon: "size-4",
  checkSlot: selectClasses.indicator,
  check: selectClasses.check,
  groupTitle: selectClasses.label,
  divider: selectClasses.separator,
} as const;

export {
  multiSelectStyles,
  Select,
  SelectButton,
  SelectContent,
  SelectField,
  SelectGroup,
  SelectItem,
  SelectLabel,
  selectOptionRowStyles,
  SelectPrimitiveTrigger,
  selectRecipe,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  selectTriggerInvalidClassName,
  selectTriggerVariants,
  SelectValue,
  semanticSelectTriggerClassName,
};

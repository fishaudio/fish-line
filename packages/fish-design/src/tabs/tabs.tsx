import * as TabsPrimitive from "@radix-ui/react-tabs";
import { motion, MotionConfig } from "framer-motion";
import * as React from "react";

import { cn, cnOverride } from "../system/cn";
import {
  type Responsive,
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
  type TabsDistribution,
  tabsRecipe,
  type TabsRecipeVariant,
  type TabsSize,
  type TabsSlot,
} from "./tabs.recipe";

/**
 * Augment this interface to register app-level Tabs variants:
 *
 * ```ts
 * declare module "@fishaudio/design/tabs" {
 *   interface TabsVariantOverrides { sidebar: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.Tabs.variants.sidebar`), never at the call site.
 */
export interface TabsVariantOverrides {}

export type TabsVariant = TabsRecipeVariant | keyof TabsVariantOverrides;
/** @deprecated The former grey tray; it renders as `segmented`. */
export type TabsLegacyVariant = "default";
export type { TabsDistribution, TabsSize, TabsSlot };

interface TabsAppearanceProps {
  /** `underline` is Figma `Tabs / Line`, `fill` is `Tabs / Fill`, `segmented` the Figma `Segmented` shell. */
  variant?: TabsVariant | TabsLegacyVariant;
  /** Figma `size` in px, a breakpoint map (`{ base: "40", md: "48" }`) or a theme size preset. */
  size?: FishSize<TabsSize>;
}

export interface TabsProps
  extends
    React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root>,
    TabsAppearanceProps {
  /** `segmented` only: `content` hugs the labels, `equal` fills the caller's width with equal triggers. */
  distribution?: TabsDistribution;
  /** Per-slot class overrides for every part. `className` targets the root. */
  classNames?: SlotClasses<TabsSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<TabsSlot>;
}

export interface TabsListProps extends React.ComponentPropsWithoutRef<
  typeof TabsPrimitive.List
> {
  /** @deprecated Set `variant` on `Tabs`; kept for wrappers whose root is another component. Its triggers follow. */
  variant?: TabsVariant | TabsLegacyVariant;
  /** @deprecated Set `size` on `Tabs`; kept for wrappers whose root is another component. Its triggers follow. */
  size?: FishSize<TabsSize>;
}

export interface TabsTriggerProps extends React.ComponentPropsWithoutRef<
  typeof TabsPrimitive.Trigger
> {
  /** @deprecated Set `variant` on `Tabs`. */
  variant?: TabsVariant | TabsLegacyVariant;
  /** @deprecated Set `size` on `Tabs`. */
  size?: FishSize<TabsSize>;
  /** Per-slot class overrides for this trigger. `className` targets the trigger. */
  classNames?: SlotClasses<
    Extract<TabsSlot, "trigger" | "label" | "indicator">
  >;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<Extract<TabsSlot, "trigger" | "label" | "indicator">>;
}

export interface TabsContentProps extends React.ComponentPropsWithoutRef<
  typeof TabsPrimitive.Content
> {
  /** Mark a pointer-selected panel with `data-tab-enter="true"` for 200ms so the caller's CSS can fade it in. */
  animateEnter?: boolean;
}

export interface TabsThemeConfig {
  defaultProps?: Pick<TabsProps, "variant" | "size" | "distribution">;
  classNames?: SlotClasses<TabsSlot>;
  /** Classes for variants registered through `TabsVariantOverrides`. */
  variants?: Partial<Record<keyof TabsVariantOverrides, SlotValue<TabsSlot>>>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Tabs?: TabsThemeConfig;
  }
}

const TABS_SIZES = Object.keys(tabsRecipe.config.variants!.size);

// The underline slides with the Image & Video spring; the segmented surface
// is a state change (150ms). Keyboard, programmatic and
// reduced-motion selection snap.
const UNDERLINE_TRANSITION = {
  layout: { type: "spring", stiffness: 380, damping: 30 },
} as const;
const SEGMENTED_TRANSITION = {
  layout: { duration: 0.15, ease: "easeOut" },
} as const;
const INSTANT_TRANSITION = { layout: { duration: 0 } } as const;

interface TabsContextValue {
  variant: TabsVariant;
  size: Responsive<TabsSize>;
  distribution: TabsDistribution;
  classes: Record<TabsSlot, string>;
  /** The root's merged theme and caller classNames, for a part that recomputes its classes. */
  classNames: SlotClasses<TabsSlot>;
  override?: SlotClasses<TabsSlot>;
  value: string | undefined;
  animatedValue: string | null;
  layoutId: string;
  markPointer: (value: string | null) => void;
}

const TabsContext = React.createContext<TabsContextValue>({
  variant: "segmented",
  size: "40",
  distribution: "content",
  classes: tabsRecipe(),
  classNames: {},
  value: undefined,
  animatedValue: null,
  layoutId: "",
  markPointer: () => {},
});

function normalizeVariant(
  variant: TabsVariant | TabsLegacyVariant | undefined,
) {
  return variant === "default" ? "segmented" : variant;
}

function useRecipeExtend() {
  const config = useComponentConfig("Tabs");
  return config.variants
    ? { variant: config.variants as Record<string, SlotValue<TabsSlot>> }
    : undefined;
}

/** A list or trigger: the root's appearance unless the deprecated per-part props override it. */
function usePartContext(props: TabsAppearanceProps) {
  const context = React.useContext(TabsContext);
  const extend = useRecipeExtend();
  const variant = normalizeVariant(props.variant) ?? context.variant;
  const size = useSizeValue(props.size, context.size, "40", TABS_SIZES);
  const overridden = props.variant != null || props.size != null;
  if (!overridden) return { context, overridden };
  const classes = tabsRecipe(
    {
      variant: variant as TabsRecipeVariant,
      size,
      distribution: context.distribution,
    },
    { extend, classNames: context.classNames, override: context.override },
  );
  return { context: { ...context, variant, size, classes }, overridden };
}

const Tabs = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Root>,
  TabsProps
>(function Tabs(props, ref) {
  const config = useComponentConfig("Tabs");
  const extend = useRecipeExtend();
  const {
    variant: variantProp,
    size: sizeProp,
    distribution = config.defaultProps?.distribution ?? "content",
    className,
    classNames,
    override,
    value,
    defaultValue,
    onValueChange,
    ...rest
  } = props;
  const variant =
    normalizeVariant(variantProp) ??
    normalizeVariant(config.defaultProps?.variant) ??
    "segmented";
  const size = useSizeValue(
    sizeProp,
    config.defaultProps?.size,
    "40",
    TABS_SIZES,
  );
  const mergedClassNames: SlotClasses<TabsSlot> = {
    ...config.classNames,
    ...classNames,
    root: [config.classNames?.root, classNames?.root, className]
      .filter(Boolean)
      .join(" "),
  };
  const classes = tabsRecipe(
    { variant: variant as TabsRecipeVariant, size, distribution },
    { extend, classNames: mergedClassNames, override },
  );

  const layoutId = React.useId();
  const [uncontrolledValue, setUncontrolledValue] =
    React.useState(defaultValue);
  const selectedValue = value ?? uncontrolledValue;
  const pointerValue = React.useRef<string | null>(null);
  const [animatedValue, setAnimatedValue] = React.useState<string | null>(null);
  const markPointer = React.useCallback((next: string | null) => {
    pointerValue.current = next;
  }, []);

  // Motion captures the transition in the commit where the value lands, which
  // for a route-driven tab is later than the click. Expire the pointer intent
  // after that commit.
  React.useEffect(() => {
    if (animatedValue === null || animatedValue !== selectedValue) return;
    const timer = setTimeout(() => setAnimatedValue(null), 0);
    return () => clearTimeout(timer);
  }, [animatedValue, selectedValue]);

  return (
    <MotionConfig reducedMotion="user">
      <TabsContext.Provider
        value={{
          variant,
          size,
          distribution,
          classes,
          classNames: mergedClassNames,
          override,
          value: selectedValue,
          animatedValue,
          layoutId,
          markPointer,
        }}
      >
        <TabsPrimitive.Root
          {...rest}
          ref={ref}
          value={selectedValue}
          onValueChange={(nextValue) => {
            const shouldAnimate =
              pointerValue.current === nextValue &&
              !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            pointerValue.current = null;
            // Radix asks again on focus while a controlled value is still on
            // its way; that repeat keeps the intent.
            setAnimatedValue((pending) =>
              shouldAnimate || pending === nextValue ? nextValue : null,
            );
            if (value === undefined) setUncontrolledValue(nextValue);
            onValueChange?.(nextValue);
          }}
          data-fish-component="Tabs"
          data-variant={variant}
          data-size={responsiveAttr(size)}
          data-distribution={variant === "segmented" ? distribution : undefined}
          className={classes.root || undefined}
        />
      </TabsContext.Provider>
    </MotionConfig>
  );
});

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  TabsListProps
>(function TabsList({ variant, size, className, ...props }, ref) {
  const { context, overridden } = usePartContext({ variant, size });
  const list = (
    <TabsPrimitive.List
      {...props}
      ref={ref}
      data-slot="list"
      className={cn(context.classes.list, className)}
    />
  );
  return overridden ? (
    <TabsContext.Provider value={context}>{list}</TabsContext.Provider>
  ) : (
    list
  );
});

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  TabsTriggerProps
>(function TabsTrigger(props, ref) {
  const {
    variant,
    size,
    className,
    classNames,
    override,
    children,
    value,
    asChild,
    disabled,
    onMouseDown,
    ...rest
  } = props;
  const { context } = usePartContext({ variant, size });
  const active = context.value === value;
  const animate = context.animatedValue === value;
  const indicatorClassName = cnOverride(
    cn(context.classes.indicator, classNames?.indicator),
    override?.indicator,
  );

  const indicator =
    active && context.variant === "underline" ? (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center"
      >
        <motion.span
          layoutId={`tabs-underline-${context.layoutId}`}
          layoutDependency={context.value}
          initial={false}
          data-slot="indicator"
          className={indicatorClassName}
          transition={animate ? UNDERLINE_TRANSITION : INSTANT_TRANSITION}
        />
      </span>
    ) : active && context.variant === "segmented" ? (
      <motion.span
        aria-hidden="true"
        layoutId={`tabs-segmented-${context.layoutId}`}
        initial={false}
        data-slot="indicator"
        className={indicatorClassName}
        transition={animate ? SEGMENTED_TRANSITION : INSTANT_TRANSITION}
      />
    ) : null;
  const label = (content: React.ReactNode) => (
    <span
      data-slot="label"
      className={cnOverride(
        cn(context.classes.label, classNames?.label),
        override?.label,
      )}
    >
      {content}
    </span>
  );
  // Keep Radix Slot's single-child contract for caller-owned trigger elements.
  const content =
    asChild &&
    React.isValidElement<{ children?: React.ReactNode }>(children) ? (
      React.cloneElement(
        children,
        undefined,
        <>
          {label(children.props.children)}
          {indicator}
        </>,
      )
    ) : (
      <>
        {label(children)}
        {indicator}
      </>
    );

  return (
    <TabsPrimitive.Trigger
      {...rest}
      ref={ref}
      value={value}
      asChild={asChild}
      disabled={disabled}
      onMouseDown={(event) => {
        onMouseDown?.(event);
        // Radix selects on this same mouse event (including touch's compatible
        // mouse event). Pointer presses cancelled before activation leave no intent.
        context.markPointer(
          !event.defaultPrevented &&
            !disabled &&
            event.button === 0 &&
            !event.ctrlKey &&
            context.value !== value
            ? value
            : null,
        );
      }}
      data-slot="trigger"
      className={cnOverride(
        cn(context.classes.trigger, classNames?.trigger, className),
        override?.trigger,
      )}
    >
      {content}
    </TabsPrimitive.Trigger>
  );
});

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  TabsContentProps
>(function TabsContent(
  { className, animateEnter = false, value, ...props },
  ref,
) {
  const context = React.useContext(TabsContext);
  // A pointer selection that lands on this panel starts the enter window; it
  // ends after 200ms or when the selection leaves.
  const enter =
    animateEnter && context.value === value && context.animatedValue === value;
  const [entering, setEntering] = React.useState(false);
  const [seenEnter, setSeenEnter] = React.useState(enter);
  if (enter !== seenEnter) {
    setSeenEnter(enter);
    if (enter) setEntering(true);
  }
  if (entering && context.value !== value) setEntering(false);
  React.useEffect(() => {
    if (!entering) return;
    const timer = setTimeout(() => setEntering(false), 200);
    return () => clearTimeout(timer);
  }, [entering]);
  return (
    <TabsPrimitive.Content
      {...props}
      ref={ref}
      value={value}
      data-slot="content"
      data-tab-enter={entering ? "true" : undefined}
      className={cn(context.classes.content, className)}
    />
  );
});

export { Tabs, TabsContent, TabsList, tabsRecipe, TabsTrigger };

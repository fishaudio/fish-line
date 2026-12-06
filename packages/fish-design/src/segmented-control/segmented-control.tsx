import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { LayoutGroup, motion, MotionConfig } from "framer-motion";
import * as React from "react";

import { cn } from "../system/cn";
import {
  isResponsiveMap,
  type Responsive,
  responsiveAttr,
  type SlotClasses,
} from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  type SegmentedControlDistribution,
  segmentedControlRecipe,
  type SegmentedControlSize,
  type SegmentedControlSlot,
} from "./segmented-control.recipe";

export type {
  SegmentedControlDistribution,
  SegmentedControlSize,
  SegmentedControlSlot,
};

type InteractionSource = "keyboard" | "pointer" | "programmatic";

export interface SegmentedControlProps extends Omit<
  React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Root>,
  "orientation"
> {
  /** Figma `Size`: the shell height in px, a breakpoint map (`{ base: "32", md: "40" }`) or a theme size preset. */
  size?: FishSize<SegmentedControlSize>;
  /** `content` hugs the labels; `equal` fills the caller's width with equal items. */
  distribution?: SegmentedControlDistribution;
  /** Per-slot class overrides for the group and every item. `className` targets the root. */
  classNames?: SlotClasses<SegmentedControlSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SegmentedControlSlot>;
}

export interface SegmentedControlItemProps extends React.ComponentPropsWithoutRef<
  typeof RadioGroupPrimitive.Item
> {
  /** Per-slot class overrides for this item. `className` targets the item. */
  classNames?: SlotClasses<Exclude<SegmentedControlSlot, "root">>;
}

export interface SegmentedControlThemeConfig {
  defaultProps?: Pick<SegmentedControlProps, "size" | "distribution">;
  classNames?: SlotClasses<SegmentedControlSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    SegmentedControl?: SegmentedControlThemeConfig;
  }
}

const SEGMENTED_CONTROL_SIZES = Object.keys(
  segmentedControlRecipe.config.variants!.size,
);

// Selection is a state change: the text recolours in 100ms and the thumb settles in 150ms; a spring's long tail drops frames on large pages.
const POINTER_MOTION_TRANSITION = {
  layout: { duration: 0.15, ease: "easeOut" },
} as const;
const INSTANT_TRANSITION = { layout: { duration: 0 } } as const;

const SegmentedControlContext = React.createContext<{
  classes: Record<SegmentedControlSlot, string>;
  interactionSource: InteractionSource;
}>({ classes: segmentedControlRecipe(), interactionSource: "programmatic" });

const SegmentedControl = React.forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Root>,
  SegmentedControlProps
>(function SegmentedControl(props, ref) {
  const config = useComponentConfig("SegmentedControl");
  const {
    size: sizeProp,
    distribution = config.defaultProps?.distribution ?? "content",
    className,
    classNames,
    override,
    onClickCapture,
    onKeyDownCapture,
    onValueChange,
    value,
    ...rest
  } = props;

  const size = useSizeValue(
    sizeProp,
    config.defaultProps?.size,
    "40",
    SEGMENTED_CONTROL_SIZES,
  );
  const classes = segmentedControlRecipe(
    { size, distribution },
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

  // The indicator slides only for pointer selection. Keyboard and controlled
  // changes snap, so arrow-key traversal and route-driven values stay crisp.
  const layoutGroupId = React.useId();
  const interactionSourceRef = React.useRef<InteractionSource>("programmatic");
  const resetInteractionSourceTimerRef = React.useRef<number | null>(null);
  const [selectionMotion, setSelectionMotion] = React.useState<{
    source: InteractionSource;
    value: string | null | undefined;
  }>({ source: "programmatic", value });
  const interactionSource =
    value !== undefined && value !== selectionMotion.value
      ? "programmatic"
      : selectionMotion.source;

  const markInteractionSource = React.useCallback(
    (source: InteractionSource) => {
      interactionSourceRef.current = source;
      if (resetInteractionSourceTimerRef.current !== null) {
        window.clearTimeout(resetInteractionSourceTimerRef.current);
      }
      resetInteractionSourceTimerRef.current = window.setTimeout(() => {
        interactionSourceRef.current = "programmatic";
        resetInteractionSourceTimerRef.current = null;
      }, 0);
    },
    [],
  );

  React.useEffect(
    () => () => {
      if (resetInteractionSourceTimerRef.current !== null) {
        window.clearTimeout(resetInteractionSourceTimerRef.current);
      }
    },
    [],
  );

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={layoutGroupId}>
        <SegmentedControlContext.Provider
          value={{ classes, interactionSource }}
        >
          <RadioGroupPrimitive.Root
            {...rest}
            ref={ref}
            value={value}
            orientation="horizontal"
            data-fish-component="SegmentedControl"
            data-size={responsiveAttr(size)}
            data-distribution={distribution}
            onClickCapture={(event) => {
              markInteractionSource(
                event.detail > 0 ? "pointer" : "programmatic",
              );
              onClickCapture?.(event);
            }}
            onKeyDownCapture={(event) => {
              markInteractionSource("keyboard");
              onKeyDownCapture?.(event);
            }}
            onValueChange={(nextValue) => {
              setSelectionMotion({
                source: interactionSourceRef.current,
                value: nextValue,
              });
              onValueChange?.(nextValue);
            }}
            className={classes.root}
          />
        </SegmentedControlContext.Provider>
      </LayoutGroup>
    </MotionConfig>
  );
});

const SegmentedControlItem = React.forwardRef<
  React.ElementRef<typeof RadioGroupPrimitive.Item>,
  SegmentedControlItemProps
>(function SegmentedControlItem(
  { className, classNames, children, ...props },
  ref,
) {
  const { classes, interactionSource } = React.useContext(
    SegmentedControlContext,
  );
  return (
    <RadioGroupPrimitive.Item
      {...props}
      ref={ref}
      data-slot="item"
      className={cn(classes.item, classNames?.item, className)}
    >
      <RadioGroupPrimitive.Indicator asChild>
        <SegmentedControlIndicator
          layoutId="segmented-control-indicator"
          animate={interactionSource === "pointer"}
          className={cn(classes.indicator, classNames?.indicator)}
        />
      </RadioGroupPrimitive.Indicator>
      <span data-slot="label" className={cn(classes.label, classNames?.label)}>
        {children}
      </span>
    </RadioGroupPrimitive.Item>
  );
});

type SegmentedControlIndicatorProps = React.ComponentPropsWithoutRef<
  typeof motion.span
> & {
  layoutId: string;
  /** Slide to the new item (pointer selection); otherwise snap. */
  animate: boolean;
};

/**
 * The sliding selected surface. SegmentedControlItem renders it; the export
 * serves the Tabs `segmented` variant until Tabs moves into the package.
 * @deprecated Compose `SegmentedControl` and `SegmentedControlItem` instead.
 */
const SegmentedControlIndicator = React.forwardRef<
  HTMLSpanElement,
  SegmentedControlIndicatorProps
>(function SegmentedControlIndicator(
  { layoutId, animate, className, ...props },
  ref,
) {
  return (
    <motion.span
      {...props}
      ref={ref}
      layoutId={layoutId}
      initial={false}
      data-slot="indicator"
      aria-hidden="true"
      transition={animate ? POINTER_MOTION_TRANSITION : INSTANT_TRANSITION}
      className={className ?? segmentedControlRecipe().indicator}
    />
  );
});

type SegmentedControlVariantArgs = {
  /** A design size or a breakpoint map. No theme, so no size presets: an unknown value renders the default. */
  size?: FishSize<SegmentedControlSize> | null;
  distribution?: SegmentedControlDistribution | null;
  className?: string;
};

function resolveVariantArgs({ size, ...rest }: SegmentedControlVariantArgs) {
  const known =
    size != null &&
    (isResponsiveMap(size) || SEGMENTED_CONTROL_SIZES.includes(String(size)));
  return {
    ...rest,
    size: known ? (size as Responsive<SegmentedControlSize>) : undefined,
  };
}

/** @deprecated Shell classes for a non-SegmentedControl element (the Tabs `segmented` variant). */
function segmentedControlVariants(props: SegmentedControlVariantArgs = {}) {
  const { className, ...variants } = resolveVariantArgs(props);
  return segmentedControlRecipe(variants, { classNames: { root: className } })
    .root;
}

/** @deprecated Item classes for a non-SegmentedControl element (the Tabs `segmented` variant). */
function segmentedControlItemVariants(props: SegmentedControlVariantArgs = {}) {
  const { className, ...variants } = resolveVariantArgs(props);
  return segmentedControlRecipe(variants, { classNames: { item: className } })
    .item;
}

export {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
  segmentedControlItemVariants,
  segmentedControlRecipe,
  segmentedControlVariants,
};

import * as HoverCardPrimitive from "@radix-ui/react-hover-card";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import * as React from "react";

import type { SlotClasses, SlotValue } from "../system/recipe";
import { useComponentConfig, useForcedLightTheme } from "../system/theme";
import {
  popoverClasses,
  type PopoverElevation,
  popoverRecipe,
  type PopoverRecipeVariant,
  type PopoverSlot,
} from "./popover.recipe";

export type { PopoverElevation, PopoverSlot };

/**
 * Augment this interface to register app-level Popover variants:
 *
 * ```ts
 * declare module "@fishaudio/design/popover" {
 *   interface PopoverVariantOverrides { flush: true; menu: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.Popover.variants.flush`), never at the call site.
 */
export interface PopoverVariantOverrides {}

export type PopoverVariant =
  | PopoverRecipeVariant
  | keyof PopoverVariantOverrides;

/** @deprecated `card` named the 16px-radius shell that is now the only shell; omit `variant`. */
export type PopoverLegacyVariant = "card";

type Align = NonNullable<
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>["align"]
>;

interface PopoverSurfaceProps {
  /** The design's shell (`default`). Apps register more through `PopoverVariantOverrides`. */
  variant?: PopoverVariant | PopoverLegacyVariant;
  /** `none` turns the content into a transparent positioning wrapper whose inner panel owns the shell. */
  elevation?: PopoverElevation;
  /** Per-slot class overrides. `className` targets the same `content` element. */
  classNames?: SlotClasses<PopoverSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<PopoverSlot>;
}

export interface PopoverContentProps
  extends
    React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>,
    PopoverSurfaceProps {
  container?: React.ComponentProps<typeof PopoverPrimitive.Portal>["container"];
}

export interface HoverCardContentProps
  extends
    React.ComponentPropsWithoutRef<typeof HoverCardPrimitive.Content>,
    PopoverSurfaceProps {
  container?: React.ComponentProps<
    typeof HoverCardPrimitive.Portal
  >["container"];
}

export interface PopoverThemeConfig {
  defaultProps?: Pick<PopoverSurfaceProps, "variant" | "elevation"> & {
    sideOffset?: number;
    align?: Align;
  };
  classNames?: SlotClasses<PopoverSlot>;
  /** Classes for variants registered through `PopoverVariantOverrides`. */
  variants?: Partial<
    Record<keyof PopoverVariantOverrides, SlotValue<PopoverSlot>>
  >;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    /** HoverCard renders the same surface and reads this entry too. */
    Popover?: PopoverThemeConfig;
  }
}

const normalizeVariant = (
  variant: PopoverVariant | PopoverLegacyVariant | undefined,
) => (variant === "card" ? "default" : variant);

/** Resolves the shell for both families: theme defaults, registered variants, slot classes. */
function usePopoverSurface(
  props: PopoverSurfaceProps & {
    className?: string;
    sideOffset?: number;
    align?: Align;
  },
) {
  const config = useComponentConfig("Popover");
  const variant =
    normalizeVariant(props.variant) ??
    normalizeVariant(config.defaultProps?.variant) ??
    "default";
  const elevation =
    props.elevation ?? config.defaultProps?.elevation ?? "popover";
  const classes = popoverRecipe(
    { variant: variant as PopoverRecipeVariant, elevation },
    {
      extend: config.variants
        ? {
            variant: config.variants as Record<string, SlotValue<PopoverSlot>>,
          }
        : undefined,
      classNames: {
        content: [
          config.classNames?.content,
          props.classNames?.content,
          props.className,
        ]
          .filter(Boolean)
          .join(" "),
      },
      override: props.override,
    },
  );
  return {
    className: classes.content,
    sideOffset: props.sideOffset ?? config.defaultProps?.sideOffset ?? 4,
    align: props.align ?? config.defaultProps?.align ?? "center",
    forcedLight: useForcedLightTheme(),
    dataAttributes: {
      "data-variant": variant,
      "data-elevation": elevation === "none" ? "none" : undefined,
    },
  };
}

const Popover = PopoverPrimitive.Root;

/** Unstyled: each caller owns its trigger (a Button, a chip, a field). */
const PopoverTrigger = PopoverPrimitive.Trigger;

const PopoverAnchor = PopoverPrimitive.Anchor;

const PopoverContent = React.forwardRef<
  React.ComponentRef<typeof PopoverPrimitive.Content>,
  PopoverContentProps
>(function PopoverContent(props, ref) {
  const {
    variant,
    elevation,
    align,
    sideOffset,
    className,
    classNames,
    override,
    container,
    onWheel,
    onTouchMove,
    ...rest
  } = props;
  const surface = usePopoverSurface({
    variant,
    elevation,
    align,
    sideOffset,
    className,
    classNames,
    override,
  });
  return (
    <PopoverPrimitive.Portal container={container}>
      <PopoverPrimitive.Content
        data-semantic-v2-force-light={surface.forcedLight}
        // A composition may name the content itself (SearchableSelect).
        data-slot="content"
        ref={ref}
        align={surface.align}
        sideOffset={surface.sideOffset}
        // A modal Dialog or Sheet cancels wheel and touch scrolling on
        // everything outside it at the document, and a portaled popover is
        // outside it. Keeping the events here lets the popover's own lists
        // scroll.
        onWheel={(event) => {
          onWheel?.(event);
          event.stopPropagation();
        }}
        onTouchMove={(event) => {
          onTouchMove?.(event);
          event.stopPropagation();
        }}
        className={surface.className}
        {...rest}
        data-fish-component="Popover"
        {...surface.dataAttributes}
      />
    </PopoverPrimitive.Portal>
  );
});

const HoverCard = HoverCardPrimitive.Root;

const HoverCardTrigger = HoverCardPrimitive.Trigger;

/** The Popover surface opened on hover or focus for a read-only preview. */
const HoverCardContent = React.forwardRef<
  React.ComponentRef<typeof HoverCardPrimitive.Content>,
  HoverCardContentProps
>(function HoverCardContent(props, ref) {
  const {
    variant,
    elevation,
    align,
    sideOffset,
    className,
    classNames,
    override,
    container,
    ...rest
  } = props;
  const surface = usePopoverSurface({
    variant,
    elevation,
    align,
    sideOffset,
    className,
    classNames,
    override,
  });
  return (
    <HoverCardPrimitive.Portal container={container}>
      <HoverCardPrimitive.Content
        data-semantic-v2-force-light={surface.forcedLight}
        data-slot="content"
        ref={ref}
        align={surface.align}
        sideOffset={surface.sideOffset}
        className={surface.className}
        {...rest}
        data-fish-component="HoverCard"
        {...surface.dataAttributes}
      />
    </HoverCardPrimitive.Portal>
  );
});

export {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
  Popover,
  PopoverAnchor,
  popoverClasses,
  PopoverContent,
  popoverRecipe,
  PopoverTrigger,
};

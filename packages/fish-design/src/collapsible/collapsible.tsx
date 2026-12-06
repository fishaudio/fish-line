import * as CollapsiblePrimitive from "@radix-ui/react-collapsible";
import { ChevronDown } from "lucide-react";
import * as React from "react";

import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  collapsibleRecipe,
  type CollapsibleSize,
  type CollapsibleSlot,
  type CollapsibleVariant,
} from "./collapsible.recipe";

export type { CollapsibleSize, CollapsibleSlot, CollapsibleVariant };

export interface CollapsibleProps extends React.ComponentPropsWithoutRef<
  typeof CollapsiblePrimitive.Root
> {
  /** Trigger layout: `inline` ("show more" text link with leading chevron) or `row` (full-width row with trailing chevron and hover fill). */
  variant?: CollapsibleVariant;
  /** The trigger's text size: `xs` and `sm` (12/16), `md` (14/20), `lg` (16/24) or `xl` (18/26). */
  size?: CollapsibleSize;
  /** Animate height and opacity on expand/collapse; respects `prefers-reduced-motion`. */
  animated?: boolean;
  /** Per-slot class overrides for every part rendered inside. `className` targets the root. */
  classNames?: SlotClasses<CollapsibleSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<CollapsibleSlot>;
}

export interface CollapsibleThemeConfig {
  defaultProps?: Pick<CollapsibleProps, "variant" | "size" | "animated">;
  classNames?: SlotClasses<CollapsibleSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Collapsible?: CollapsibleThemeConfig;
  }
}

const CollapsibleContext = React.createContext<{
  classes: Record<CollapsibleSlot, string>;
  variant: CollapsibleVariant;
} | null>(null);

function useCollapsibleContext() {
  const ctx = React.useContext(CollapsibleContext);
  if (!ctx)
    throw new Error("Collapsible parts must be rendered inside <Collapsible>.");
  return ctx;
}

const Collapsible = React.forwardRef<HTMLDivElement, CollapsibleProps>(
  function Collapsible(props, ref) {
    const config = useComponentConfig("Collapsible");
    const {
      variant = config.defaultProps?.variant ?? "inline",
      size = config.defaultProps?.size ?? "md",
      animated = config.defaultProps?.animated ?? true,
      className,
      classNames,
      override,
      ...rest
    } = props;
    const classes = collapsibleRecipe(
      { variant, size, animated },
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
      <CollapsibleContext.Provider value={{ classes, variant }}>
        <CollapsiblePrimitive.Root
          {...rest}
          ref={ref}
          data-fish-component="Collapsible"
          data-variant={variant}
          data-size={size}
          className={classes.root}
        />
      </CollapsibleContext.Provider>
    );
  },
);

/**
 * The row that opens and closes the content: a leading chevron for `inline`,
 * or a trailing chevron for `row`. With `asChild` the child element is the
 * trigger and keeps its own appearance.
 */
const CollapsibleTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof CollapsiblePrimitive.Trigger>
>(function CollapsibleTrigger({ asChild, className, children, ...rest }, ref) {
  const { classes, variant } = useCollapsibleContext();
  if (asChild) {
    return (
      <CollapsiblePrimitive.Trigger
        {...rest}
        ref={ref}
        asChild
        className={className}
      >
        {children}
      </CollapsiblePrimitive.Trigger>
    );
  }
  const chevron = (
    <ChevronDown
      aria-hidden="true"
      data-slot="chevron"
      className={classes.chevron}
    />
  );
  return (
    <CollapsiblePrimitive.Trigger
      {...rest}
      ref={ref}
      data-slot="trigger"
      className={[classes.trigger, className].filter(Boolean).join(" ")}
    >
      {variant === "inline" ? chevron : null}
      {children}
      {variant === "row" ? chevron : null}
    </CollapsiblePrimitive.Trigger>
  );
});

const CollapsibleContent = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof CollapsiblePrimitive.Content>
>(function CollapsibleContent({ className, ...rest }, ref) {
  const { classes } = useCollapsibleContext();
  return (
    <CollapsiblePrimitive.Content
      {...rest}
      ref={ref}
      data-slot="content"
      className={[classes.content, className].filter(Boolean).join(" ")}
    />
  );
});

export {
  Collapsible,
  CollapsibleContent,
  collapsibleRecipe,
  CollapsibleTrigger,
};

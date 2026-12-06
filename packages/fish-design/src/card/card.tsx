import * as React from "react";

import { cn } from "../system/cn";
import type { SlotClasses, SlotValue } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  type CardInteractive,
  type CardPadding,
  cardRecipe,
  type CardRecipeVariant,
  type CardSlot,
} from "./card.recipe";

/**
 * Augment this interface to register app-level Card variants:
 *
 * ```ts
 * declare module "@fishaudio/design/card" {
 *   interface CardVariantOverrides { promo: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.Card.variants.promo`), never at the call site.
 */
export interface CardVariantOverrides {}

export type CardVariant = CardRecipeVariant | keyof CardVariantOverrides;
export type { CardInteractive, CardPadding, CardSlot };

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Surface layer: `default` on the page plane, `medium` / `strong` for elevated nested modules, `well` for recessed tonal grouping inside white surfaces or modals. */
  variant?: CardVariant;
  /** Slot inset density: `default` reads `--fish-space-card-padding` (responds to `density="compact"`), `compact` fixes 16px (`p-4`), `none` removes padding (`p-0`) for flush tables and lists. */
  padding?: CardPadding;
  /** Hover and press behaviour when the card is interactive: `true` / `"fill"` tints the fill; `"lift"` elevates with subtle upward motion and border emphasis. */
  interactive?: CardInteractive;
  /** Selected visual state for selectable card grids, pickers and tier choices. */
  selected?: boolean;
  /** Per-slot class overrides for the parts rendered inside. `className` targets the root. */
  classNames?: SlotClasses<CardSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<CardSlot>;
}

export interface CardThemeConfig {
  defaultProps?: Pick<CardProps, "variant" | "padding" | "interactive">;
  classNames?: SlotClasses<CardSlot>;
  /** Classes for variants registered through `CardVariantOverrides`. */
  variants?: Partial<Record<keyof CardVariantOverrides, SlotValue<CardSlot>>>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Card?: CardThemeConfig;
  }
}

const CardClassesContext = React.createContext<Record<CardSlot, string> | null>(
  null,
);

/** The enclosing Card's resolved slot classes, or the recipe defaults for a part rendered on its own. */
function useCardClasses() {
  const classes = React.useContext(CardClassesContext);
  const config = useComponentConfig("Card");
  return (
    classes ??
    cardRecipe(
      { padding: config.defaultProps?.padding },
      { classNames: config.classNames },
    )
  );
}

const Card = React.forwardRef<HTMLDivElement, CardProps>(
  function Card(props, ref) {
    const config = useComponentConfig("Card");
    const {
      variant = config.defaultProps?.variant ?? "default",
      padding = config.defaultProps?.padding ?? "default",
      interactive = config.defaultProps?.interactive ?? false,
      selected = false,
      className,
      classNames,
      override,
      ...rest
    } = props;

    const classes = cardRecipe(
      {
        variant: variant as CardRecipeVariant,
        padding,
        interactive,
        selected,
      },
      {
        extend: config.variants
          ? {
              variant: config.variants as Record<string, SlotValue<CardSlot>>,
            }
          : undefined,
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

    const dataInteractive =
      interactive === false
        ? undefined
        : interactive === true
          ? "true"
          : interactive;

    return (
      <CardClassesContext.Provider value={classes}>
        <div
          {...rest}
          ref={ref}
          data-fish-component="Card"
          data-variant={variant}
          data-padding={padding}
          data-interactive={dataInteractive}
          data-selected={selected ? "true" : undefined}
          className={classes.root}
        />
      </CardClassesContext.Provider>
    );
  },
);

function cardPart<E extends HTMLElement>(
  slot: Exclude<CardSlot, "root">,
  tag: "div" | "h3" | "p",
) {
  const Part = React.forwardRef<E, React.HTMLAttributes<E>>(function CardPart(
    { className, ...props },
    ref,
  ) {
    const classes = useCardClasses();
    return React.createElement(tag, {
      ...props,
      ref,
      "data-slot": slot,
      className: cn(classes[slot], className),
    });
  });
  Part.displayName = `Card${slot[0].toUpperCase()}${slot.slice(1)}`;
  return Part;
}

const CardHeader = cardPart<HTMLDivElement>("header", "div");
const CardTitle = cardPart<HTMLHeadingElement>("title", "h3");
const CardDescription = cardPart<HTMLParagraphElement>("description", "p");
const CardContent = cardPart<HTMLDivElement>("content", "div");
const CardFooter = cardPart<HTMLDivElement>("footer", "div");

export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  cardRecipe,
  CardTitle,
};

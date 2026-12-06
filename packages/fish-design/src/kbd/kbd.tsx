import * as React from "react";

import { responsiveAttr, type SlotClasses } from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  kbdGroupRecipe,
  type KbdGroupSlot,
  kbdRecipe,
  type KbdSize,
  type KbdSlot,
  type KbdVariant,
} from "./kbd.recipe";

export type { KbdGroupSlot, KbdSize, KbdSlot, KbdVariant };

const KBD_SIZES = ["sm", "md"] as const;

export interface KbdProps extends React.HTMLAttributes<HTMLElement> {
  /** Keycap height and horizontal padding: `sm` (20px) or `md` (24px `control-xs`). */
  size?: FishSize<KbdSize>;
  /** Surface treatment: `subtle` (`fill/weak`), `outline` or tactile `elevated`. */
  variant?: KbdVariant;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<KbdSlot>;
  /** Escape hatch: replaces the recipe's whole property family per slot. */
  override?: SlotClasses<KbdSlot>;
}

export interface KbdGroupProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Optional joiner rendered between adjacent keycaps (e.g. `"+"` or `"then"`). */
  separator?: React.ReactNode;
  /** Per-slot class overrides (`root`, `separator`). */
  classNames?: SlotClasses<KbdGroupSlot>;
  /** Escape hatch: replaces the recipe's whole property family per slot. */
  override?: SlotClasses<KbdGroupSlot>;
}

export interface KbdThemeConfig {
  defaultProps?: Pick<KbdProps, "size" | "variant">;
  classNames?: {
    Kbd?: SlotClasses<KbdSlot>;
    KbdGroup?: SlotClasses<KbdGroupSlot>;
  };
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Kbd?: KbdThemeConfig;
  }
}

const Kbd = React.forwardRef<HTMLElement, KbdProps>(function Kbd(
  {
    size: sizeProp,
    variant: variantProp,
    className,
    classNames,
    override,
    ...props
  },
  ref,
) {
  const config = useComponentConfig("Kbd");
  const size = useSizeValue<KbdSize>(
    sizeProp,
    config.defaultProps?.size,
    "md",
    KBD_SIZES,
  );
  const variant = variantProp ?? config.defaultProps?.variant ?? "subtle";
  const classes = kbdRecipe(
    { size, variant },
    {
      classNames: {
        root: [config.classNames?.Kbd?.root, classNames?.root, className]
          .filter(Boolean)
          .join(" "),
      },
      override,
    },
  );
  return (
    <kbd
      ref={ref}
      data-fish-component="Kbd"
      data-slot="root"
      data-size={responsiveAttr(size)}
      data-variant={variant}
      className={classes.root}
      {...props}
    />
  );
});

const KbdGroup = React.forwardRef<HTMLSpanElement, KbdGroupProps>(
  function KbdGroup(
    { separator, children, className, classNames, override, ...props },
    ref,
  ) {
    const config = useComponentConfig("Kbd");
    const classes = kbdGroupRecipe(
      {},
      {
        classNames: {
          ...config.classNames?.KbdGroup,
          ...classNames,
          root: [config.classNames?.KbdGroup?.root, classNames?.root, className]
            .filter(Boolean)
            .join(" "),
        },
        override,
      },
    );
    const items = React.Children.toArray(children).filter(Boolean);
    return (
      <span
        ref={ref}
        data-fish-component="KbdGroup"
        data-slot="root"
        className={classes.root}
        {...props}
      >
        {separator == null
          ? children
          : items.map((item, index) => (
              <React.Fragment key={index}>
                {index > 0 ? (
                  <span
                    data-slot="separator"
                    aria-hidden="true"
                    className={classes.separator}
                  >
                    {separator}
                  </span>
                ) : null}
                {item}
              </React.Fragment>
            ))}
      </span>
    );
  },
);

export { Kbd, KbdGroup, kbdGroupRecipe, kbdRecipe };

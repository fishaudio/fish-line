import * as React from "react";

import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  type SeparatorOrientation,
  separatorRecipe,
  type SeparatorSlot,
  type SeparatorTone,
} from "./separator.recipe";

export type { SeparatorOrientation, SeparatorSlot, SeparatorTone };

export interface SeparatorProps extends React.HTMLAttributes<HTMLDivElement> {
  /** The line's direction: a row between stacked blocks, or a column between items in a row. */
  orientation?: SeparatorOrientation;
  /** `default` is `border/divider`; `light` is `border/border-light`, for a line inside a surface. */
  tone?: SeparatorTone;
  /** A vertical line in a flex row takes the row's height instead of needing a height of its own. */
  flexItem?: boolean;
  /** `true` (default) hides the line from assistive technology; `false` exposes it as a `separator`. */
  decorative?: boolean;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<SeparatorSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SeparatorSlot>;
}

export interface SeparatorThemeConfig {
  defaultProps?: Pick<SeparatorProps, "tone">;
  classNames?: SlotClasses<SeparatorSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Separator?: SeparatorThemeConfig;
  }
}

const Separator = React.forwardRef<HTMLDivElement, SeparatorProps>(
  function Separator(props, ref) {
    const config = useComponentConfig("Separator");
    const {
      orientation = "horizontal",
      tone = config.defaultProps?.tone ?? "default",
      flexItem = false,
      decorative = true,
      className,
      classNames,
      override,
      ...rest
    } = props;
    const classes = separatorRecipe(
      { orientation, tone, flexItem },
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
      <div
        role={decorative ? "none" : "separator"}
        // Horizontal is the role's default orientation.
        aria-orientation={
          !decorative && orientation === "vertical" ? "vertical" : undefined
        }
        {...rest}
        ref={ref}
        data-fish-component="Separator"
        data-orientation={orientation}
        className={classes.root}
      />
    );
  },
);

export { Separator, separatorRecipe };

import * as ProgressPrimitive from "@radix-ui/react-progress";
import * as React from "react";

import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import { progressRecipe, type ProgressSlot } from "./progress.recipe";

export type { ProgressSlot };

export interface ProgressProps extends React.ComponentPropsWithoutRef<
  typeof ProgressPrimitive.Root
> {
  /** Per-slot class overrides. `className` targets the root (the bar). */
  classNames?: SlotClasses<ProgressSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<ProgressSlot>;
}

export interface ProgressThemeConfig {
  classNames?: SlotClasses<ProgressSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Progress?: ProgressThemeConfig;
  }
}

const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(
  function Progress(props, ref) {
    const config = useComponentConfig("Progress");
    const {
      className,
      classNames,
      override,
      value,
      max = 100,
      ...rest
    } = props;
    const classes = progressRecipe(
      {},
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
    const share =
      value == null ? 0 : Math.min(100, Math.max(0, (value / max) * 100));

    return (
      <ProgressPrimitive.Root
        {...rest}
        ref={ref}
        value={value}
        max={max}
        className={classes.root}
        data-fish-component="Progress"
      >
        <ProgressPrimitive.Indicator
          data-slot="indicator"
          className={classes.indicator}
          style={{ transform: `translateX(-${100 - share}%)` }}
        />
      </ProgressPrimitive.Root>
    );
  },
);

export { Progress, progressRecipe };

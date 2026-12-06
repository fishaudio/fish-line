import * as React from "react";

import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  skeletonGroupRecipe,
  type SkeletonGroupSlot,
  type SkeletonGroupSpacing,
  skeletonRecipe,
  type SkeletonRounded,
  type SkeletonSlot,
} from "./skeleton.recipe";

export type {
  SkeletonGroupSlot,
  SkeletonGroupSpacing,
  SkeletonRounded,
  SkeletonSlot,
};

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Corner radius in px; `"8"` is the library's loading block, `"full"` a pill or avatar. */
  rounded?: SkeletonRounded;
  /** Sweep the shimmer band across the block. `false` renders a resting block. */
  animate?: boolean;
  /** Box width: a px number or any CSS length. Omitted, the block fills its container. */
  width?: number | string;
  /** Box height: a px number or any CSS length. Omitted, the block is a 16px text line. */
  height?: number | string;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<SkeletonSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SkeletonSlot>;
}

export interface SkeletonThemeConfig {
  defaultProps?: Pick<SkeletonProps, "rounded" | "animate">;
  classNames?: SlotClasses<SkeletonSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Skeleton?: SkeletonThemeConfig;
  }
}

const length = (value: number | string | undefined) =>
  typeof value === "number" ? `${value}px` : value;

const Skeleton = React.forwardRef<HTMLDivElement, SkeletonProps>(
  function Skeleton(props, ref) {
    const config = useComponentConfig("Skeleton");
    const {
      rounded = config.defaultProps?.rounded ?? "8",
      animate = config.defaultProps?.animate ?? true,
      width,
      height,
      className,
      classNames,
      override,
      style,
      ...rest
    } = props;

    const classes = skeletonRecipe(
      { rounded },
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
        {...rest}
        ref={ref}
        data-fish-component="Skeleton"
        data-rounded={rounded}
        data-animate={animate || undefined}
        className={classes.root}
        style={{ width: length(width), height: length(height), ...style }}
      >
        {animate ? (
          <span
            aria-hidden="true"
            data-slot="shimmer"
            className={classes.shimmer}
          />
        ) : null}
      </div>
    );
  },
);

export interface SkeletonGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Number of text lines. */
  count?: number;
  /** Gap between lines: 4, 8 or 16px. */
  spacing?: SkeletonGroupSpacing;
  /** Width of the last line; the others fill the column. */
  lastWidth?: number | string;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<SkeletonGroupSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SkeletonGroupSlot>;
}

const SkeletonGroup = React.forwardRef<HTMLDivElement, SkeletonGroupProps>(
  function SkeletonGroup(props, ref) {
    const {
      count = 1,
      spacing = "md",
      lastWidth = "75%",
      className,
      classNames,
      override,
      ...rest
    } = props;
    const classes = skeletonGroupRecipe(
      { spacing },
      {
        classNames: {
          ...classNames,
          root: [classNames?.root, className].filter(Boolean).join(" "),
        },
        override,
      },
    );
    return (
      <div
        {...rest}
        ref={ref}
        data-fish-component="SkeletonGroup"
        data-spacing={spacing}
        className={classes.root}
      >
        {Array.from({ length: count }, (_, index) => (
          <Skeleton
            key={index}
            data-slot="line"
            width={index === count - 1 ? lastWidth : "100%"}
            className={classes.line}
          />
        ))}
      </div>
    );
  },
);

export { Skeleton, SkeletonGroup, skeletonGroupRecipe, skeletonRecipe };

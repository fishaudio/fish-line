import { Slot } from "@radix-ui/react-slot";
import * as React from "react";

import {
  type Responsive,
  responsiveAttr,
  type SlotClasses,
} from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  containerRecipe,
  type ContainerSize,
  type ContainerSlot,
  type GapSpace,
  type GridColumns,
  gridItemRecipe,
  type GridItemSlot,
  gridRecipe,
  type GridSlot,
  type GridSpan,
  type PaddingSpace,
  type Space,
  type StackAlign,
  type StackDirection,
  type StackJustify,
  stackRecipe,
  type StackSlot,
} from "./layout.recipe";

export type {
  ContainerSize,
  ContainerSlot,
  GapSpace,
  GridColumns,
  GridItemSlot,
  GridSlot,
  GridSpan,
  PaddingSpace,
  Space,
  StackAlign,
  StackDirection,
  StackJustify,
  StackSlot,
};

type Base = React.HTMLAttributes<HTMLDivElement> & {
  /** Render the child element as the root (Radix Slot). */
  asChild?: boolean;
};

type Overridable<Slot extends string> = {
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<Slot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<Slot>;
};

export interface StackProps extends Base, Overridable<StackSlot> {
  /** Auto-layout direction; `column` is the default frame. */
  direction?: Responsive<StackDirection>;
  /** Item spacing in Tailwind units (px / 4) or semantic `--fish-space-*` tokens (`card`, `panel`, `section`). */
  gap?: Responsive<GapSpace>;
  /** Counter-axis alignment. */
  align?: StackAlign;
  /** Main-axis distribution. */
  justify?: StackJustify;
  /** Figma `Wrap`. */
  wrap?: boolean;
  /** Horizontal padding in Tailwind units or semantic `--fish-space-*` tokens (`card`, `panel`, `dialog`). */
  px?: Responsive<PaddingSpace>;
  /** Vertical padding in Tailwind units or semantic `--fish-space-*` tokens (`card`, `panel`, `dialog`). */
  py?: Responsive<PaddingSpace>;
}

export interface GridProps extends Base, Overridable<GridSlot> {
  /** Grid column count. */
  columns?: Responsive<GridColumns>;
  /** Both gaps at once. */
  gap?: Responsive<GapSpace>;
  /** Grid column gap. */
  gapX?: Responsive<GapSpace>;
  /** Grid row gap. */
  gapY?: Responsive<GapSpace>;
  align?: StackAlign;
  px?: Responsive<PaddingSpace>;
  py?: Responsive<PaddingSpace>;
}

export interface GridItemProps extends Base, Overridable<GridItemSlot> {
  /** Columns the item spans; `full` spans every column at any count. */
  span?: Responsive<GridSpan>;
}

export interface ContainerProps extends Base, Overridable<ContainerSlot> {
  /** Page width: `form` 480px, `content` 1172px (landing container slot), `page` 1440px, `full`. */
  size?: ContainerSize;
  /** Side gutters in Tailwind units or semantic `--fish-space-*` tokens. */
  gutter?: Responsive<PaddingSpace>;
}

export interface LayoutThemeConfig {
  defaultProps?: {
    Stack?: Pick<StackProps, "gap">;
    Grid?: Pick<GridProps, "gapX" | "gapY">;
    Container?: Pick<ContainerProps, "size" | "gutter">;
  };
  classNames?: {
    Stack?: SlotClasses<StackSlot>;
    Grid?: SlotClasses<GridSlot>;
    GridItem?: SlotClasses<GridItemSlot>;
    Container?: SlotClasses<ContainerSlot>;
  };
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Layout?: LayoutThemeConfig;
  }
}

const root = (
  theme: SlotClasses<"root"> | undefined,
  classNames: SlotClasses<"root"> | undefined,
  className: string | undefined,
) => ({
  root: [theme?.root, classNames?.root, className].filter(Boolean).join(" "),
});

const Stack = React.forwardRef<HTMLDivElement, StackProps>(function Stack(
  {
    asChild = false,
    direction = "column",
    gap,
    align,
    justify,
    wrap,
    px,
    py,
    className,
    classNames,
    override,
    ...props
  },
  ref,
) {
  const config = useComponentConfig("Layout");
  const Comp = asChild ? Slot : "div";
  const classes = stackRecipe(
    {
      direction,
      gap: gap ?? config.defaultProps?.Stack?.gap,
      align,
      justify,
      wrap,
      px,
      py,
    },
    {
      classNames: root(config.classNames?.Stack, classNames, className),
      override,
    },
  );
  return (
    <Comp
      ref={ref}
      data-fish-component="Stack"
      data-direction={responsiveAttr(direction)}
      className={classes.root}
      {...props}
    />
  );
});

const Grid = React.forwardRef<HTMLDivElement, GridProps>(function Grid(
  {
    asChild = false,
    columns = "1",
    gap,
    gapX,
    gapY,
    align,
    px,
    py,
    className,
    classNames,
    override,
    ...props
  },
  ref,
) {
  const config = useComponentConfig("Layout");
  const Comp = asChild ? Slot : "div";
  const classes = gridRecipe(
    {
      columns,
      gapX: gapX ?? gap ?? config.defaultProps?.Grid?.gapX,
      gapY: gapY ?? gap ?? config.defaultProps?.Grid?.gapY,
      align,
      px,
      py,
    },
    {
      classNames: root(config.classNames?.Grid, classNames, className),
      override,
    },
  );
  return (
    <Comp
      ref={ref}
      data-fish-component="Grid"
      data-columns={responsiveAttr(columns)}
      className={classes.root}
      {...props}
    />
  );
});

const GridItem = React.forwardRef<HTMLDivElement, GridItemProps>(
  function GridItem(
    { asChild = false, span = "1", className, classNames, override, ...props },
    ref,
  ) {
    const config = useComponentConfig("Layout");
    const Comp = asChild ? Slot : "div";
    const classes = gridItemRecipe(
      { span },
      {
        classNames: root(config.classNames?.GridItem, classNames, className),
        override,
      },
    );
    return (
      <Comp
        ref={ref}
        data-fish-component="GridItem"
        data-span={responsiveAttr(span)}
        className={classes.root}
        {...props}
      />
    );
  },
);

const Container = React.forwardRef<HTMLDivElement, ContainerProps>(
  function Container(
    {
      asChild = false,
      size: sizeProp,
      gutter,
      className,
      classNames,
      override,
      ...props
    },
    ref,
  ) {
    const config = useComponentConfig("Layout");
    const size = sizeProp ?? config.defaultProps?.Container?.size ?? "content";
    const Comp = asChild ? Slot : "div";
    const classes = containerRecipe(
      { size, gutter: gutter ?? config.defaultProps?.Container?.gutter },
      {
        classNames: root(config.classNames?.Container, classNames, className),
        override,
      },
    );
    return (
      <Comp
        ref={ref}
        data-fish-component="Container"
        data-size={size}
        className={classes.root}
        {...props}
      />
    );
  },
);

export {
  Container,
  containerRecipe,
  Grid,
  GridItem,
  gridItemRecipe,
  gridRecipe,
  Stack,
  stackRecipe,
};

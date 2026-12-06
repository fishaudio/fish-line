import * as React from "react";

import { CopyButton } from "../copy-button/copy-button";
import { cn, cnOverride } from "../system/cn";
import {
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
  type DescriptionItemSpan,
  descriptionItemSpanRecipe,
  type DescriptionListColumns,
  type DescriptionListLayout,
  descriptionListRecipe,
  type DescriptionListSize,
  type DescriptionListSlot,
} from "./description-list.recipe";

export type {
  DescriptionItemSpan,
  DescriptionListColumns,
  DescriptionListLayout,
  DescriptionListSize,
  DescriptionListSlot,
};

const ALLOWED_SIZES = ["sm", "md", "lg"] as const;

export interface DescriptionListProps extends React.ComponentPropsWithoutRef<"dl"> {
  /**
   * Figma `Property 1` / `Direction`:
   * - `horizontal` (default): vertical stack of horizontal term–value rows
   * - `vertical`: multi-column grid of stacked term–value pairs (defaults to 2 columns)
   * - `stacked`: single-column list of stacked term–value pairs
   */
  layout?: Responsive<DescriptionListLayout>;
  /** Grid column count when `layout="vertical"` (defaults to `"2"`). */
  columns?: Responsive<DescriptionListColumns>;
  /** Typography and term-column scale: `sm`, `md` (the design's 12/16 + 14/20), or `lg`. */
  size?: FishSize<DescriptionListSize>;
  /** Render hairline `border/divider` separators between rows. */
  divided?: boolean;
  /** Per-slot class overrides. `className` targets the `<dl>` root. */
  classNames?: SlotClasses<DescriptionListSlot>;
  /** Escape hatch: replaces the recipe's whole property family per slot. */
  override?: SlotClasses<DescriptionListSlot>;
}

export interface DescriptionItemProps extends React.ComponentPropsWithoutRef<"div"> {
  /** Number of grid columns this item spans inside a `vertical` grid layout. */
  span?: Responsive<DescriptionItemSpan>;
}

export type DescriptionTermProps = React.ComponentPropsWithoutRef<"dt">;

export interface DescriptionDetailsProps extends React.ComponentPropsWithoutRef<"dd"> {
  /** When set, appends a 24px Ghost `CopyButton` that copies `copyValue`. */
  copyValue?: string;
  /** Accessible name for the built-in copy button (default `"Copy"`). */
  copyLabel?: string;
  /** Trailing inline action or badge rendered beside the value. */
  action?: React.ReactNode;
}

export interface DescriptionListThemeConfig {
  defaultProps?: Pick<
    DescriptionListProps,
    "layout" | "columns" | "size" | "divided"
  >;
  classNames?: SlotClasses<DescriptionListSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    DescriptionList?: DescriptionListThemeConfig;
  }
}

interface DescriptionListContextValue {
  classes: Record<DescriptionListSlot, string>;
  override?: SlotClasses<DescriptionListSlot>;
}

const DescriptionListContext = React.createContext<DescriptionListContextValue>(
  {
    classes: descriptionListRecipe(),
  },
);

const DescriptionList = React.forwardRef<
  HTMLDListElement,
  DescriptionListProps
>(function DescriptionList(
  {
    layout: layoutProp,
    columns: columnsProp,
    size: sizeProp,
    divided: dividedProp,
    className,
    classNames,
    override,
    ...props
  },
  ref,
) {
  const config = useComponentConfig("DescriptionList");
  const layout = layoutProp ?? config.defaultProps?.layout ?? "horizontal";
  const columns =
    columnsProp ??
    config.defaultProps?.columns ??
    (layout === "vertical" ? "2" : undefined);
  const size = useSizeValue<DescriptionListSize>(
    sizeProp,
    config.defaultProps?.size,
    "md",
    ALLOWED_SIZES,
  );
  const divided = dividedProp ?? config.defaultProps?.divided ?? false;
  const classes = descriptionListRecipe(
    { layout, columns, size, divided },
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
  const ctx = React.useMemo<DescriptionListContextValue>(
    () => ({ classes, override }),
    [classes, override],
  );
  return (
    <DescriptionListContext.Provider value={ctx}>
      <dl
        ref={ref}
        data-fish-component="DescriptionList"
        data-slot="root"
        data-layout={responsiveAttr(layout)}
        data-size={responsiveAttr(size)}
        data-divided={divided || undefined}
        className={classes.root}
        {...props}
      />
    </DescriptionListContext.Provider>
  );
});
DescriptionList.displayName = "DescriptionList";

const DescriptionItem = React.forwardRef<HTMLDivElement, DescriptionItemProps>(
  function DescriptionItem({ span, className, ...props }, ref) {
    const { classes, override } = React.useContext(DescriptionListContext);
    const spanClasses = span
      ? descriptionItemSpanRecipe({ span }).root
      : undefined;
    return (
      <div
        ref={ref}
        data-slot="item"
        data-span={span ? responsiveAttr(span) : undefined}
        className={cnOverride(
          cn(classes.item, spanClasses, className),
          override?.item,
        )}
        {...props}
      />
    );
  },
);
DescriptionItem.displayName = "DescriptionItem";

const DescriptionTerm = React.forwardRef<HTMLElement, DescriptionTermProps>(
  function DescriptionTerm({ className, ...props }, ref) {
    const { classes, override } = React.useContext(DescriptionListContext);
    return (
      <dt
        ref={ref}
        data-slot="term"
        className={cnOverride(cn(classes.term, className), override?.term)}
        {...props}
      />
    );
  },
);
DescriptionTerm.displayName = "DescriptionTerm";

const DescriptionDetails = React.forwardRef<
  HTMLElement,
  DescriptionDetailsProps
>(function DescriptionDetails(
  { copyValue, copyLabel = "Copy", action, children, className, ...props },
  ref,
) {
  const { classes, override } = React.useContext(DescriptionListContext);
  const hasActions = copyValue !== undefined || action != null;
  return (
    <dd
      ref={ref}
      data-slot="details"
      className={cnOverride(cn(classes.details, className), override?.details)}
      {...props}
    >
      <span
        data-slot="value"
        className={cnOverride(classes.value, override?.value)}
      >
        {children}
      </span>
      {hasActions ? (
        <span
          data-slot="actions"
          className={cnOverride(classes.actions, override?.actions)}
        >
          {copyValue !== undefined ? (
            <CopyButton value={copyValue} aria-label={copyLabel} />
          ) : null}
          {action}
        </span>
      ) : null}
    </dd>
  );
});
DescriptionDetails.displayName = "DescriptionDetails";

export {
  DescriptionDetails,
  DescriptionItem,
  DescriptionList,
  descriptionListRecipe,
  DescriptionTerm,
};

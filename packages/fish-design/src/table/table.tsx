import * as React from "react";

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
  type TableCellContent,
  type TableCellEmphasis,
  type TableHeadAlign,
  type TableHeadSort,
  type TableHeadType,
  type TablePinned,
  tableRecipe,
  type TableSize,
  type TableSlot,
} from "./table.recipe";

export type {
  TableCellContent,
  TableCellEmphasis,
  TableHeadAlign,
  TableHeadSort,
  TableHeadType,
  TablePinned,
  TableSize,
  TableSlot,
};

export interface TableProps extends React.TableHTMLAttributes<HTMLTableElement> {
  /** Figma Cell `Size`: 56px (default) or 40px body rows, a breakpoint map or a theme size preset. */
  size?: FishSize<TableSize>;
  /** Wrap the table in the relative `overflow-auto` scroller with the thin scrollbar (default). `false` when the caller owns scrolling. */
  scrollable?: boolean;
  /** Keep the header row in view while the body scrolls. The scroller needs a bounded height (`classNames={{ wrapper: "h-full" }}` in a sized box). */
  stickyHeader?: boolean;
  /** Per-slot class overrides for every part rendered inside. `className` targets the `<table>`. */
  classNames?: SlotClasses<TableSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<TableSlot>;
}

export interface TableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {
  /** The selected row (`data-state="selected"`, `fill/default`). A caller-set `data-state` wins. */
  selected?: boolean;
}

export interface TableHeadProps extends Omit<
  React.ThHTMLAttributes<HTMLTableCellElement>,
  "align"
> {
  /** Figma `Type`: `checkbox` is the 48px, 12px-padded selection column. */
  type?: TableHeadType;
  /** Figma `Align`: `right` right-aligns the label and puts the sort icon before it. */
  align?: TableHeadAlign;
  /** Figma `Sort`: the 14px sort icon, the sorted label colour and `aria-sort`. The caller owns the control that sorts. */
  sort?: TableHeadSort;
  /** Keep the column in view at the scroller's right edge; set it on the column's header cell and on each of its cells. */
  pinned?: TablePinned;
  /** Per-slot class overrides (`head`, `content`, `sortIcon`). `className` targets the `th`. */
  classNames?: SlotClasses<TableSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<TableSlot>;
}

export interface TableCellProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  /** Figma `Content` the cell owns: text, a number, the 48px checkbox column, or a right-aligned 4px row of actions. */
  content?: TableCellContent;
  /** `strong` is the structured label's Onest Medium in `text/title`, for subtotal and total rows. */
  emphasis?: TableCellEmphasis;
  /** Figma `Leading` / `Avatar`: a 24px slot (a 16px icon, a 24px Avatar) before the text. Renders the structured row. */
  leading?: React.ReactNode;
  /** Figma `Text + Description`: Onest 12/16 helper copy under the label. Renders the structured row. */
  description?: React.ReactNode;
  /** Keep the column in view at the scroller's right edge; set it on the column's header cell and on each of its cells. */
  pinned?: TablePinned;
  /** Per-slot class overrides (`cell`, `content`, `leading`, `text`, `label`, `description`). `className` targets the `td`. */
  classNames?: SlotClasses<TableSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<TableSlot>;
}

export interface TableThemeConfig {
  defaultProps?: Pick<TableProps, "size" | "scrollable" | "stickyHeader">;
  classNames?: SlotClasses<TableSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Table?: TableThemeConfig;
  }
}

const TABLE_SIZES = Object.keys(tableRecipe.config.variants!.size);

type TableContextValue = {
  size: Responsive<TableSize>;
  stickyHeader: boolean;
  classNames: SlotClasses<TableSlot>;
  override?: SlotClasses<TableSlot>;
};
const TableContext = React.createContext<TableContextValue | null>(null);

type RecipeProps = NonNullable<Parameters<typeof tableRecipe>[0]>;

/** The recipe for one part: the enclosing Table's size and classNames (or the theme's), then the part's own. */
function useTableClasses(
  slot: TableSlot,
  props: Omit<RecipeProps, "size" | "stickyHeader">,
  classNames?: SlotClasses<TableSlot>,
  className?: string,
  override?: SlotClasses<TableSlot>,
) {
  const table = React.useContext(TableContext);
  const config = useComponentConfig("Table");
  const size = useSizeValue(
    table?.size,
    config.defaultProps?.size,
    "56",
    TABLE_SIZES,
  );
  const inherited = table ? table.classNames : config.classNames;
  return tableRecipe(
    { ...props, size, stickyHeader: table?.stickyHeader },
    {
      classNames: {
        ...inherited,
        ...classNames,
        [slot]: [inherited?.[slot], classNames?.[slot], className]
          .filter(Boolean)
          .join(" "),
      },
      override: {
        ...table?.override,
        ...override,
        [slot]: [table?.override?.[slot], override?.[slot]]
          .filter(Boolean)
          .join(" "),
      },
    },
  );
}

const Table = React.forwardRef<HTMLTableElement, TableProps>(
  function Table(props, ref) {
    const config = useComponentConfig("Table");
    const {
      size: sizeProp,
      scrollable = config.defaultProps?.scrollable ?? true,
      stickyHeader = config.defaultProps?.stickyHeader ?? false,
      className,
      classNames,
      override,
      ...rest
    } = props;

    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "56",
      TABLE_SIZES,
    );
    const context: TableContextValue = {
      size,
      stickyHeader,
      classNames: { ...config.classNames, ...classNames },
      override,
    };
    const classes = tableRecipe(
      { size },
      {
        classNames: {
          ...context.classNames,
          root: [context.classNames.root, className].filter(Boolean).join(" "),
        },
        override,
      },
    );

    const table = (
      <table
        {...rest}
        ref={ref}
        data-fish-component="Table"
        data-size={responsiveAttr(size)}
        className={classes.root}
      />
    );
    return (
      <TableContext.Provider value={context}>
        {scrollable ? (
          <div data-slot="wrapper" className={classes.wrapper}>
            {table}
          </div>
        ) : (
          table
        )}
      </TableContext.Provider>
    );
  },
);

function tablePart<E extends HTMLElement>(
  slot: "header" | "body" | "caption",
  tag: "thead" | "tbody" | "caption",
) {
  const Part = React.forwardRef<E, React.HTMLAttributes<E>>(function TablePart(
    { className, ...props },
    ref,
  ) {
    const classes = useTableClasses(slot, {}, undefined, className);
    return React.createElement(tag, {
      ...props,
      ref,
      "data-slot": slot,
      className: classes[slot] || undefined,
    });
  });
  Part.displayName = `Table${slot[0].toUpperCase()}${slot.slice(1)}`;
  return Part;
}

const TableHeader = tablePart<HTMLTableSectionElement>("header", "thead");
const TableBody = tablePart<HTMLTableSectionElement>("body", "tbody");
const TableCaption = tablePart<HTMLTableCaptionElement>("caption", "caption");

const TableRow = React.forwardRef<HTMLTableRowElement, TableRowProps>(
  function TableRow({ selected, className, ...props }, ref) {
    const classes = useTableClasses("row", {}, undefined, className);
    return (
      <tr
        data-state={selected ? "selected" : undefined}
        {...props}
        ref={ref}
        data-slot="row"
        className={classes.row}
      />
    );
  },
);

const ARIA_SORT: Record<TableHeadSort, React.AriaAttributes["aria-sort"]> = {
  none: undefined,
  sortable: "none",
  ascending: "ascending",
  descending: "descending",
};

// 14px lucide glyphs: chevrons-up-down, arrow-up, arrow-down.
const SORT_PATHS: Record<Exclude<TableHeadSort, "none">, string[]> = {
  sortable: ["m7 15 5 5 5-5", "m7 9 5-5 5 5"],
  ascending: ["m5 12 7-7 7 7", "M12 19V5"],
  descending: ["M12 5v14", "m19 12-7 7-7-7"],
};

const TableHead = React.forwardRef<HTMLTableCellElement, TableHeadProps>(
  function TableHead(props, ref) {
    const {
      type = "label",
      align = "left",
      sort = "none",
      pinned,
      className,
      classNames,
      override,
      children,
      ...rest
    } = props;
    const classes = useTableClasses(
      "head",
      { type, align, sort, pinned },
      classNames,
      className,
      override,
    );
    return (
      <th
        aria-sort={ARIA_SORT[sort]}
        {...rest}
        ref={ref}
        data-slot="head"
        data-type={type}
        data-align={align}
        data-sort={sort === "none" ? undefined : sort}
        data-pinned={pinned}
        className={classes.head}
      >
        {sort === "none" ? (
          children
        ) : (
          <span data-slot="content" className={classes.content}>
            {children}
            <svg
              data-slot="sort-icon"
              aria-hidden="true"
              className={classes.sortIcon}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {SORT_PATHS[sort].map((d) => (
                <path key={d} d={d} />
              ))}
            </svg>
          </span>
        )}
      </th>
    );
  },
);

const TableCell = React.forwardRef<HTMLTableCellElement, TableCellProps>(
  function TableCell(props, ref) {
    const {
      content = "text",
      emphasis = "default",
      leading,
      description,
      pinned,
      className,
      classNames,
      override,
      children,
      ...rest
    } = props;
    const classes = useTableClasses(
      "cell",
      { content, emphasis, pinned },
      classNames,
      className,
      override,
    );
    const structured = leading != null || description != null;
    return (
      <td
        {...rest}
        ref={ref}
        data-slot="cell"
        data-content={content}
        data-emphasis={emphasis}
        data-pinned={pinned}
        className={classes.cell}
      >
        {structured ? (
          <div data-slot="content" className={classes.content}>
            {leading != null ? (
              <span data-slot="leading" className={classes.leading}>
                {leading}
              </span>
            ) : null}
            <div data-slot="text" className={classes.text}>
              <span data-slot="label" className={classes.label}>
                {children}
              </span>
              {description != null ? (
                <span data-slot="description" className={classes.description}>
                  {description}
                </span>
              ) : null}
            </div>
          </div>
        ) : content === "actions" ? (
          <div data-slot="content" className={classes.content}>
            {children}
          </div>
        ) : (
          children
        )}
      </td>
    );
  },
);

export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  tableRecipe,
  TableRow,
};

import { ChevronLeft, ChevronRight, Ellipsis } from "lucide-react";
import * as React from "react";

import { Button } from "../button/button";
import { Input } from "../input/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../select/select";
import type { SlotClasses, SlotValue } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  paginationRecipe,
  type PaginationRecipeVariant,
  type PaginationSlot,
} from "./pagination.recipe";

/**
 * Augment this interface to register app-level Pagination variants:
 *
 * ```ts
 * declare module "@fishaudio/design/pagination" {
 *   interface PaginationVariantOverrides { compact: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.Pagination.variants.compact`), never at the call site. A
 * registered variant renders the Advanced composition.
 */
export interface PaginationVariantOverrides {}

export type PaginationVariant =
  | PaginationRecipeVariant
  | keyof PaginationVariantOverrides;
export type { PaginationSlot };

export interface PaginationProps extends React.HTMLAttributes<HTMLElement> {
  /** Figma `Type`: `simple | advanced | mini`; `advanced` is the set default. */
  variant?: PaginationVariant;
  /** The 1-based current page. */
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  /** Figma `Total` ("Total 50 items"): the caller's copy; omitted renders no element. */
  summary?: React.ReactNode;
  /** Figma `Show total count`: renders `summary`. */
  showTotalCount?: boolean;
  /** Figma `Show page count`: renders the rows-per-page Select (`advanced`). */
  showPageCount?: boolean;
  /** Figma `Show page jumper`: renders the "Go to [ ] Page" field (`advanced`). */
  showPageJumper?: boolean;
  /** Figma `More pages`: renders the `⋯` Buttons beside the five-page window (`advanced`). */
  morePages?: boolean;
  /** Accessible name of the previous-page button; defaults to the theme's, then "Previous page". */
  previousLabel?: string;
  /** Accessible name of the next-page button; defaults to the theme's, then "Next page". */
  nextLabel?: string;
  /** Figma `Go to` ("Go to"), before the jump field; defaults to the theme's, then "Go to". */
  jumpLabel?: React.ReactNode;
  /** Figma `Page` ("Page"), after the jump field; defaults to the theme's, then "Page". */
  pageLabel?: React.ReactNode;
  /** Rows per page, shown by the Select of the Advanced master. */
  pageSize?: number;
  /** The Select renders when `pageSizeOptions` and `onPageSizeChange` are given. */
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (pageSize: number) => void;
  /** Option copy ("10 items / Page" in the master); defaults to the number. */
  pageSizeLabel?: (pageSize: number) => React.ReactNode;
  /** @deprecated `showJump` is `variant="advanced"`; it applies when `variant` is not set. */
  showJump?: boolean;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<PaginationSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<PaginationSlot>;
}

export interface PaginationThemeConfig {
  defaultProps?: Pick<
    PaginationProps,
    | "variant"
    | "previousLabel"
    | "nextLabel"
    | "jumpLabel"
    | "pageLabel"
    | "pageSizeLabel"
  >;
  classNames?: SlotClasses<PaginationSlot>;
  /** Classes for variants registered through `PaginationVariantOverrides`. */
  variants?: Partial<
    Record<keyof PaginationVariantOverrides, SlotValue<PaginationSlot>>
  >;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Pagination?: PaginationThemeConfig;
  }
}

/** The master shows five consecutive pages; the `⋯` Buttons move by as many. */
const WINDOW = 5;

/** Five pages around the current one, clamped to the ends. */
function pageWindow(currentPage: number, totalPages: number) {
  const count = Math.max(0, Math.min(WINDOW, totalPages));
  const start = Math.max(
    1,
    Math.min(currentPage - Math.floor(WINDOW / 2), totalPages - count + 1),
  );
  return Array.from({ length: count }, (_, index) => start + index);
}

const Pagination = React.forwardRef<HTMLElement, PaginationProps>(
  function Pagination(props, ref) {
    const config = useComponentConfig("Pagination");
    const defaults = config.defaultProps;
    const {
      variant: variantProp,
      showJump,
      currentPage,
      totalPages,
      onPageChange,
      summary,
      showTotalCount = true,
      showPageCount = true,
      showPageJumper = true,
      morePages = true,
      previousLabel = defaults?.previousLabel ?? "Previous page",
      nextLabel = defaults?.nextLabel ?? "Next page",
      jumpLabel = defaults?.jumpLabel ?? "Go to",
      pageLabel = defaults?.pageLabel ?? "Page",
      pageSize,
      pageSizeOptions,
      onPageSizeChange,
      pageSizeLabel = defaults?.pageSizeLabel ?? String,
      className,
      classNames,
      override,
      ...rest
    } = props;
    const variant =
      variantProp ??
      (showJump ? "advanced" : (defaults?.variant ?? "advanced"));
    const advanced = variant !== "simple" && variant !== "mini";
    const classes = paginationRecipe(
      { variant: variant as PaginationRecipeVariant },
      {
        extend: config.variants
          ? {
              variant: config.variants as Record<
                string,
                SlotValue<PaginationSlot>
              >,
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

    const jumpLabelId = React.useId();
    const pageLabelId = React.useId();
    const [jumpValue, setJumpValue] = React.useState(String(currentPage));
    React.useEffect(() => {
      setJumpValue(String(currentPage));
    }, [currentPage]);

    const go = (page: number) => {
      if (page !== currentPage) onPageChange(page);
    };
    const commitJump = () => {
      const parsed = Number.parseInt(jumpValue, 10);
      if (Number.isNaN(parsed)) {
        setJumpValue(String(currentPage));
        return;
      }
      const clamped = Math.min(Math.max(parsed, 1), totalPages);
      setJumpValue(String(clamped));
      go(clamped);
    };

    const pageItem = (
      page: number,
      key: string,
      options: { current?: boolean; disabled?: boolean } = {},
    ) => {
      const current = options.current ?? page === currentPage;
      return (
        <Button
          key={key}
          size="32"
          variant="ghost"
          selected={current}
          aria-current={current ? "page" : undefined}
          disabled={options.disabled}
          data-slot="item"
          data-type="page"
          className={classes.item}
          onClick={() => go(page)}
        >
          {page}
        </Button>
      );
    };
    const moreItem = (target: number, key: string) => (
      <Button
        key={key}
        iconOnly
        size="32"
        variant="ghost"
        aria-label={String(target)}
        data-slot="item"
        data-type="more"
        className={classes.item}
        onClick={() => go(target)}
      >
        <Ellipsis aria-hidden="true" />
      </Button>
    );

    let pages: React.ReactNode = null;
    if (variant === "simple") {
      pages = (
        <>
          {pageItem(currentPage, "current", { current: true })}
          <span
            data-slot="separator"
            aria-hidden="true"
            className={classes.separator}
          >
            /
          </span>
          {pageItem(totalPages, "last", {
            current: false,
            disabled: currentPage >= totalPages,
          })}
        </>
      );
    } else if (advanced) {
      const window = pageWindow(currentPage, totalPages);
      pages = (
        <>
          {morePages && window[0] > 1
            ? moreItem(Math.max(1, currentPage - WINDOW), "more-before")
            : null}
          {window.map((page) => pageItem(page, String(page)))}
          {morePages && window.length && window[window.length - 1] < totalPages
            ? moreItem(Math.min(totalPages, currentPage + WINDOW), "more-after")
            : null}
        </>
      );
    }

    return (
      <nav
        {...rest}
        ref={ref}
        data-fish-component="Pagination"
        data-variant={variant}
        className={classes.root}
      >
        {showTotalCount && summary != null && summary !== false ? (
          <span data-slot="summary" className={classes.summary}>
            {summary}
          </span>
        ) : null}
        <div data-slot="list" className={classes.list}>
          <Button
            iconOnly
            size="32"
            variant="ghost"
            aria-label={previousLabel}
            disabled={currentPage <= 1}
            data-slot="item"
            data-type="previous"
            className={classes.item}
            onClick={() => go(currentPage - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          {pages}
          <Button
            iconOnly
            size="32"
            variant="ghost"
            aria-label={nextLabel}
            disabled={currentPage >= totalPages}
            data-slot="item"
            data-type="next"
            className={classes.item}
            onClick={() => go(currentPage + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        {advanced && showPageCount && pageSizeOptions && onPageSizeChange ? (
          <Select
            value={pageSize != null ? String(pageSize) : undefined}
            onValueChange={(value) => onPageSizeChange(Number(value))}
          >
            <SelectTrigger
              size="32"
              pill={false}
              data-slot="page-size"
              className={classes.pageSize}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {pageSizeLabel(size)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        {advanced && showPageJumper ? (
          <span data-slot="jump" className={classes.jump}>
            <span
              id={jumpLabelId}
              data-slot="jump-label"
              className={classes.jumpLabel}
            >
              {jumpLabel}
            </span>
            <Input
              height={32}
              shape="rounded"
              inputMode="numeric"
              value={jumpValue}
              onChange={(event) => setJumpValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitJump();
                }
              }}
              onBlur={commitJump}
              aria-labelledby={`${jumpLabelId} ${pageLabelId}`}
              className={classes.jumpInput}
            />
            <span
              id={pageLabelId}
              data-slot="page-label"
              className={classes.pageLabel}
            >
              {pageLabel}
            </span>
          </span>
        ) : null}
      </nav>
    );
  },
);

export { Pagination, paginationRecipe };

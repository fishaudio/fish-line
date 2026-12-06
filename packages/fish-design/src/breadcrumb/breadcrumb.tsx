import { Slot } from "@radix-ui/react-slot";
import { ChevronRight, MoreHorizontal } from "lucide-react";
import * as React from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../dropdown-menu/dropdown-menu";
import { cn, cnOverride } from "../system/cn";
import {
  mapResponsive,
  responsiveAttr,
  type SlotClasses,
} from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  type BreadcrumbFigmaSize,
  breadcrumbRecipe,
  type BreadcrumbSize,
  type BreadcrumbSlot,
} from "./breadcrumb.recipe";

export type { BreadcrumbFigmaSize, BreadcrumbSize, BreadcrumbSlot };

const ALLOWED_SIZES = [
  "s-24px",
  "md-32px",
  "lg-40px",
  "sm",
  "md",
  "lg",
] as const;

const SIZE_TO_FIGMA: Record<BreadcrumbSize, BreadcrumbFigmaSize> = {
  "s-24px": "s-24px",
  "md-32px": "md-32px",
  "lg-40px": "lg-40px",
  sm: "s-24px",
  md: "md-32px",
  lg: "lg-40px",
};

export type BreadcrumbSeparatorType = "slash" | "chevron";

export interface BreadcrumbCollapsedItem {
  /** Visible folder or route name inside the collapsed menu. */
  label: React.ReactNode;
  /** Optional navigation href when rendered as a link item. */
  href?: string;
  /** Selection handler invoked when the hidden ancestor is chosen. */
  onSelect?: () => void;
}

export interface BreadcrumbProps extends React.ComponentPropsWithoutRef<"nav"> {
  /** Figma `Size`: `s-24px` (`sm`), `md-32px` (`md`), or `lg-40px` (`lg`). */
  size?: FishSize<BreadcrumbSize>;
  /** Default separator inherited by every `<BreadcrumbSeparator />` (`"slash"` default `/`, `"chevron"` `>`, or custom ReactNode). */
  separator?: BreadcrumbSeparatorType | React.ReactNode;
  /** Accessible label for collapsed `<BreadcrumbEllipsis />` screen-reader text (default `"More"`). */
  moreLabel?: string;
  /** Per-slot class overrides. `className` targets the `<nav>` root. */
  classNames?: SlotClasses<BreadcrumbSlot>;
  /** Escape hatch: replaces the recipe's whole property family per slot. */
  override?: SlotClasses<BreadcrumbSlot>;
}

export type BreadcrumbListProps = React.ComponentPropsWithoutRef<"ol">;
export type BreadcrumbItemProps = React.ComponentPropsWithoutRef<"li">;

export interface BreadcrumbLinkProps extends React.ComponentPropsWithoutRef<"a"> {
  /** Render child element (such as React Router `<Link>`) as the link slot. */
  asChild?: boolean;
}

export type BreadcrumbPageProps = React.ComponentPropsWithoutRef<"span">;
export interface BreadcrumbSeparatorProps extends React.ComponentPropsWithoutRef<"li"> {
  /** Figma `.BreadcrumbSeparator` `Type`: `"slash"` (`/` default) or `"chevron"` (`>`). */
  type?: BreadcrumbSeparatorType;
}

export interface BreadcrumbEllipsisProps extends React.ComponentPropsWithoutRef<"span"> {
  /** Override screen-reader text / accessible button name for this ellipsis instance. */
  label?: string;
  /** Optional collapsed middle ancestors; when provided, clicking `...` opens a `DropdownMenu` listing them. */
  items?: readonly BreadcrumbCollapsedItem[];
}

export interface BreadcrumbThemeConfig {
  defaultProps?: Pick<BreadcrumbProps, "size" | "separator" | "moreLabel">;
  classNames?: SlotClasses<BreadcrumbSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Breadcrumb?: BreadcrumbThemeConfig;
  }
}

/** The design's `Icon / Fish / slash-divider`. */
function SlashDividerIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M16.1958 1.59811C16.418 1.15353 16.9582 0.973478 17.4028 1.19577C17.847 1.41823 18.0273 1.9584 17.8051 2.4028L7.80513 22.4028C7.58288 22.8471 7.04251 23.027 6.5981 22.8051C6.15358 22.5829 5.97361 22.0427 6.19576 21.5981L16.1958 1.59811Z"
        fill="currentColor"
      />
    </svg>
  );
}

function resolveSeparatorGlyph(
  explicitChildren: React.ReactNode,
  type: BreadcrumbSeparatorType | undefined,
  contextSeparator: BreadcrumbProps["separator"],
) {
  if (explicitChildren !== undefined && explicitChildren !== null) {
    return explicitChildren;
  }
  const chosen = type ?? contextSeparator ?? "slash";
  if (chosen === "slash" || chosen === "/") {
    return <SlashDividerIcon />;
  }
  if (chosen === "chevron" || chosen === ">") {
    return <ChevronRight />;
  }
  return chosen;
}
interface BreadcrumbContextValue {
  classes: Record<BreadcrumbSlot, string>;
  override?: SlotClasses<BreadcrumbSlot>;
  separator?: BreadcrumbProps["separator"];
  moreLabel: string;
}

const BreadcrumbContext = React.createContext<BreadcrumbContextValue>({
  classes: breadcrumbRecipe(),
  moreLabel: "More",
});

const Breadcrumb = React.forwardRef<HTMLElement, BreadcrumbProps>(
  function Breadcrumb(
    {
      size: sizeProp,
      separator,
      moreLabel: moreLabelProp,
      className,
      classNames,
      override,
      "aria-label": ariaLabel = "breadcrumb",
      ...props
    },
    ref,
  ) {
    const config = useComponentConfig("Breadcrumb");
    const rawSize = useSizeValue<BreadcrumbSize>(
      sizeProp,
      config.defaultProps?.size,
      "md-32px",
      ALLOWED_SIZES,
    );
    const figmaSize = mapResponsive(
      rawSize,
      (v) => SIZE_TO_FIGMA[v] ?? "md-32px",
    );
    const separatorResolved = separator ?? config.defaultProps?.separator;
    const moreLabel = moreLabelProp ?? config.defaultProps?.moreLabel ?? "More";
    const classes = breadcrumbRecipe(
      { size: figmaSize },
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
      <BreadcrumbContext.Provider
        value={{
          classes,
          override,
          separator: separatorResolved,
          moreLabel,
        }}
      >
        <nav
          ref={ref}
          aria-label={ariaLabel}
          data-fish-component="Breadcrumb"
          data-slot="root"
          data-size={responsiveAttr(figmaSize)}
          className={classes.root}
          {...props}
        />
      </BreadcrumbContext.Provider>
    );
  },
);
Breadcrumb.displayName = "Breadcrumb";

const BreadcrumbList = React.forwardRef<HTMLOListElement, BreadcrumbListProps>(
  function BreadcrumbList({ className, ...props }, ref) {
    const { classes, override } = React.useContext(BreadcrumbContext);
    return (
      <ol
        ref={ref}
        data-slot="list"
        className={cnOverride(cn(classes.list, className), override?.list)}
        {...props}
      />
    );
  },
);
BreadcrumbList.displayName = "BreadcrumbList";

const BreadcrumbItem = React.forwardRef<HTMLLIElement, BreadcrumbItemProps>(
  function BreadcrumbItem({ className, ...props }, ref) {
    const { classes, override } = React.useContext(BreadcrumbContext);
    return (
      <li
        ref={ref}
        data-slot="item"
        className={cnOverride(cn(classes.item, className), override?.item)}
        {...props}
      />
    );
  },
);
BreadcrumbItem.displayName = "BreadcrumbItem";

const BreadcrumbLink = React.forwardRef<HTMLAnchorElement, BreadcrumbLinkProps>(
  function BreadcrumbLink({ asChild = false, className, ...props }, ref) {
    const { classes, override } = React.useContext(BreadcrumbContext);
    const Comp = asChild ? Slot : "a";
    return (
      <Comp
        ref={ref}
        data-slot="link"
        className={cnOverride(cn(classes.link, className), override?.link)}
        {...props}
      />
    );
  },
);
BreadcrumbLink.displayName = "BreadcrumbLink";

const BreadcrumbPage = React.forwardRef<HTMLSpanElement, BreadcrumbPageProps>(
  function BreadcrumbPage({ className, ...props }, ref) {
    const { classes, override } = React.useContext(BreadcrumbContext);
    return (
      <span
        ref={ref}
        aria-current="page"
        data-slot="page"
        className={cnOverride(cn(classes.page, className), override?.page)}
        {...props}
      />
    );
  },
);
BreadcrumbPage.displayName = "BreadcrumbPage";

const BreadcrumbSeparator = React.forwardRef<
  HTMLLIElement,
  BreadcrumbSeparatorProps
>(function BreadcrumbSeparator({ children, type, className, ...props }, ref) {
  const { classes, override, separator } = React.useContext(BreadcrumbContext);
  return (
    <li
      ref={ref}
      role="presentation"
      aria-hidden="true"
      data-slot="separator"
      className={cnOverride(
        cn(classes.separator, className),
        override?.separator,
      )}
      {...props}
    >
      {resolveSeparatorGlyph(children, type, separator)}
    </li>
  );
});
BreadcrumbSeparator.displayName = "BreadcrumbSeparator";

const BreadcrumbEllipsis = /*#__PURE__*/ React.forwardRef<
  HTMLElement,
  BreadcrumbEllipsisProps
>(function BreadcrumbEllipsis({ label, items, className, ...props }, ref) {
  const { classes, override, moreLabel } = React.useContext(BreadcrumbContext);
  const resolvedClassName = cnOverride(
    cn(classes.ellipsis, className),
    override?.ellipsis,
  );
  const accessibleLabel = label ?? moreLabel;

  if (items && items.length > 0) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            ref={ref as React.Ref<HTMLButtonElement>}
            type="button"
            aria-label={accessibleLabel}
            data-slot="ellipsis"
            className={resolvedClassName}
          >
            <MoreHorizontal />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" sideOffset={4}>
          {items.map((entry, index) =>
            entry.href ? (
              <DropdownMenuItem
                key={index}
                asChild
                onSelect={() => entry.onSelect?.()}
              >
                <a href={entry.href}>
                  <span className="min-w-0 max-w-[240px] flex-1 truncate">
                    {entry.label}
                  </span>
                </a>
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem key={index} onSelect={() => entry.onSelect?.()}>
                <span className="min-w-0 max-w-[240px] flex-1 truncate">
                  {entry.label}
                </span>
              </DropdownMenuItem>
            ),
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <span
      ref={ref as React.Ref<HTMLSpanElement>}
      role="presentation"
      aria-hidden="true"
      data-slot="ellipsis"
      className={resolvedClassName}
      {...props}
    >
      <MoreHorizontal />
      <span className="sr-only">{accessibleLabel}</span>
    </span>
  );
});

export {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  breadcrumbRecipe,
  BreadcrumbSeparator,
};

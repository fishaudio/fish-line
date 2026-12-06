import * as CollapsiblePrimitive from "@radix-ui/react-collapsible";
import { Slot } from "@radix-ui/react-slot";
import { ChevronDown } from "lucide-react";
import * as React from "react";

import { cn } from "../system/cn";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  sidebarGroupRecipe,
  type SidebarGroupSlot,
  type SidebarItemDepth,
  sidebarItemRecipe,
  type SidebarItemSlot,
  type SidebarItemVariant,
  sidebarRecipe,
  type SidebarSize,
  type SidebarSlot,
  sidebarSubgroupRecipe,
  type SidebarSubgroupSlot,
  type SidebarSurface,
} from "./sidebar.recipe";

export type {
  SidebarGroupSlot,
  SidebarItemDepth,
  SidebarItemSlot,
  SidebarItemVariant,
  SidebarSize,
  SidebarSlot,
  SidebarSubgroupSlot,
  SidebarSurface,
};

export interface SidebarProps extends React.HTMLAttributes<HTMLElement> {
  /** Shell container material: `well` (recessed trough), `canvas` (flush) or `floating` (bordered card). */
  surface?: SidebarSurface;
  /** Rail height preset: `full` (`h-full` shell), `demo` (288px panel) or `preview` (112px miniature). */
  size?: SidebarSize;
  /** Enclose the rail in its own `rounded-fish-xl` border when rendered outside a full-bleed viewport edge. */
  framed?: boolean;
  /** Default hover and selection style for every `SidebarItem` inside. */
  itemVariant?: SidebarItemVariant;
  /** Show vertical indentation guide rails under collapsible groups and subgroups. */
  guideRail?: boolean;
  /** Smoothly fade top/bottom edges of `SidebarContent` while scrolling. */
  scrollFade?: boolean;
  /** Per-slot layout classes (`root`, `header`, `content`, `footer`). */
  classNames?: SlotClasses<SidebarSlot>;
  override?: SlotClasses<SidebarSlot>;
}

export interface SidebarThemeConfig {
  defaultProps?: Pick<
    SidebarProps,
    "surface" | "itemVariant" | "guideRail" | "scrollFade"
  >;
  classNames?: SlotClasses<SidebarSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Sidebar?: SidebarThemeConfig;
  }
}

interface SidebarContextValue {
  itemVariant: SidebarItemVariant;
  guideRail: boolean;
  scrollFade: boolean;
  classes: Record<SidebarSlot, string>;
}

const SidebarContext = React.createContext<SidebarContextValue | null>(null);
const SidebarDepthContext = React.createContext<1 | 2 | 3>(1);

function attachScrollFade(nav: HTMLElement | null) {
  if (!nav) return;
  const update = () => {
    nav.toggleAttribute("data-fade-top", nav.scrollTop > 0);
    nav.toggleAttribute(
      "data-fade-bottom",
      nav.scrollTop + nav.clientHeight < nav.scrollHeight - 1,
    );
  };
  update();
  nav.addEventListener("scroll", update, { passive: true });
  const observer =
    typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
  observer?.observe(nav);
  if (nav.firstElementChild) observer?.observe(nav.firstElementChild);
  return () => {
    nav.removeEventListener("scroll", update);
    observer?.disconnect();
  };
}

const Sidebar = React.forwardRef<HTMLElement, SidebarProps>(
  function Sidebar(props, ref) {
    const config = useComponentConfig("Sidebar");
    const {
      surface = config.defaultProps?.surface ?? "well",
      size = "full",
      framed = false,
      itemVariant = config.defaultProps?.itemVariant ?? "elevated",
      guideRail = config.defaultProps?.guideRail ?? true,
      scrollFade = config.defaultProps?.scrollFade ?? true,
      className,
      classNames,
      override,
      children,
      ...rest
    } = props;

    const classes = sidebarRecipe(
      { surface, size, framed, scrollFade },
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

    const contextValue = React.useMemo(
      () => ({ itemVariant, guideRail, scrollFade, classes }),
      [itemVariant, guideRail, scrollFade, classes],
    );

    return (
      <SidebarContext.Provider value={contextValue}>
        <SidebarDepthContext.Provider value={1}>
          <aside
            {...rest}
            ref={ref}
            data-fish-component="Sidebar"
            data-surface={surface}
            data-item-variant={itemVariant}
            className={classes.root}
          >
            {children}
          </aside>
        </SidebarDepthContext.Provider>
      </SidebarContext.Provider>
    );
  },
);

const SidebarHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(function SidebarHeader({ className, ...props }, ref) {
  const ctx = React.useContext(SidebarContext);
  const fallback = sidebarRecipe({});
  return (
    <div
      {...props}
      ref={ref}
      data-slot="header"
      className={cn((ctx?.classes ?? fallback).header, className)}
    />
  );
});

export interface SidebarContentProps extends React.HTMLAttributes<HTMLElement> {
  /** Accessible name of the `<nav>` landmark; defaults to `"Navigation"`. */
  "aria-label"?: string;
}

const SidebarContent = React.forwardRef<HTMLElement, SidebarContentProps>(
  function SidebarContent(
    { className, "aria-label": ariaLabel = "Navigation", ...props },
    forwardedRef,
  ) {
    const ctx = React.useContext(SidebarContext);
    const fallback = sidebarRecipe({});
    const localRef = React.useRef<HTMLElement | null>(null);
    const scrollFade = ctx?.scrollFade ?? true;

    React.useEffect(() => {
      if (!scrollFade) return;
      return attachScrollFade(localRef.current);
    }, [scrollFade]);

    return (
      <nav
        {...props}
        aria-label={ariaLabel}
        ref={(node) => {
          localRef.current = node;
          if (typeof forwardedRef === "function") forwardedRef(node);
          else if (forwardedRef) forwardedRef.current = node;
        }}
        data-slot="content"
        className={cn((ctx?.classes ?? fallback).content, className)}
      />
    );
  },
);

const SidebarFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(function SidebarFooter({ className, ...props }, ref) {
  const ctx = React.useContext(SidebarContext);
  const fallback = sidebarRecipe({});
  return (
    <div
      {...props}
      ref={ref}
      data-slot="footer"
      className={cn((ctx?.classes ?? fallback).footer, className)}
    />
  );
});

export interface SidebarGroupProps extends Omit<
  React.HTMLAttributes<HTMLElement>,
  "title"
> {
  /** Section heading label. */
  title: React.ReactNode;
  /**Accessible string label when `title` is not plain text. */
  label?: string;
  /** Fold and unfold the section's items; false renders a static label header. */
  collapsible?: boolean;
  /** Controlled open state when `collapsible` is true. */
  open?: boolean;
  /** Initial open state when uncontrolled and `collapsible` is true (default `true`). */
  defaultOpen?: boolean;
  /** Called when the collapsible header toggles. */
  onOpenChange?: (open: boolean) => void;
  /** Marks an active descendant so a folded group still indicates where the active route lives. */
  hasActiveChild?: boolean;
  /** Optional trailing action rendered on a static (`collapsible={false}`) header. */
  action?: React.ReactNode;
  /** Override the parent Sidebar's `guideRail` setting for this group. */
  guideRail?: boolean;
  classNames?: SlotClasses<SidebarGroupSlot>;
}

const SidebarGroup = React.forwardRef<HTMLElement, SidebarGroupProps>(
  function SidebarGroup(
    {
      title,
      label,
      collapsible = false,
      open: controlledOpen,
      defaultOpen = true,
      onOpenChange,
      hasActiveChild = false,
      action,
      guideRail,
      className,
      classNames,
      children,
      ...rest
    },
    ref,
  ) {
    const ctx = React.useContext(SidebarContext);
    const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
    const isOpen = controlledOpen ?? uncontrolledOpen;
    const handleOpenChange = (next: boolean) => {
      if (controlledOpen === undefined) setUncontrolledOpen(next);
      onOpenChange?.(next);
    };

    const showRail = collapsible
      ? (guideRail ?? ctx?.guideRail ?? true)
      : false;
    const collapsedActive = collapsible && !isOpen && hasActiveChild;
    const classes = sidebarGroupRecipe(
      { guideRail: showRail, collapsedActive },
      { classNames },
    );

    const regionLabel =
      label ?? (typeof title === "string" ? title : undefined);

    if (!collapsible) {
      return (
        <section
          {...rest}
          ref={ref}
          aria-label={regionLabel}
          data-slot="group"
          className={cn(classes.root, className)}
        >
          <div data-slot="group-header" className={classes.staticHeader}>
            <h2 className="font-inherit min-w-0 truncate text-inherit">
              {title}
            </h2>
            {action}
          </div>
          <SidebarDepthContext.Provider value={1}>
            <div data-slot="group-list" className={classes.list}>
              {children}
            </div>
          </SidebarDepthContext.Provider>
        </section>
      );
    }

    return (
      <section
        {...rest}
        ref={ref}
        aria-label={regionLabel}
        data-slot="group"
        data-collapsed-active={collapsedActive ? "true" : undefined}
        className={cn(classes.root, className)}
      >
        <CollapsiblePrimitive.Root
          open={isOpen}
          onOpenChange={handleOpenChange}
        >
          <h2>
            <CollapsiblePrimitive.Trigger asChild>
              <button
                type="button"
                data-slot="group-trigger"
                className={classes.trigger}
              >
                <span className="min-w-0 truncate">{title}</span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {collapsedActive ? (
                    <span
                      aria-hidden="true"
                      data-slot="active-dot"
                      className={classes.activeDot}
                    />
                  ) : null}
                  <ChevronDown
                    aria-hidden="true"
                    data-slot="chevron"
                    className={cn(classes.chevron, !isOpen && "-rotate-90")}
                  />
                </span>
              </button>
            </CollapsiblePrimitive.Trigger>
          </h2>
          <CollapsiblePrimitive.Content
            data-slot="group-content"
            className={classes.content}
          >
            <SidebarDepthContext.Provider value={2}>
              <div data-slot="group-list" className={classes.list}>
                {children}
              </div>
            </SidebarDepthContext.Provider>
          </CollapsiblePrimitive.Content>
        </CollapsiblePrimitive.Root>
      </section>
    );
  },
);

export interface SidebarSubgroupProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "title"
> {
  /** Subgroup / folder label. */
  title: React.ReactNode;
  /** Optional leading icon on the folder trigger. */
  icon?: React.ReactNode;
  /** Controlled open state. */
  open?: boolean;
  /** Initial open state when uncontrolled (default `false`). */
  defaultOpen?: boolean;
  /** Called when the subgroup folder toggles. */
  onOpenChange?: (open: boolean) => void;
  /** Marks an active descendant so a folded folder still indicates where the active item lives. */
  hasActiveChild?: boolean;
  /** Override the parent Sidebar's `guideRail` setting for this subgroup. */
  guideRail?: boolean;
  classNames?: SlotClasses<SidebarSubgroupSlot>;
}

const SidebarSubgroup = React.forwardRef<HTMLDivElement, SidebarSubgroupProps>(
  function SidebarSubgroup(
    {
      title,
      icon,
      open: controlledOpen,
      defaultOpen = false,
      onOpenChange,
      hasActiveChild = false,
      guideRail,
      className,
      classNames,
      children,
      ...rest
    },
    ref,
  ) {
    const ctx = React.useContext(SidebarContext);
    const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
    const isOpen = controlledOpen ?? uncontrolledOpen;
    const handleOpenChange = (next: boolean) => {
      if (controlledOpen === undefined) setUncontrolledOpen(next);
      onOpenChange?.(next);
    };

    const showRail = guideRail ?? ctx?.guideRail ?? true;
    const collapsedActive = !isOpen && hasActiveChild;
    const classes = sidebarSubgroupRecipe(
      { guideRail: showRail, collapsedActive },
      { classNames },
    );

    return (
      <div
        {...rest}
        ref={ref}
        data-slot="subgroup"
        data-collapsed-active={collapsedActive ? "true" : undefined}
        className={cn(classes.root, className)}
      >
        <CollapsiblePrimitive.Root
          open={isOpen}
          onOpenChange={handleOpenChange}
        >
          <CollapsiblePrimitive.Trigger asChild>
            <button
              type="button"
              data-slot="subgroup-trigger"
              className={classes.trigger}
            >
              <span className="flex min-w-0 items-center gap-2">
                {icon ? (
                  <span className="flex size-4 shrink-0 items-center justify-center text-semantic-v2-text-helper [&_svg]:size-icon-sm">
                    {icon}
                  </span>
                ) : null}
                <span className="min-w-0 truncate">{title}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                {collapsedActive ? (
                  <span
                    aria-hidden="true"
                    data-slot="active-dot"
                    className={classes.activeDot}
                  />
                ) : null}
                <ChevronDown
                  aria-hidden="true"
                  data-slot="chevron"
                  className={cn(classes.chevron, !isOpen && "-rotate-90")}
                />
              </span>
            </button>
          </CollapsiblePrimitive.Trigger>
          <CollapsiblePrimitive.Content
            data-slot="subgroup-content"
            className={classes.content}
          >
            <SidebarDepthContext.Provider value={3}>
              <div data-slot="subgroup-list" className={classes.list}>
                {children}
              </div>
            </SidebarDepthContext.Provider>
          </CollapsiblePrimitive.Content>
        </CollapsiblePrimitive.Root>
      </div>
    );
  },
);

export interface SidebarItemProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Render the child element (such as `<Link>` or `<NavLink>`) as the interactive row. */
  asChild?: boolean;
  /** Explicit selected state; `<NavLink>` setting `aria-current="page"` also activates selected styling automatically. */
  active?: boolean;
  /** Override the enclosing `<Sidebar itemVariant>` for this row. */
  variant?: SidebarItemVariant;
  /** Optical hierarchy tier (`1` top-level, `2` inside collapsible group, `3` inside subgroup); defaults from tree context. */
  depth?: SidebarItemDepth;
  /** Leading icon glyph. */
  icon?: React.ReactNode;
  /** Trailing metadata or `<Badge>`. */
  badge?: React.ReactNode;
  /** Attention dot (e.g. unread or billing alert). */
  dot?: boolean;
  classNames?: SlotClasses<SidebarItemSlot>;
  override?: SlotClasses<SidebarItemSlot>;
}

const SidebarItem = React.forwardRef<HTMLButtonElement, SidebarItemProps>(
  function SidebarItem(
    {
      asChild = false,
      active = false,
      variant,
      depth,
      icon,
      badge,
      dot = false,
      disabled = false,
      className,
      classNames,
      override,
      children,
      ...rest
    },
    ref,
  ) {
    const ctx = React.useContext(SidebarContext);
    const contextDepth = React.useContext(SidebarDepthContext);
    const resolvedVariant = variant ?? ctx?.itemVariant ?? "elevated";
    const resolvedDepth = String(depth ?? contextDepth) as "1" | "2" | "3";

    const classes = sidebarItemRecipe(
      {
        variant: resolvedVariant,
        depth: resolvedDepth,
        active,
        disabled,
      },
      {
        classNames: {
          ...classNames,
          root: [classNames?.root, className].filter(Boolean).join(" "),
        },
        override,
      },
    );

    const inner = (
      <>
        {icon ? (
          <span data-slot="icon" aria-hidden="true" className={classes.icon}>
            {icon}
          </span>
        ) : null}
        <span data-slot="label" className={classes.label}>
          {children}
        </span>
        {badge ? (
          <span data-slot="badge" className={classes.badge}>
            {badge}
          </span>
        ) : null}
        {dot ? (
          <span data-slot="dot" aria-hidden="true" className={classes.dot} />
        ) : null}
      </>
    );

    if (asChild && React.isValidElement(children)) {
      const child = children as React.ReactElement<{
        children?: React.ReactNode;
      }>;
      return (
        <Slot
          {...(rest as React.HTMLAttributes<HTMLElement>)}
          ref={ref as React.Ref<HTMLElement>}
          data-fish-component="SidebarItem"
          data-variant={resolvedVariant}
          data-depth={resolvedDepth}
          data-active={active ? "true" : undefined}
          aria-disabled={disabled || undefined}
          className={classes.root}
        >
          {React.cloneElement(
            child,
            undefined,
            <>
              {icon ? (
                <span
                  data-slot="icon"
                  aria-hidden="true"
                  className={classes.icon}
                >
                  {icon}
                </span>
              ) : null}
              <span data-slot="label" className={classes.label}>
                {child.props.children}
              </span>
              {badge ? (
                <span data-slot="badge" className={classes.badge}>
                  {badge}
                </span>
              ) : null}
              {dot ? (
                <span
                  data-slot="dot"
                  aria-hidden="true"
                  className={classes.dot}
                />
              ) : null}
            </>,
          )}
        </Slot>
      );
    }

    return (
      <button
        type="button"
        {...rest}
        ref={ref}
        disabled={disabled}
        aria-current={active ? "page" : rest["aria-current"]}
        data-fish-component="SidebarItem"
        data-variant={resolvedVariant}
        data-depth={resolvedDepth}
        data-active={active ? "true" : undefined}
        className={classes.root}
      >
        {inner}
      </button>
    );
  },
);

export {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  sidebarGroupRecipe,
  SidebarHeader,
  SidebarItem,
  sidebarItemRecipe,
  sidebarRecipe,
  SidebarSubgroup,
  sidebarSubgroupRecipe,
};

import { Slot } from "@radix-ui/react-slot";
import * as React from "react";

import { cn } from "../system/cn";
import { responsiveAttr, type SlotClasses } from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  surfaceBodyRecipe,
  type SurfaceHeaderKind,
  surfaceHeaderRecipe,
  surfaceRecipe,
  type SurfaceScroll,
  type SurfaceSize,
  type SurfaceSlot,
} from "./surface.recipe";

export type { SurfaceHeaderKind, SurfaceScroll, SurfaceSize, SurfaceSlot };

const SURFACE_SIZES = ["md", "lg"] as const;

type HeaderSlot = Extract<SurfaceSlot, "header" | "list" | "actions">;

export interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Figma `Spec`: `md` is the 20px-radius card, `lg` the 24px page surface. A breakpoint map or a theme size preset. */
  size?: FishSize<SurfaceSize>;
  /** Render the child element as the surface (Radix Slot): a section, an article, a form. */
  asChild?: boolean;
  /** Per-slot class overrides for the parts rendered inside. `className` targets the root. */
  classNames?: SlotClasses<SurfaceSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SurfaceSlot>;
}

export interface SurfaceHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  /** `card` is the container's own Heading row (12/12/8); `filters`, `heading` and `tabs` are the 64px tool-workspace rows. */
  kind?: SurfaceHeaderKind;
  /** The right-hand group (Figma `Show Actions`); omitted when there is none. */
  actions?: React.ReactNode;
  /** Per-slot class overrides for the row, its left region and the actions group. `className` targets the row. */
  classNames?: SlotClasses<HeaderSlot>;
  /** Escape hatch, as on Surface. */
  override?: SlotClasses<HeaderSlot>;
}

export interface SurfaceBodyProps extends React.HTMLAttributes<HTMLDivElement> {
  /** `auto` scrolls the body itself; `contained` leaves scrolling to a child region (a split panel, a list column). */
  scroll?: SurfaceScroll;
  /** Render the child element as the body (Radix Slot). */
  asChild?: boolean;
}

export interface SurfaceTextProps extends React.HTMLAttributes<HTMLElement> {
  /** Render the child element with the text role: a page's h1, a label. */
  asChild?: boolean;
}

export interface SurfaceThemeConfig {
  defaultProps?: {
    size?: FishSize<SurfaceSize>;
    kind?: SurfaceHeaderKind;
    scroll?: SurfaceScroll;
  };
  classNames?: SlotClasses<SurfaceSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Surface?: SurfaceThemeConfig;
  }
}

type RootClasses = ReturnType<typeof surfaceRecipe>;
const SurfaceContext = React.createContext<RootClasses | null>(null);

/** The enclosing Surface's resolved classes, or the recipe defaults for a title rendered on its own. */
function useSurfaceClasses(): RootClasses {
  const classes = React.useContext(SurfaceContext);
  const config = useComponentConfig("Surface");
  return classes ?? surfaceRecipe({}, { classNames: config.classNames });
}

const Surface = React.forwardRef<HTMLDivElement, SurfaceProps>(
  function Surface(props, ref) {
    const config = useComponentConfig("Surface");
    const {
      size: sizeProp,
      asChild,
      className,
      classNames,
      override,
      ...rest
    } = props;
    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "lg",
      SURFACE_SIZES,
    );
    const classes = surfaceRecipe(
      { size },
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
    const Component = asChild ? Slot : "div";
    return (
      <SurfaceContext.Provider value={classes}>
        <Component
          {...rest}
          ref={ref}
          data-fish-component="Surface"
          data-size={responsiveAttr(size)}
          className={classes.root}
        />
      </SurfaceContext.Provider>
    );
  },
);

/**
 * The header row: the caller's children fill the left region and `actions`
 * the right one. `kind` picks the template row: the card Heading or one of
 * the tool-workspace rows (filters, a title with its description, a tab
 * rail).
 */
const SurfaceHeader = React.forwardRef<HTMLDivElement, SurfaceHeaderProps>(
  function SurfaceHeader(props, ref) {
    const config = useComponentConfig("Surface");
    const {
      kind = config.defaultProps?.kind ?? "filters",
      actions,
      className,
      classNames,
      override,
      children,
      ...rest
    } = props;
    const classes = surfaceHeaderRecipe(
      { kind },
      {
        classNames: {
          list: [config.classNames?.list, classNames?.list]
            .filter(Boolean)
            .join(" "),
          actions: [config.classNames?.actions, classNames?.actions]
            .filter(Boolean)
            .join(" "),
          header: [config.classNames?.header, classNames?.header, className]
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
        data-slot="header"
        data-kind={kind}
        className={classes.header}
      >
        <div data-slot="list" className={classes.list}>
          {children}
        </div>
        {actions != null ? (
          <div data-slot="actions" className={classes.actions}>
            {actions}
          </div>
        ) : null}
      </div>
    );
  },
);

/** The region below the header. It fills the surface and, with `scroll="auto"`, is the page's scroller. */
const SurfaceBody = React.forwardRef<HTMLDivElement, SurfaceBodyProps>(
  function SurfaceBody(props, ref) {
    const config = useComponentConfig("Surface");
    const {
      scroll = config.defaultProps?.scroll ?? "auto",
      asChild,
      className,
      ...rest
    } = props;
    const classes = surfaceBodyRecipe(
      { scroll },
      {
        classNames: {
          body: [config.classNames?.body, className].filter(Boolean).join(" "),
        },
      },
    );
    const Component = asChild ? Slot : "div";
    return (
      <Component
        {...rest}
        ref={ref}
        data-slot="body"
        data-scroll={scroll}
        className={classes.body}
      />
    );
  },
);

function textPart(slot: "title" | "description", tag: "h2" | "p") {
  const Part = React.forwardRef<HTMLElement, SurfaceTextProps>(
    function SurfaceText({ asChild, className, ...props }, ref) {
      const classes = useSurfaceClasses();
      const Component = asChild ? Slot : tag;
      return (
        <Component
          {...props}
          ref={ref as React.Ref<HTMLHeadingElement & HTMLParagraphElement>}
          data-slot={slot}
          className={cn(classes[slot], className)}
        />
      );
    },
  );
  Part.displayName = slot === "title" ? "SurfaceTitle" : "SurfaceDescription";
  return Part;
}

/** Head/Heading 4 (Onest Medium 18/26) in text/title: the title of a template heading row or a Detail header. */
const SurfaceTitle = textPart("title", "h2");
/** Body 14/20 Regular in text/description, under the title. */
const SurfaceDescription = textPart("description", "p");

export {
  Surface,
  SurfaceBody,
  surfaceBodyRecipe,
  SurfaceDescription,
  SurfaceHeader,
  surfaceHeaderRecipe,
  surfaceRecipe,
  SurfaceTitle,
};

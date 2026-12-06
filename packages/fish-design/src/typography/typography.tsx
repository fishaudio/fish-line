import { Slot } from "@radix-ui/react-slot";
import * as React from "react";

import {
  type Responsive,
  responsiveAttr,
  type SlotClasses,
} from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  headingRecipe,
  type HeadingSize,
  type HeadingSlot,
  type HeadingTone,
  inlineCodeRecipe,
  type InlineCodeSlot,
  textRecipe,
  type TextSize,
  type TextSlot,
  type TextTone,
  type TextVariant,
  type TextWeight,
} from "./typography.recipe";

export type {
  HeadingSize,
  HeadingSlot,
  HeadingTone,
  InlineCodeSlot,
  TextSize,
  TextSlot,
  TextTone,
  TextVariant,
  TextWeight,
};

export type HeadingLevel = "1" | "2" | "3" | "4" | "5";
export type HeadingAs = "h1" | "h2" | "h3" | "h4" | "h5" | "div" | "span";
export type TextAs = "p" | "span" | "div" | "label" | "strong" | "em";

const DEFAULT_HEADING_SIZE: Record<HeadingLevel, HeadingSize> = {
  "1": "display-3",
  "2": "head-2",
  "3": "head-3",
  "4": "head-4",
  "5": "head-5",
};

const HEADING_TAG: Record<HeadingLevel, HeadingAs> = {
  "1": "h1",
  "2": "h2",
  "3": "h3",
  "4": "h4",
  "5": "h5",
};

export interface HeadingProps extends React.HTMLAttributes<HTMLElement> {
  /** Semantic heading level (`1`..`5`); selects `<h1>`..`<h5>` and default visual `size`. */
  level?: HeadingLevel;
  /** Override the rendered HTML element while keeping `level`'s visual scale. */
  as?: HeadingAs;
  /** Render the child element as the heading root (Radix Slot). */
  asChild?: boolean;
  /** Display or Head scale token; defaults from `level` (`1 -> display-3`, `2..5 -> head-2..5`). */
  size?: Responsive<HeadingSize>;
  /** Semantic V2 foreground colour role. */
  tone?: HeadingTone;
  /** Single-line ellipsis truncation. */
  truncate?: boolean;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<HeadingSlot>;
  /** Escape hatch: replaces the recipe's whole property family per slot. */
  override?: SlotClasses<HeadingSlot>;
}

export interface TextProps extends React.HTMLAttributes<HTMLElement> {
  /** Rendered text element; defaults to `span` for inline/layout composition. */
  as?: TextAs;
  /** Render the child element as the text root (Radix Slot). */
  asChild?: boolean;
  /** Associated control ID when `as="label"`. */
  htmlFor?: string;
  /** Font-family role: `body` (Onest), `description` (Lato) or `code` (Geist Mono). */
  variant?: TextVariant;
  /** Body scale size: `md` (16/24), `sm` (14/20) or `xs` (12/16). */
  size?: Responsive<TextSize>;
  /** Font weight; `description` + `medium` maps to Lato Bold 700. */
  weight?: TextWeight;
  /** Semantic V2 text or status colour role. */
  tone?: TextTone;
  /** Single-line ellipsis truncation. */
  truncate?: boolean;
  /** Shorthand to switch the font family to `font-code` (`Geist Mono`). */
  mono?: boolean;
  /** Enable `tabular-nums` for aligned numeric columns and live counters. */
  tabular?: boolean;
  /** Render with `display: block` while keeping `<span>` or inline tag semantics. */
  block?: boolean;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<TextSlot>;
  /** Escape hatch: replaces the recipe's whole property family per slot. */
  override?: SlotClasses<TextSlot>;
}

export interface InlineCodeProps extends React.HTMLAttributes<HTMLElement> {
  /** Render the child element as the inline code root (Radix Slot). */
  asChild?: boolean;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<InlineCodeSlot>;
  /** Escape hatch: replaces the recipe's whole property family per slot. */
  override?: SlotClasses<InlineCodeSlot>;
}

export type CodeTextProps = InlineCodeProps;

export interface TypographyThemeConfig {
  defaultProps?: {
    Heading?: Pick<HeadingProps, "level" | "tone">;
    Text?: Pick<TextProps, "as" | "variant" | "size" | "weight" | "tone">;
  };
  classNames?: {
    Heading?: SlotClasses<HeadingSlot>;
    Text?: SlotClasses<TextSlot>;
    InlineCode?: SlotClasses<InlineCodeSlot>;
  };
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Typography?: TypographyThemeConfig;
  }
}

const mergeRoot = (
  theme: SlotClasses<"root"> | undefined,
  classNames: SlotClasses<"root"> | undefined,
  className: string | undefined,
) => ({
  root: [theme?.root, classNames?.root, className].filter(Boolean).join(" "),
});

const Heading = React.forwardRef<HTMLElement, HeadingProps>(function Heading(
  {
    level: levelProp,
    as,
    asChild = false,
    size: sizeProp,
    tone: toneProp,
    truncate = false,
    className,
    classNames,
    override,
    ...props
  },
  ref,
) {
  const config = useComponentConfig("Typography");
  const level = levelProp ?? config.defaultProps?.Heading?.level ?? "2";
  const size = sizeProp ?? DEFAULT_HEADING_SIZE[level];
  const tone = toneProp ?? config.defaultProps?.Heading?.tone ?? "title";
  const Comp = (
    asChild ? Slot : (as ?? HEADING_TAG[level])
  ) as React.ElementType;
  const classes = headingRecipe(
    { size, tone, truncate },
    {
      classNames: mergeRoot(config.classNames?.Heading, classNames, className),
      override,
    },
  );
  return (
    <Comp
      ref={ref}
      data-fish-component="Heading"
      data-slot="root"
      data-level={level}
      data-size={responsiveAttr(size)}
      data-tone={tone}
      className={classes.root}
      {...props}
    />
  );
});

const Text = React.forwardRef<HTMLElement, TextProps>(function Text(
  {
    as: asProp,
    asChild = false,
    variant: variantProp,
    size: sizeProp,
    weight: weightProp,
    tone: toneProp,
    truncate = false,
    mono = false,
    tabular = false,
    block = false,
    className,
    classNames,
    override,
    ...props
  },
  ref,
) {
  const config = useComponentConfig("Typography");
  const defaults = config.defaultProps?.Text;
  const as = asProp ?? defaults?.as ?? "span";
  const variant = mono ? "code" : (variantProp ?? defaults?.variant ?? "body");
  const size = sizeProp ?? defaults?.size ?? "sm";
  const weight = weightProp ?? defaults?.weight ?? "regular";
  const tone = toneProp ?? defaults?.tone ?? "body";
  const Comp = (asChild ? Slot : as) as React.ElementType;
  const classes = textRecipe(
    { variant, size, weight, tone, truncate, tabular, block },
    {
      classNames: mergeRoot(config.classNames?.Text, classNames, className),
      override,
    },
  );
  return (
    <Comp
      ref={ref}
      data-fish-component="Text"
      data-slot="root"
      data-variant={variant}
      data-size={responsiveAttr(size)}
      data-tone={tone}
      className={classes.root}
      {...props}
    />
  );
});

const InlineCode = React.forwardRef<HTMLElement, InlineCodeProps>(
  function InlineCode(
    { asChild = false, className, classNames, override, ...props },
    ref,
  ) {
    const config = useComponentConfig("Typography");
    const Comp = (asChild ? Slot : "code") as React.ElementType;
    const classes = inlineCodeRecipe(
      {},
      {
        classNames: mergeRoot(
          config.classNames?.InlineCode,
          classNames,
          className,
        ),
        override,
      },
    );
    return (
      <Comp
        ref={ref}
        data-fish-component="InlineCode"
        data-slot="root"
        className={classes.root}
        {...props}
      />
    );
  },
);

/** Alias for `InlineCode` when `Code` is already bound in documentation scopes. */
const CodeText = InlineCode;

export {
  CodeText,
  Heading,
  headingRecipe,
  InlineCode,
  inlineCodeRecipe,
  Text,
  textRecipe,
};

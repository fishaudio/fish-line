import { defineRecipe } from "../system/recipe";

/**
 * Tooltip recipe. Size names are the design's component-set property `size`
 * of `Tooltip`: `xs (default)` and `s`; the `Show Tag` property is the
 * `shortcut` prop. The shell is the design's layout: padding and gap on the
 * root, a label frame with 4px horizontal padding, an optional shortcut tag.
 * Every colour resolves to a semantic-v2 token. The 0.5px inside stroke is
 * an inset ring so the content-plus-padding height stays 24px (`xs`) and
 * 36px (`s`).
 */
const tooltipSizeStyles = {
  xs: {
    root: "gap-1 rounded-fish-md p-1 text-body-micro",
    kbd: "h-4 gap-0.5 px-1 text-body-micro",
  },
  s: {
    root: "gap-2 rounded-fish-lg p-2 text-body-xs",
    kbd: "h-5 gap-1 px-2 text-body-xs",
  },
} as const;

export const tooltipRecipe = defineRecipe({
  slots: {
    root: [
      "z-popup flex max-w-[320px] flex-wrap items-center overflow-visible break-words",
      "bg-semantic-v2-elevated-strong font-body font-normal tracking-normal text-semantic-v2-text-body",
      "shadow-semantic-v2-popover ring-[0.5px] ring-inset ring-semantic-v2-border-light",
    ].join(" "),
    label: "min-w-0 px-1",
    kbd: [
      "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full",
      "bg-semantic-v2-fill-default font-code font-normal tracking-normal text-semantic-v2-text-description",
      "[font-feature-settings:'salt'_1,'liga'_0]",
    ].join(" "),
    strong: "font-bold text-semantic-v2-text-title",
  },
  variants: {
    size: {
      ...tooltipSizeStyles,
      sm: tooltipSizeStyles["s"],
      // No design specimen.
      md: {
        root: "gap-2 rounded-fish-lg p-2.5 text-body-xs",
        kbd: "h-5 gap-1 px-2 text-body-xs",
      },
      lg: {
        root: "gap-2 rounded-fish-xl p-3 text-body-md",
        kbd: "h-6 gap-1 px-2 text-body-xs",
      },
      xl: {
        root: "gap-3 rounded-fish-xl p-4 text-body-md",
        kbd: "h-6 gap-1 px-2 text-body-md",
      },
    },
    shortcut: {
      true: "justify-center",
      false: "",
    },
    grouped: {
      true: "origin-[var(--radix-tooltip-content-transform-origin)] ease-enter data-[state=closed]:animate-none data-[state=instant-open]:animate-none motion-safe:data-[state=delayed-open]:animate-in motion-safe:data-[state=delayed-open]:fade-in-0 motion-safe:data-[state=delayed-open]:zoom-in-[0.97] motion-reduce:animate-none",
      false:
        "duration-normal animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
    },
  },
  defaultVariants: {
    size: "xs",
    shortcut: false,
    grouped: false,
  },
});

type TooltipVariants = NonNullable<
  (typeof tooltipRecipe)["config"]["variants"]
>;
export type TooltipSlot = (typeof tooltipRecipe.slots)[number];
export type TooltipSize = keyof TooltipVariants["size"];

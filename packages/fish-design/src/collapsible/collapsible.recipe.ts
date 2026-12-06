import { defineRecipe } from "../system/recipe";

/**
 * Collapsible recipe. The design library has no Collapsible master; `inline` is
 * the compact leading-chevron "show more" trigger, while `row` spans the full
 * width with a trailing chevron and subtle hover fill for panel/sidebar sections.
 * Content animates smoothly via Radix's `--radix-collapsible-content-height`
 * unless `animated={false}` or `prefers-reduced-motion` is active.
 */
export const collapsibleRecipe = defineRecipe({
  slots: {
    root: "flex flex-col",
    trigger: [
      "group font-body font-medium",
      "text-semantic-v2-text-description transition-colors duration-fast ease-snappy",
      "hover:text-semantic-v2-text-title data-[state=open]:text-semantic-v2-text-title",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus",
      "disabled:pointer-events-none disabled:text-semantic-v2-text-disabled",
    ].join(" "),
    chevron:
      "shrink-0 transition-transform duration-normal ease-snappy group-data-[state=open]:rotate-180 motion-reduce:transition-none",
    content: "",
  },
  variants: {
    variant: {
      inline: {
        trigger: "inline-flex items-center self-start rounded-fish-sm",
      },
      row: {
        trigger:
          "flex w-full items-center justify-between rounded-fish-md px-2.5 py-1.5 hover:bg-semantic-v2-fill-weak data-[state=open]:text-semantic-v2-text-title",
      },
    },
    size: {
      xs: {
        trigger: "gap-1 text-body-micro",
        chevron: "size-icon-xs",
        content: "pt-1",
      },
      sm: {
        trigger: "gap-1 text-body-micro",
        chevron: "size-icon-xs",
        content: "pt-1.5",
      },
      md: {
        trigger: "gap-1.5 text-body-xs",
        chevron: "size-icon-sm",
        content: "pt-2",
      },
      lg: {
        trigger: "gap-2 text-body-md",
        chevron: "size-icon-lg",
        content: "pt-2.5",
      },
      xl: {
        trigger: "gap-2 text-head-4",
        chevron: "size-icon-xl",
        content: "pt-3",
      },
    },
    animated: {
      true: {
        content:
          "overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up motion-reduce:animate-none",
      },
      false: {
        content: "",
      },
    },
  },
  defaultVariants: { variant: "inline", size: "md", animated: true },
});

type CollapsibleVariants = NonNullable<
  (typeof collapsibleRecipe)["config"]["variants"]
>;
export type CollapsibleSlot = (typeof collapsibleRecipe.slots)[number];
export type CollapsibleVariant = keyof CollapsibleVariants["variant"];
export type CollapsibleSize = keyof CollapsibleVariants["size"];

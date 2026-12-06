import { segmentedControlRecipe } from "../segmented-control/segmented-control.recipe";
import { defineRecipe } from "../system/recipe";

/**
 * Tabs recipe. `underline` is the design's `Tabs / Line` set, `fill` is
 * `Tabs / Fill`; both have one property, `size` (32 / 40 / 48px; 24 and 36
 * are repository extensions), and their rows are built from the item sets
 * `.Tabs_Line_Item` and `.Tabs_Fill_Item`, whose `State` (Default, Hover,
 * Focus / Active, Disable) is Radix `data-state`, `:hover` and `disabled`.
 * `segmented` renders the row as the design's `Segmented` shell: its classes
 * are the Segmented Control recipe's, derived here so the two never drift.
 * The row's typography lives on the list and every trigger inherits it.
 * Every colour resolves to a semantic-v2 token.
 */
const segmented = segmentedControlRecipe.config;
const segmentedSizes = segmented.variants!.size;
const segmentedDistributions = segmented.variants!.distribution;

const tabsSizeStyles = {
  "24": "",
  "32": "",
  "36": "",
  "40": "",
  "48": "",
} as const;

export const tabsRecipe = defineRecipe({
  slots: {
    root: "",
    list: "inline-flex items-center",
    trigger:
      "relative inline-flex shrink-0 items-center justify-center whitespace-nowrap",
    label: "inline-flex min-w-0 items-center justify-center",
    indicator: "pointer-events-none",
    content:
      "mt-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-semantic-v2-border-inputFocus",
  },
  variants: {
    variant: {
      underline: {
        list: "gap-4 bg-transparent p-0 font-body font-medium text-semantic-v2-text-description",
        trigger: [
          "gap-0 bg-transparent px-0 text-semantic-v2-text-description transition-colors duration-fast motion-reduce:transition-none",
          "hover:text-semantic-v2-text-subtitle data-[state=active]:text-semantic-v2-text-title data-[state=active]:hover:text-semantic-v2-text-title",
          "focus-visible:rounded-fish-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-semantic-v2-border-inputFocus",
          "disabled:pointer-events-none disabled:text-semantic-v2-text-disabled",
        ].join(" "),
        label: "gap-1 [&_svg]:size-4 [&_svg]:shrink-0",
        indicator: "h-0.5 rounded-full bg-semantic-v2-text-title",
      },
      fill: {
        list: "gap-2 bg-transparent p-0 font-body font-medium text-semantic-v2-text-description",
        trigger: [
          "gap-2 rounded-full bg-transparent text-semantic-v2-text-description transition-colors duration-fast motion-reduce:transition-none",
          "hover:bg-semantic-v2-fill-default data-[state=active]:bg-semantic-v2-fill-default data-[state=active]:text-semantic-v2-text-title",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-semantic-v2-border-inputFocus",
          "disabled:pointer-events-none disabled:bg-transparent disabled:text-semantic-v2-text-disabled",
        ].join(" "),
        label: "gap-2 [&_svg]:shrink-0",
        indicator: "",
      },
      segmented: {
        list: segmented.slots.root,
        trigger: segmented.slots.item,
        label: segmented.slots.label,
        indicator: segmented.slots.indicator,
      },
    },
    size: {
      ...tabsSizeStyles,
      xs: tabsSizeStyles["24"],
      sm: tabsSizeStyles["32"],
      md: tabsSizeStyles["36"],
      lg: tabsSizeStyles["40"],
      xl: tabsSizeStyles["48"],
    },
    distribution: {
      content: "",
      equal: "",
    },
  },
  compoundVariants: [
    {
      variant: "underline",
      size: ["24", "xs"],
      class: {
        list: "h-control-xs text-body-micro",
        trigger: "h-control-xs",
        indicator: "w-3",
      },
    },
    {
      variant: "underline",
      size: ["32", "sm"],
      class: {
        list: "h-control-sm text-body-xs",
        trigger: "h-control-sm",
        indicator: "w-3",
      },
    },
    {
      variant: "underline",
      size: ["36", "md"],
      class: {
        list: "h-control-md text-body-xs",
        trigger: "h-control-md",
        indicator: "w-4",
      },
    },
    {
      variant: "underline",
      size: ["40", "lg"],
      class: {
        list: "h-control-lg text-body-xs",
        trigger: "h-control-lg",
        indicator: "w-5",
      },
    },
    {
      variant: "underline",
      size: ["48", "xl"],
      class: {
        list: "h-control-xl gap-5 text-body-md",
        trigger: "h-control-xl",
        indicator: "w-5",
      },
    },
    {
      variant: "fill",
      size: ["24", "xs"],
      class: {
        list: "h-control-xs text-body-micro",
        trigger: "h-control-xs px-2",
        label: "[&_svg]:size-icon-xs",
      },
    },
    {
      variant: "fill",
      size: ["32", "sm"],
      class: {
        list: "h-control-sm text-body-xs",
        trigger: "h-control-sm px-3",
        label: "[&_svg]:size-3.5",
      },
    },
    {
      variant: "fill",
      size: ["36", "md"],
      class: {
        list: "h-control-md text-body-xs",
        trigger: "h-control-md px-3",
        label: "[&_svg]:size-4",
      },
    },
    {
      variant: "fill",
      size: ["40", "lg"],
      class: {
        list: "h-control-lg text-body-xs",
        trigger: "h-control-lg px-3",
        label: "[&_svg]:size-4",
      },
    },
    {
      variant: "fill",
      size: ["48", "xl"],
      class: {
        list: "h-control-xl gap-3 text-body-md",
        trigger: "h-control-xl px-4",
        label: "[&_svg]:size-[18px]",
      },
    },
    ...(Object.keys(segmentedSizes) as Array<keyof typeof segmentedSizes>).map(
      (size) => ({
        variant: "segmented" as const,
        size,
        class: {
          list: segmentedSizes[size].root,
          trigger: segmentedSizes[size].item,
          label: segmentedSizes[size].label,
        },
      }),
    ),
    ...(["content", "equal"] as const).map((distribution) => ({
      variant: "segmented" as const,
      distribution,
      class: {
        list: segmentedDistributions[distribution].root,
        trigger: segmentedDistributions[distribution].item,
      },
    })),
  ],
  responsive: ["size"],
  defaultVariants: {
    variant: "segmented",
    size: "40",
    distribution: "content",
  },
});

type TabsVariants = NonNullable<(typeof tabsRecipe)["config"]["variants"]>;
export type TabsSlot = (typeof tabsRecipe.slots)[number];
export type TabsRecipeVariant = keyof TabsVariants["variant"];
export type TabsSize = keyof TabsVariants["size"];
export type TabsDistribution = keyof TabsVariants["distribution"];

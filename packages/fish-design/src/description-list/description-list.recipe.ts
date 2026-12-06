import { defineRecipe } from "../system/recipe";

/**
 * DescriptionList recipe aligned with the design's `Description` and
 * `Description-row`:
 * - `horizontal`: vertical list of horizontal key-value rows (120px term + 12px gap + value)
 * - `vertical`: multi-column grid (default 2 cols, 12px gap) of stacked term/value pairs (2px gap)
 * - `stacked`: single-column list of stacked term/value pairs (2px gap)
 */
export const descriptionListRecipe = defineRecipe({
  slots: {
    root: "w-full",
    item: "min-w-0",
    term: "font-body font-normal text-semantic-v2-text-description",
    details:
      "flex min-w-0 items-center gap-2 font-body font-normal text-semantic-v2-text-title",
    value: "min-w-0",
    actions: "inline-flex shrink-0 items-center gap-1",
  },
  variants: {
    layout: {
      horizontal: {
        root: "flex flex-col gap-2",
        item: "flex flex-row items-baseline gap-3",
        details: "flex-1",
      },
      vertical: {
        root: "grid gap-3",
        item: "flex flex-col gap-0.5",
      },
      stacked: {
        root: "flex flex-col gap-3",
        item: "flex flex-col gap-0.5",
      },
    },
    columns: {
      "1": { root: "grid-cols-1" },
      "2": { root: "grid-cols-2" },
      "3": { root: "grid-cols-3" },
      "4": { root: "grid-cols-4" },
    },
    size: {
      sm: {
        term: "text-body-micro",
        details: "text-body-micro",
      },
      md: {
        term: "text-body-micro",
        details: "text-body-xs",
      },
      lg: {
        term: "text-body-xs",
        details: "text-body-md",
      },
    },
    divided: {
      false: "",
      true: "",
    },
  },
  compoundVariants: [
    {
      layout: "horizontal",
      size: "sm",
      class: { term: "w-28 shrink-0" },
    },
    {
      layout: "horizontal",
      size: "md",
      class: { term: "w-[120px] shrink-0" },
    },
    {
      layout: "horizontal",
      size: "lg",
      class: { term: "w-36 shrink-0" },
    },
    {
      layout: "horizontal",
      divided: true,
      class: {
        root: "gap-0 divide-y divide-semantic-v2-border-divider",
        item: "py-2.5 first:pt-0 last:pb-0",
      },
    },
    {
      layout: "stacked",
      divided: true,
      class: {
        root: "gap-0 divide-y divide-semantic-v2-border-divider",
        item: "py-2.5 first:pt-0 last:pb-0",
      },
    },
    {
      layout: "vertical",
      divided: true,
      class: {
        item: "border-b border-hairline border-semantic-v2-border-divider pb-2.5",
      },
    },
  ],
  defaultVariants: {
    layout: "horizontal",
    size: "md",
    divided: false,
  },
  responsive: ["layout", "columns", "size"],
});

export const descriptionItemSpanRecipe = defineRecipe({
  slots: {
    root: "",
  },
  variants: {
    span: {
      "1": "col-span-1",
      "2": "col-span-2",
      "3": "col-span-3",
      "4": "col-span-4",
      full: "col-span-full",
    },
  },
  responsive: ["span"],
});

type DescriptionListVariants = NonNullable<
  (typeof descriptionListRecipe)["config"]["variants"]
>;
export type DescriptionListSlot = (typeof descriptionListRecipe.slots)[number];
export type DescriptionListLayout = keyof DescriptionListVariants["layout"];
export type DescriptionListColumns = keyof DescriptionListVariants["columns"];
export type DescriptionListSize = keyof DescriptionListVariants["size"];
export type DescriptionItemSpan = keyof NonNullable<
  (typeof descriptionItemSpanRecipe)["config"]["variants"]
>["span"];

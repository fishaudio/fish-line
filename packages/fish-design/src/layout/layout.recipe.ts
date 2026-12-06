import { defineRecipe } from "../system/recipe";

/**
 * Layout recipes: the design's auto-layout as props. `Stack` is an
 * auto-layout frame (direction, item spacing, padding, alignment, wrap),
 * `Grid` is the grid layout forms use with `GridItem` spans, and `Container`
 * is a page width from the typical pages: `form` is the 480px form column,
 * `content` the 1172px content slot of a landing page, `page` the 1440px
 * page frame. Spacing values are Tailwind units (design px / 4).
 */
const NUMERIC_SPACE = {
  "0": true,
  "1": true,
  "2": true,
  "3": true,
  "4": true,
  "5": true,
  "6": true,
  "8": true,
  "10": true,
  "12": true,
  "16": true,
  "24": true,
} as const;

const GAP = {
  "0": "gap-0",
  "1": "gap-1",
  "2": "gap-2",
  "3": "gap-3",
  "4": "gap-4",
  "5": "gap-5",
  "6": "gap-6",
  "8": "gap-8",
  "10": "gap-10",
  "12": "gap-12",
  "16": "gap-16",
  "24": "gap-24",
  card: "gap-space-card-gap",
  panel: "gap-space-panel-padding",
  section: "gap-space-section-gap",
} as const;
const GAP_X = {
  "0": "gap-x-0",
  "1": "gap-x-1",
  "2": "gap-x-2",
  "3": "gap-x-3",
  "4": "gap-x-4",
  "5": "gap-x-5",
  "6": "gap-x-6",
  "8": "gap-x-8",
  "10": "gap-x-10",
  "12": "gap-x-12",
  "16": "gap-x-16",
  "24": "gap-x-24",
  card: "gap-x-space-card-gap",
  panel: "gap-x-space-panel-padding",
  section: "gap-x-space-section-gap",
} as const;
const GAP_Y = {
  "0": "gap-y-0",
  "1": "gap-y-1",
  "2": "gap-y-2",
  "3": "gap-y-3",
  "4": "gap-y-4",
  "5": "gap-y-5",
  "6": "gap-y-6",
  "8": "gap-y-8",
  "10": "gap-y-10",
  "12": "gap-y-12",
  "16": "gap-y-16",
  "24": "gap-y-24",
  card: "gap-y-space-card-gap",
  panel: "gap-y-space-panel-padding",
  section: "gap-y-space-section-gap",
} as const;
const PX = {
  "0": "px-0",
  "1": "px-1",
  "2": "px-2",
  "3": "px-3",
  "4": "px-4",
  "5": "px-5",
  "6": "px-6",
  "8": "px-8",
  "10": "px-10",
  "12": "px-12",
  "16": "px-16",
  "24": "px-24",
  card: "px-space-card-padding",
  panel: "px-space-panel-padding",
  dialog: "px-space-dialog-padding",
} as const;
const PY = {
  "0": "py-0",
  "1": "py-1",
  "2": "py-2",
  "3": "py-3",
  "4": "py-4",
  "5": "py-5",
  "6": "py-6",
  "8": "py-8",
  "10": "py-10",
  "12": "py-12",
  "16": "py-16",
  "24": "py-24",
  card: "py-space-card-padding",
  panel: "py-space-panel-padding",
  dialog: "py-space-dialog-padding",
} as const;
const ALIGN = {
  start: "items-start",
  center: "items-center",
  end: "items-end",
  stretch: "items-stretch",
  baseline: "items-baseline",
} as const;

export const stackRecipe = defineRecipe({
  slots: { root: "flex min-w-0" },
  variants: {
    direction: { column: "flex-col", row: "flex-row" },
    gap: GAP,
    align: ALIGN,
    justify: {
      start: "justify-start",
      center: "justify-center",
      end: "justify-end",
      between: "justify-between",
    },
    wrap: { true: "flex-wrap", false: "flex-nowrap" },
    px: PX,
    py: PY,
  },
  responsive: ["direction", "gap", "px", "py"],
  defaultVariants: {
    direction: "column",
    gap: "0",
    align: "stretch",
    justify: "start",
    wrap: false,
  },
});

export const gridRecipe = defineRecipe({
  slots: { root: "grid min-w-0" },
  variants: {
    columns: {
      "1": "grid-cols-1",
      "2": "grid-cols-2",
      "3": "grid-cols-3",
      "4": "grid-cols-4",
      "6": "grid-cols-6",
      "12": "grid-cols-12",
    },
    gapX: GAP_X,
    gapY: GAP_Y,
    align: ALIGN,
    px: PX,
    py: PY,
  },
  responsive: ["columns", "gapX", "gapY", "px", "py"],
  defaultVariants: { columns: "1", gapX: "0", gapY: "0", align: "stretch" },
});

export const gridItemRecipe = defineRecipe({
  slots: { root: "min-w-0" },
  variants: {
    span: {
      "1": "col-span-1",
      "2": "col-span-2",
      "3": "col-span-3",
      "4": "col-span-4",
      "5": "col-span-5",
      "6": "col-span-6",
      "7": "col-span-7",
      "8": "col-span-8",
      "9": "col-span-9",
      "10": "col-span-10",
      "11": "col-span-11",
      "12": "col-span-12",
      full: "col-span-full",
    },
  },
  responsive: ["span"],
  defaultVariants: { span: "1" },
});

export const containerRecipe = defineRecipe({
  slots: { root: "mx-auto w-full min-w-0" },
  variants: {
    size: {
      form: "max-w-[480px]",
      content: "max-w-[1172px]",
      page: "max-w-[1440px]",
      full: "max-w-none",
    },
    gutter: PX,
  },
  responsive: ["gutter"],
  defaultVariants: { size: "content" },
});

type StackVariants = NonNullable<(typeof stackRecipe)["config"]["variants"]>;
type GridVariants = NonNullable<(typeof gridRecipe)["config"]["variants"]>;
type GridItemVariants = NonNullable<
  (typeof gridItemRecipe)["config"]["variants"]
>;
type ContainerVariants = NonNullable<
  (typeof containerRecipe)["config"]["variants"]
>;

export type StackSlot = (typeof stackRecipe.slots)[number];
export type StackDirection = keyof StackVariants["direction"];
export type StackAlign = keyof StackVariants["align"];
export type StackJustify = keyof StackVariants["justify"];
export type Space = keyof typeof NUMERIC_SPACE;
export type GapSpace = keyof typeof GAP;
export type PaddingSpace = keyof typeof PX;
export type GridSlot = (typeof gridRecipe.slots)[number];
export type GridColumns = keyof GridVariants["columns"];
export type GridItemSlot = (typeof gridItemRecipe.slots)[number];
export type GridSpan = keyof GridItemVariants["span"];
export type ContainerSlot = (typeof containerRecipe.slots)[number];
export type ContainerSize = keyof ContainerVariants["size"];

import { defineRecipe } from "../system/recipe";

/**
 * Page layout recipes: the arrangement half of the design's Typical Layout
 * templates, with no fill, radius or shadow of their own; the container half
 * is Surface. `PageFrame` is the `container` frame every template places
 * between the Shell and the page content (padding 0 12 12 0 in
 * `container / tool-workspace-layout`); its one child fills it.
 * `SplitPanel`, `ListDetail` and the Detail parts are the inner arrangements
 * of the Split Panel, List Detail and Detail templates. The only colour is
 * the 1px `border/border-light` divider those templates draw between two
 * columns. The templates define the Desktop breakpoint; below `md` the
 * columns stack in task order, and the Detail Back button leaves the corner
 * for its own top row whenever the enclosing `PageFrame` container is
 * narrower than `1080px`, so it never overlaps the centred 800px column.
 */
export const pageFrameRecipe = defineRecipe({
  slots: {
    root: "grid min-h-0 min-w-0 w-full flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] pb-3 pr-3 [container-type:inline-size] max-md:pl-3",
  },
});

export const splitPanelRecipe = defineRecipe({
  slots: {
    root: "flex min-h-0 min-w-0 flex-1 flex-col md:flex-row",
    main: "flex min-h-0 min-w-0 flex-1 flex-col gap-2",
    aside:
      "flex min-h-0 min-w-0 flex-1 flex-col gap-2 border-semantic-v2-border-light max-md:border-t md:max-w-[400px] md:border-l",
  },
});

export const listDetailRecipe = defineRecipe({
  slots: {
    root: "flex min-h-0 min-w-0 flex-1 flex-col md:flex-row",
    list: "flex min-h-0 shrink-0 flex-col gap-3 border-semantic-v2-border-light px-4 pt-5 max-md:border-b md:w-80 md:border-r [[data-fish-density=compact]_&]:gap-2 [[data-fish-density=compact]_&]:px-3 [[data-fish-density=compact]_&]:pt-3.5",
    pane: "flex min-h-0 min-w-0 flex-1 flex-col gap-2",
  },
});

export const detailRecipe = defineRecipe({
  slots: {
    back: "z-raised flex shrink-0 items-start px-5 pt-5 [@container(min-width:1080px)]:absolute [@container(min-width:1080px)]:left-5 [@container(min-width:1080px)]:top-5 [@container(min-width:1080px)]:p-0",
    header: "mx-auto flex w-full max-w-[800px] shrink-0 flex-col px-5 pt-5",
    content: "mx-auto flex w-full max-w-[800px] flex-col gap-5 p-5",
  },
});

export type PageFrameSlot = (typeof pageFrameRecipe.slots)[number];
export type SplitPanelSlot = (typeof splitPanelRecipe.slots)[number];
export type ListDetailSlot = (typeof listDetailRecipe.slots)[number];
export type DetailSlot = (typeof detailRecipe.slots)[number];

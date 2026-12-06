import { defineRecipe } from "../system/recipe";

/**
 * Surface recipes: the design library's `container / card`, the white panel
 * pages and cards sit on. `Spec` md / lg is the corner radius (20px / 24px);
 * the `background/weak` fill, the 0.5px `border/border-light` stroke and the
 * `card` effect style (0 2px 8px, black 2%) are shared by both sizes and by
 * the `main` slot of `container / tool-workspace-layout`, which is `lg`
 * filling the page frame. The header row has the kinds the Typical Layout
 * templates draw: the card's own Heading (12/12/8, gap 12) and the three
 * 64px tool-workspace rows (Filter, Text heading, Tab). Every colour
 * resolves to a semantic-v2 token.
 */
export const surfaceRecipe = defineRecipe({
  slots: {
    root: "relative flex min-h-0 min-w-0 flex-col overflow-hidden border-hairline border-semantic-v2-border-light bg-semantic-v2-background-weak text-semantic-v2-text-title shadow-semantic-v2-card",
    title: "font-heading text-head-4 text-semantic-v2-text-title",
    description: "font-body text-body-xs text-semantic-v2-text-description",
  },
  variants: {
    size: {
      md: { root: "rounded-fish-2xl" },
      lg: { root: "rounded-fish-3xl" },
    },
  },
  responsive: ["size"],
  defaultVariants: { size: "lg" },
});

export const surfaceHeaderRecipe = defineRecipe({
  slots: {
    header: "flex min-w-0 shrink-0 items-stretch",
    list: "flex min-w-0 flex-1",
    actions: "flex shrink-0 items-center justify-end",
  },
  variants: {
    kind: {
      card: {
        header: "gap-3",
        list: "items-center gap-3 pb-2 pl-3 pt-3",
        actions: "gap-3 pb-2 pr-3 pt-3",
      },
      filters: {
        header: "min-h-16 [[data-fish-density=compact]_&]:min-h-12",
        list: "items-center gap-2 px-5 pb-1 pt-5 [[data-fish-density=compact]_&]:px-3.5 [[data-fish-density=compact]_&]:pt-3",
        actions:
          "gap-2 px-5 pb-1 pt-5 [[data-fish-density=compact]_&]:px-3.5 [[data-fish-density=compact]_&]:pt-3",
      },
      heading: {
        header: "min-h-16 [[data-fish-density=compact]_&]:min-h-12",
        list: "flex-col px-5 pt-5 [[data-fish-density=compact]_&]:px-3.5 [[data-fish-density=compact]_&]:pt-3",
        actions:
          "gap-2 px-5 pb-1 pt-5 [[data-fish-density=compact]_&]:px-3.5 [[data-fish-density=compact]_&]:pt-3",
      },
      tabs: {
        header: "min-h-16 [[data-fish-density=compact]_&]:min-h-12",
        list: "items-center px-5 py-2 [[data-fish-density=compact]_&]:px-3.5 [[data-fish-density=compact]_&]:py-1.5",
        actions:
          "gap-2 px-5 pb-1 pt-5 [[data-fish-density=compact]_&]:px-3.5 [[data-fish-density=compact]_&]:pt-3",
      },
    },
  },
  defaultVariants: { kind: "filters" },
});

export const surfaceBodyRecipe = defineRecipe({
  slots: { body: "flex min-h-0 min-w-0 flex-1 flex-col" },
  variants: {
    scroll: {
      auto: "iv-prompt-scrollbar overflow-y-auto overscroll-contain",
      contained: "overflow-hidden",
    },
  },
  defaultVariants: { scroll: "auto" },
});

type SurfaceVariants = NonNullable<
  (typeof surfaceRecipe)["config"]["variants"]
>;
type HeaderVariants = NonNullable<
  (typeof surfaceHeaderRecipe)["config"]["variants"]
>;
type BodyVariants = NonNullable<
  (typeof surfaceBodyRecipe)["config"]["variants"]
>;

export type SurfaceSize = keyof SurfaceVariants["size"];
export type SurfaceHeaderKind = keyof HeaderVariants["kind"];
export type SurfaceScroll = keyof BodyVariants["scroll"];
export type SurfaceSlot =
  | (typeof surfaceRecipe.slots)[number]
  | (typeof surfaceHeaderRecipe.slots)[number]
  | (typeof surfaceBodyRecipe.slots)[number];

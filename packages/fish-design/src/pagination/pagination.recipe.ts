import { defineRecipe } from "../system/recipe";

/**
 * Pagination recipe. The design's `Pagination` set has one variant axis,
 * Type (Simple, Advanced, Mini), four boolean properties that show or hide
 * parts, and no Size or State: every Type is a 32px row of Ghost Buttons,
 * 16px apart from the total label, the rows-per-page Select and the jump
 * field, with 8px between the Buttons. The Types differ only in which parts
 * render, so the variants carry no classes. Every colour resolves to a
 * semantic-v2 token.
 */
const description =
  "whitespace-nowrap font-description text-body-xs font-bold text-semantic-v2-text-description";

export const paginationRecipe = defineRecipe({
  slots: {
    root: "flex flex-wrap items-center gap-4",
    summary: `shrink-0 ${description}`,
    list: "flex items-center gap-2",
    // Every Button of the master is a 32px square (a page number grows only
    // past two digits); the current page is the Button pressed state.
    item: "min-w-8 px-0 aria-[current=page]:bg-semantic-v2-action-tertiary-background-pressed aria-[current=page]:text-semantic-v2-action-tertiary-foreground-hover",
    separator:
      "font-body text-body-xs font-medium text-semantic-v2-action-tertiary-foreground-default",
    pageSize: "w-auto shrink-0",
    jump: "flex shrink-0 items-center gap-2",
    jumpLabel: description,
    jumpInput: "w-12 [&>input]:text-center",
    pageLabel: description,
  },
  variants: {
    variant: {
      simple: "",
      advanced: "",
      mini: "",
    },
  },
  defaultVariants: {
    variant: "advanced",
  },
});

type PaginationVariants = NonNullable<
  (typeof paginationRecipe)["config"]["variants"]
>;
export type PaginationSlot = (typeof paginationRecipe.slots)[number];
export type PaginationRecipeVariant = keyof PaginationVariants["variant"];

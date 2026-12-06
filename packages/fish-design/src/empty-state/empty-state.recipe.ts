import { defineRecipe } from "../system/recipe";

/**
 * Empty State recipe. The design's `Empty` component is a single component
 * with no Type, Size or State property, so `variant` has the one value
 * `default`; product densities join through the app theme. The anatomy is
 * the master's VERTICAL frame: the 160px `.empty` drawing, an 8px gap, the
 * copy column (Head/Heading 3 title, 4px, Description/14Regular description),
 * 16px, the `button group` slot with an 8px gap. Every colour resolves to a
 * semantic-v2 token.
 */
export const emptyStateRecipe = defineRecipe({
  slots: {
    root: "flex flex-col items-center justify-center gap-2 text-center",
    illustration:
      "flex shrink-0 items-center justify-center text-semantic-v2-text-subtitle",
    content: "flex w-full flex-col items-center gap-4",
    copy: "flex w-full flex-col gap-1 break-words",
    title:
      "font-heading text-head-3 tracking-normal text-semantic-v2-text-title",
    description:
      "font-description text-body-xs font-normal text-semantic-v2-text-description",
    action: "flex flex-wrap items-center justify-center gap-2",
  },
  variants: {
    variant: {
      default: "",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

type EmptyStateVariants = NonNullable<
  (typeof emptyStateRecipe)["config"]["variants"]
>;
export type EmptyStateSlot = (typeof emptyStateRecipe.slots)[number];
export type EmptyStateRecipeVariant = keyof EmptyStateVariants["variant"];

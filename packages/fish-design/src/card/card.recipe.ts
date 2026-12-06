import { defineRecipe } from "../system/recipe";

/**
 * Card recipe. The design library has no Card / Panel component set; the
 * surface follows its published card specimens: `elevated/default` fill, a
 * 1px `border/border-light` stroke, the `card` effect style (0 2px 8px,
 * black 2%) and a 16px radius. `variant` names the elevated surface by
 * layer, `interactive` selects either subtle fill feedback (`true` /
 * `"fill"`) or tactile elevation lift (`"lift"`), and `selected` marks an
 * active choice. Every colour resolves to a semantic-v2 token.
 */
const focusClasses =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus focus-visible:ring-offset-2 focus-visible:ring-offset-semantic-v2-background-default";

const fillInteractive = `cursor-pointer transition-colors duration-fast hover:bg-semantic-v2-fill-weak active:bg-semantic-v2-fill-default ${focusClasses}`;

const liftInteractive = [
  "cursor-pointer transition-[transform,border-color,box-shadow,background-color] duration-normal ease-snappy",
  "hover:-translate-y-0.5 hover:border-semantic-v2-border-default hover:shadow-semantic-v2-popover",
  "active:translate-y-0 active:shadow-semantic-v2-default",
  "motion-reduce:transition-none motion-reduce:hover:translate-y-0",
  focusClasses,
].join(" ");

export const cardRecipe = defineRecipe({
  slots: {
    root: "rounded-fish-xl border border-semantic-v2-border-light text-semantic-v2-text-title shadow-semantic-v2-card",
    header: "flex flex-col",
    title:
      "font-heading text-head-4 tracking-normal text-semantic-v2-text-title",
    description:
      "font-description text-body-xs text-semantic-v2-text-description",
    content: "",
    footer: "flex items-center",
  },
  variants: {
    variant: {
      default:
        "border-semantic-v2-border-light bg-semantic-v2-elevated-default shadow-semantic-v2-card",
      medium:
        "border-semantic-v2-border-default bg-semantic-v2-elevated-medium shadow-semantic-v2-default",
      strong:
        "border-semantic-v2-border-default bg-semantic-v2-elevated-strong shadow-semantic-v2-popover",
      well: "border-semantic-v2-border-light bg-semantic-v2-background-medium shadow-none",
    },
    padding: {
      default: {
        header: "space-y-space-card-gap p-space-card-padding",
        content: "p-space-card-padding pt-0",
        footer: "p-space-card-padding pt-0",
      },
      compact: {
        header: "space-y-1 p-4",
        content: "p-4 pt-0",
        footer: "p-4 pt-0",
      },
      none: {
        header: "space-y-1 p-0",
        content: "p-0",
        footer: "p-0",
      },
    },
    interactive: {
      false: "",
      true: fillInteractive,
      fill: fillInteractive,
      lift: liftInteractive,
    },
    selected: {
      false: "",
      true: "border-semantic-v2-border-inputFocus bg-semantic-v2-fill-weak ring-1 ring-inset ring-semantic-v2-border-inputFocus hover:border-semantic-v2-border-inputFocus",
    },
  },
  defaultVariants: {
    variant: "default",
    padding: "default",
    interactive: false,
    selected: false,
  },
});

type CardVariants = NonNullable<(typeof cardRecipe)["config"]["variants"]>;
export type CardSlot = (typeof cardRecipe.slots)[number];
export type CardRecipeVariant = keyof CardVariants["variant"];
export type CardPadding = keyof CardVariants["padding"];
export type CardInteractive = boolean | "fill" | "lift";

import { defineRecipe } from "../system/recipe";

/**
 * Accordion recipe: single-open or multi-open vertically stacked disclosures.
 *
 * Variants:
 * - `separated`: independent bordered elevated cards (`fill/weak` header bar,
 *   hover `fill/default`, bottom divider while open).
 * - `contained`: unified outer card with hairline row dividers (`hover:fill/weak`,
 *   open header tinted `fill/weak`).
 * - `flush`: frameless divider list (`border-divider`,
 *   hover/open promotes `text/subtitle` to `text/title`).
 *
 * Content animates smoothly via `--radix-accordion-content-height` on `ease-snappy`.
 */
export const accordionRecipe = defineRecipe({
  slots: {
    root: "w-full",
    item: "",
    header: "flex m-0",
    trigger: [
      "group flex flex-1 cursor-pointer items-center justify-between gap-3 text-left text-semantic-v2-text-title",
      "transition-colors duration-fast ease-snappy",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-semantic-v2-border-inputFocus",
      "disabled:pointer-events-none disabled:text-semantic-v2-text-disabled",
    ].join(" "),
    chevron:
      "shrink-0 text-semantic-v2-text-description transition-transform duration-normal ease-snappy group-data-[state=open]:rotate-180 motion-reduce:transition-none",
    content:
      "overflow-hidden font-description text-body-xs text-semantic-v2-text-subtitle data-[state=open]:animate-accordion-down data-[state=closed]:animate-accordion-up motion-reduce:animate-none",
    contentInner: "",
  },
  variants: {
    variant: {
      separated: {
        root: "flex flex-col gap-2.5",
        item: "overflow-hidden rounded-fish-xl border border-semantic-v2-border-light bg-semantic-v2-elevated-default shadow-semantic-v2-card transition-colors duration-fast hover:border-semantic-v2-border-default",
        trigger:
          "bg-semantic-v2-fill-weak px-4 py-3 hover:bg-semantic-v2-fill-default data-[state=open]:border-b data-[state=open]:border-semantic-v2-border-light",
        contentInner: "p-4",
      },
      contained: {
        root: "divide-y divide-semantic-v2-border-light overflow-hidden rounded-fish-xl border border-semantic-v2-border-light bg-semantic-v2-elevated-default shadow-semantic-v2-card",
        item: "bg-transparent",
        trigger:
          "px-4 py-3 hover:bg-semantic-v2-fill-weak data-[state=open]:bg-semantic-v2-fill-weak",
        contentInner: "px-4 pb-4 pt-3",
      },
      flush: {
        root: "divide-y divide-semantic-v2-border-divider border-b border-semantic-v2-border-divider",
        item: "bg-transparent",
        trigger:
          "py-3.5 text-semantic-v2-text-subtitle hover:text-semantic-v2-text-title data-[state=open]:text-semantic-v2-text-title",
        contentInner: "pb-4 pt-0",
      },
    },
    size: {
      sm: {
        trigger: "font-body text-body-xs font-medium",
        chevron: "size-icon-sm",
      },
      md: {
        trigger: "font-heading text-body-md font-medium",
        chevron: "size-icon-sm",
      },
      lg: {
        trigger: "font-heading text-head-4 font-medium",
        chevron: "size-icon-lg",
      },
    },
  },
  defaultVariants: {
    variant: "separated",
    size: "md",
  },
});

type AccordionVariants = NonNullable<
  (typeof accordionRecipe)["config"]["variants"]
>;
export type AccordionSlot = (typeof accordionRecipe.slots)[number];
export type AccordionVariant = keyof AccordionVariants["variant"];
export type AccordionSize = keyof AccordionVariants["size"];

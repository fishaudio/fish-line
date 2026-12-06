import { defineRecipe } from "../system/recipe";

/**
 * Breadcrumb recipe aligned with the design's `Breadcrumb`:
 * - `s-24px` (`sm`): 24px row (`control-xs`), Onest 14/20 Medium, 16px separator, 24x24 ellipsis
 * - `md-32px` (`md`): 32px row (`control-sm`), Onest 16/24 Medium, 18px separator, 26x32 ellipsis
 * - `lg-40px` (`lg`): 40px row (`control-lg`), Onest 18/26 Medium (`text-head-4`), 20px separator, 28x40 ellipsis
 */
export const breadcrumbRecipe = defineRecipe({
  slots: {
    root: "min-w-0",
    list: "flex flex-wrap items-center gap-0 break-words text-semantic-v2-text-description",
    item: "inline-flex min-w-0 items-center",
    link: [
      "inline-flex items-center rounded-fish-xs px-1 py-0.5 text-semantic-v2-text-description",
      "transition-colors duration-fast ease-standard motion-reduce:transition-none",
      "hover:bg-semantic-v2-fill-weak hover:text-semantic-v2-text-title",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus",
    ].join(" "),
    page: "inline-flex items-center rounded-fish-xs px-1 py-0.5 text-semantic-v2-text-title",
    separator:
      "inline-flex shrink-0 items-center justify-center text-semantic-v2-text-description",
    ellipsis: [
      "inline-flex cursor-pointer shrink-0 items-center justify-center rounded-fish-xs px-1 py-0.5 text-semantic-v2-text-description",
      "transition-colors duration-fast ease-standard motion-reduce:transition-none",
      "hover:bg-semantic-v2-fill-weak hover:text-semantic-v2-text-title",
      "data-[state=open]:bg-semantic-v2-fill-default data-[state=open]:text-semantic-v2-text-title",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus",
    ].join(" "),
  },
  variants: {
    size: {
      "s-24px": {
        list: "min-h-control-xs font-body text-body-xs font-medium",
        link: "font-body text-body-xs font-medium",
        page: "font-body text-body-xs font-medium",
        separator: "h-control-xs w-4 [&>svg]:size-icon-sm",
        ellipsis: "h-control-xs w-6 [&>svg]:size-icon-sm",
      },
      "md-32px": {
        list: "min-h-control-sm font-body text-body-md font-medium",
        link: "font-body text-body-md font-medium",
        page: "font-body text-body-md font-medium",
        separator: "h-control-sm w-[18px] [&>svg]:size-[18px]",
        ellipsis: "h-control-sm w-[26px] [&>svg]:size-[18px]",
      },
      "lg-40px": {
        list: "min-h-control-lg font-heading text-head-4",
        link: "font-heading text-head-4",
        page: "font-heading text-head-4",
        separator: "h-control-lg w-5 [&>svg]:size-5",
        ellipsis: "h-control-lg w-7 [&>svg]:size-5",
      },
    },
  },
  defaultVariants: {
    size: "md-32px",
  },
  responsive: ["size"],
});

type BreadcrumbVariants = NonNullable<
  (typeof breadcrumbRecipe)["config"]["variants"]
>;
export type BreadcrumbSlot = (typeof breadcrumbRecipe.slots)[number];
export type BreadcrumbFigmaSize = keyof BreadcrumbVariants["size"];
export type BreadcrumbSize = BreadcrumbFigmaSize | "sm" | "md" | "lg";

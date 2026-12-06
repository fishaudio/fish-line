import { defineRecipe } from "../system/recipe";

/**
 * Date picker recipe: the calendar grid, and the popover and trigger parts
 * of the pickers built on it. The design library has no date picker master;
 * the day is a 36px round cell in the Ghost button's states, the selected
 * day carries `action/primary`, and a range paints `fill/weak` behind its
 * days. Every colour resolves to a semantic-v2 token.
 *
 * A range's inner days are selected too, so the selected treatment excludes
 * them through the `fish-range-middle` marker react-day-picker puts on the
 * cell. The class names are written in full: Tailwind reads them as text.
 */
export const datePickerRecipe = defineRecipe({
  slots: {
    root: "font-body text-semantic-v2-text-body",
    months: "relative flex flex-col gap-4 sm:flex-row",
    month: "flex flex-col gap-2",
    caption: "flex h-8 items-center justify-center",
    captionLabel:
      "font-body text-body-xs font-medium text-semantic-v2-text-title",
    nav: "absolute inset-x-0 top-0 z-raised flex items-center justify-between",
    navButton: [
      "inline-flex size-8 items-center justify-center rounded-full text-semantic-v2-text-title",
      "transition-colors duration-fast hover:bg-semantic-v2-action-tertiary-background-hover",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus",
      "aria-disabled:pointer-events-none aria-disabled:text-semantic-v2-text-disabled",
    ].join(" "),
    chevron: "size-icon-sm",
    grid: "border-collapse",
    weekdays: "flex",
    weekday:
      "w-9 font-body text-body-micro font-normal text-semantic-v2-text-description",
    week: "mt-1 flex",
    day: [
      "size-9 p-0 text-center data-[today]:rounded-full data-[today]:bg-semantic-v2-fill-weak",
      "[&[data-outside]>button]:text-semantic-v2-text-helper",
      "[&[data-disabled]>button]:text-semantic-v2-text-disabled",
      "[&[data-selected]:not(.fish-range-middle)>button]:bg-semantic-v2-action-primary-background-default",
      "[&[data-selected]:not(.fish-range-middle)>button]:text-semantic-v2-action-primary-foreground-default",
      "[&[data-selected]:not(.fish-range-middle)>button]:hover:bg-semantic-v2-action-primary-background-hover",
    ].join(" "),
    dayButton: [
      "inline-flex size-9 items-center justify-center rounded-full font-body text-body-xs text-semantic-v2-text-body",
      "transition-colors duration-fast hover:bg-semantic-v2-fill-default",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus",
      "disabled:pointer-events-none",
    ].join(" "),
    rangeStart: "rounded-l-full bg-semantic-v2-fill-weak",
    rangeMiddle: "fish-range-middle bg-semantic-v2-fill-weak",
    rangeEnd: "rounded-r-full bg-semantic-v2-fill-weak",
    hidden: "invisible",
    popover: "z-popup w-auto",
    time: "mt-3 flex items-center border-t border-semantic-v2-border-light pt-3",
    icon: "mr-2 size-icon-sm shrink-0 text-semantic-v2-text-helper",
    placeholder: "text-semantic-v2-text-helper",
  },
});

export type DatePickerSlot = (typeof datePickerRecipe.slots)[number];

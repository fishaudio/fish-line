import { defineRecipe } from "../system/recipe";

/**
 * OptionGroup recipe aligned with the design's `Option-group` and `Option`:
 * - 8px gap between option cards (`Vertical` column or `Horizontal` equal-width row)
 * - 12px card radius (`rounded-fish-lg`), `px-3 py-2` padding, `elevated/default` surface
 * - 1px border: `border/border` -> `border/input-hover` -> `action/primary/background-default` when checked
 */
export const optionGroupRecipe = defineRecipe({
  slots: {
    root: "flex w-full",
    item: [
      "group relative flex min-w-0 cursor-pointer items-start gap-2 rounded-fish-lg px-3 py-2 text-left [[data-fish-density=compact]_&]:px-2.5 [[data-fish-density=compact]_&]:py-1.5",
      "border border-semantic-v2-border-default bg-semantic-v2-elevated-default",
      "transition-[border-color,background-color,box-shadow] duration-fast ease-snappy motion-reduce:transition-none",
      "enabled:hover:border-semantic-v2-border-inputHover",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus focus-visible:ring-offset-2 focus-visible:ring-offset-semantic-v2-background-default",
      "data-[state=checked]:enabled:border-semantic-v2-action-primary-background-default data-[state=checked]:enabled:hover:border-semantic-v2-action-primary-background-hover",
      "disabled:cursor-not-allowed disabled:border-semantic-v2-border-light data-[disabled]:cursor-not-allowed data-[disabled]:border-semantic-v2-border-light",
      "data-[state=checked]:disabled:border-semantic-v2-border-default data-[state=checked]:data-[disabled]:border-semantic-v2-border-default",
    ].join(" "),
    indicatorWrap: "flex h-5 shrink-0 items-center",
    indicator: [
      "inline-flex size-4 shrink-0 items-center justify-center border border-semantic-v2-border-default bg-transparent",
      "transition-[border-color,border-width,background-color] duration-fast ease-enter motion-reduce:transition-none",
      "group-enabled:group-hover:border-semantic-v2-border-inputHover",
      "group-disabled:border-semantic-v2-border-default",
    ].join(" "),
    icon: [
      "flex h-5 shrink-0 items-center justify-center text-semantic-v2-text-subtitle [&>svg]:size-icon-sm",
      "group-data-[state=checked]:text-semantic-v2-text-title",
      "group-disabled:text-semantic-v2-text-disabled",
    ].join(" "),
    body: "flex min-w-0 flex-1 flex-col gap-1",
    header: "flex min-w-0 items-center justify-between gap-3",
    title: [
      "min-w-0 font-body text-body-xs font-medium text-semantic-v2-text-title",
      "group-disabled:text-semantic-v2-text-disabled",
    ].join(" "),
    addonRight: "inline-flex shrink-0 items-center gap-1",
    description: [
      "font-description text-body-micro font-normal text-semantic-v2-text-description",
      "group-disabled:text-semantic-v2-text-disabled",
    ].join(" "),
    addonBelow: [
      "pt-0.5 font-description text-body-micro text-semantic-v2-text-description",
      "group-disabled:text-semantic-v2-text-disabled",
    ].join(" "),
  },
  variants: {
    orientation: {
      vertical: {
        root: "flex-col gap-2",
        item: "w-full",
      },
      horizontal: {
        root: "flex-row gap-2",
        item: "flex-1",
      },
    },
    type: {
      single: {
        indicator: [
          "rounded-full",
          "group-data-[state=checked]:border-[5px] group-data-[state=checked]:border-semantic-v2-action-primary-background-default",
          "group-data-[state=checked]:group-enabled:group-hover:border-semantic-v2-action-primary-background-hover",
          "group-data-[state=checked]:group-disabled:border-semantic-v2-fill-strong",
        ].join(" "),
      },
      multiple: {
        indicator: [
          "rounded-fish-xs text-semantic-v2-elevated-default",
          "group-data-[state=checked]:border-transparent group-data-[state=checked]:bg-semantic-v2-action-primary-background-default",
          "group-data-[state=checked]:group-enabled:group-hover:bg-semantic-v2-action-primary-background-hover",
          "group-data-[state=checked]:group-disabled:border-transparent group-data-[state=checked]:group-disabled:bg-semantic-v2-fill-strong group-data-[state=checked]:group-disabled:text-semantic-v2-text-helper",
        ].join(" "),
      },
    },
  },
  defaultVariants: {
    orientation: "vertical",
    type: "single",
  },
  responsive: ["orientation"],
});

type OptionGroupVariants = NonNullable<
  (typeof optionGroupRecipe)["config"]["variants"]
>;
export type OptionGroupSlot = (typeof optionGroupRecipe.slots)[number];
export type OptionGroupOrientation = keyof OptionGroupVariants["orientation"];
export type OptionGroupType = keyof OptionGroupVariants["type"];

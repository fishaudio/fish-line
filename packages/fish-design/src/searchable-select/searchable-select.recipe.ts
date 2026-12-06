import { popoverClasses } from "../popover/popover.recipe";
import { selectClasses, selectRecipe } from "../select/select.recipe";
import { defineRecipe } from "../system/recipe";

/**
 * SearchableSelect recipe. The trigger (root slot) is the design's `Select`
 * trigger and takes the Select recipe's variants: `Size` (size),
 * `Full radius` (pill), `Borderless` (borderless); `State=Error` is
 * `aria-invalid`, `Filled` is `data-placeholder`. The panel follows the
 * `Dropdown Select` master: an `elevated/medium` shell with a 0.5px inside
 * `border/border-light` stroke, 16px radius and the popover shadow; its
 * `Show Search` row is a 40px Input (12px inset, 8px gap, an 18px
 * `text/helper` search icon, an Onest 14/20 placeholder, a 1px `border/input`
 * divider); its `menu item` slot is a 4px-padded column with 2px gaps beside
 * a 4px `border/border-light` scrollbar thumb. Rows follow the related
 * `.Select Menu / Item` set: `Selected` is `data-checked`, `State` the hover
 * (cmdk `data-selected`) and disabled interaction; group titles and dividers
 * are the Dropdown Menu parts the master instances. Every colour resolves to
 * a semantic-v2 token.
 */

const trigger = selectRecipe.config;
const triggerVariants = trigger.variants!;

/** Named class groups: the recipe composes them, compositions may reuse them. */
export const searchableSelectClasses = {
  /** Above StandardModal / ConfirmModal (z-modal). */
  layer: "z-popup",
  /** Panel shell: `elevated/medium`, 0.5px inside `border/border-light`, 16px radius, popover shadow. */
  shell:
    "rounded-fish-xl bg-semantic-v2-elevated-medium text-semantic-v2-text-title shadow-semantic-v2-popover ring-[0.5px] ring-inset ring-semantic-v2-border-light",
  /** The Figma `Show ScrollBar` graphic at runtime: a 4px `border/border-light` thumb. */
  scrollbar:
    "[scrollbar-color:var(--fish-v2-border-border-light)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-semantic-v2-border-light [&::-webkit-scrollbar]:w-1",
  /** Row states beyond the cmdk highlight: pointer hover, checked under hover, disabled. */
  itemStates:
    "hover:bg-semantic-v2-fill-weak data-[checked=true]:hover:bg-semantic-v2-fill-default data-[disabled=true]:pointer-events-none data-[disabled=true]:bg-transparent data-[checked=true]:data-[disabled=true]:bg-transparent data-[disabled=true]:text-semantic-v2-text-disabled",
} as const;

export const searchableSelectRecipe = defineRecipe({
  slots: {
    root: trigger.slots.root,
    value: "pointer-events-none block min-w-0 flex-1 truncate",
    chevron: "pointer-events-none size-4 shrink-0 text-semantic-v2-text-helper",
    content: [
      "relative flex max-h-[var(--radix-popover-content-available-height)] w-max flex-col overflow-hidden outline-none",
      "min-w-[min(var(--radix-popover-trigger-width),calc(100vw-2rem))] max-w-[min(calc(100vw-2rem),max(36rem,var(--radix-popover-trigger-width)))]",
      searchableSelectClasses.layer,
      searchableSelectClasses.shell,
      popoverClasses.motion,
    ].join(" "),
    command:
      "flex min-h-0 w-full flex-col overflow-hidden text-semantic-v2-text-title outline-none",
    search:
      "flex h-10 shrink-0 items-center gap-2 border-b border-semantic-v2-border-input px-3",
    searchIcon: "size-[18px] shrink-0 text-semantic-v2-text-helper",
    searchInput:
      "h-full min-w-0 flex-1 bg-transparent font-body text-body-xs font-normal text-semantic-v2-text-title outline-none placeholder:text-semantic-v2-text-helper",
    viewport: `max-h-80 min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-1 outline-none ${searchableSelectClasses.scrollbar}`,
    list: "flex flex-col gap-0.5",
    empty:
      "px-2.5 py-6 text-center font-body text-body-xs font-normal text-semantic-v2-text-helper",
    group:
      "flex flex-col gap-0.5 [&_[cmdk-group-items]]:flex [&_[cmdk-group-items]]:flex-col [&_[cmdk-group-items]]:gap-0.5",
    groupLabel: `block ${selectClasses.label}`,
    item: [
      "group",
      selectClasses.optionRow,
      "h-auto min-h-9 py-2",
      selectClasses.optionRowCmdk,
      searchableSelectClasses.itemStates,
    ].join(" "),
    text: "flex min-w-0 flex-1 flex-col",
    label: "truncate",
    description:
      "whitespace-normal break-words font-description text-body-micro font-normal text-semantic-v2-text-description group-data-[disabled=true]:text-semantic-v2-text-disabled",
    indicator: `${selectClasses.indicator} self-start`,
    check: selectClasses.check,
    separator: selectClasses.separator,
  },
  variants: {
    size: triggerVariants.size,
    pill: triggerVariants.pill,
    borderless: triggerVariants.borderless,
  },
  compoundVariants: [
    { pill: false, size: ["24", "32", "xs", "sm"], class: "rounded-fish-md" },
    {
      pill: false,
      size: ["36", "40", "48", "md", "lg", "xl"],
      class: "rounded-fish-lg",
    },
    { pill: false, size: ["48", "xl"], class: "px-3" },
  ],
  responsive: ["size"],
  defaultVariants: {
    size: "40",
    pill: true,
    borderless: false,
  },
});

type SearchableSelectVariants = NonNullable<
  (typeof searchableSelectRecipe)["config"]["variants"]
>;
export type SearchableSelectSlot =
  (typeof searchableSelectRecipe.slots)[number];
export type SearchableSelectSize = keyof SearchableSelectVariants["size"];
export type SearchableSelectShape = "pill" | "rounded";
export type SearchableSelectVariant = "default" | "borderless";

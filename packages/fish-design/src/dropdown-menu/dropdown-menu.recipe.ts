import { defineRecipe } from "../system/recipe";

/**
 * Dropdown Menu recipe. The shell follows the design's `Dropdown Menu`
 * component: a 200px `elevated/medium` surface with a 0.5px inside
 * `border/border-light` stroke, 16px radius and the popover shadow, whose
 * `menu item` slot is a 4px-padded column with 2px gaps. Rows follow the
 * related set `Dropdown Menu / Item`: `State` (default / hover / selected /
 * disabled) is the interaction state plus `selected`, `Destructive` the
 * colour family; `Icon Left`, `Show Description`, `Slot Right` and
 * `Slot Bottom` are the regions rendered when their content prop is
 * supplied. `Dropdown Menu / GroupTitle` and `Dropdown Menu / Divider` are
 * the `groupLabel` and `separator` slots. Every colour resolves to a
 * semantic-v2 token. The inside stroke is an inset ring so the shell stays
 * exactly as tall as its padded column.
 */

/** Named class groups: the recipe composes them, legacy exports alias them. */
export const dropdownMenuClasses = {
  /** Above Sheet, Drawer, Dialog and StandardModal; an OverlayLayerProvider overrides it inline. */
  layer: "z-popup",
  /** Shell surface: `elevated/medium`, 0.5px inside `border/border-light`, 16px radius, popover shadow. */
  shell:
    "rounded-fish-xl bg-semantic-v2-elevated-medium text-semantic-v2-text-title shadow-semantic-v2-popover ring-[0.5px] ring-inset ring-semantic-v2-border-light",
  motion:
    "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
  /** The Figma `Show ScrollBar` graphic at runtime: a 4px `fill/medium` thumb on the scrolling column. */
  scrollbar:
    "[scrollbar-color:var(--fish-v2-fill-medium)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-semantic-v2-fill-medium [&::-webkit-scrollbar]:w-1",
  /** Item row: 8px inset, 12px radius, 8px gap, Body/14 Regular; 36px at one line, expands without shrinking when multi-line. */
  itemRow:
    "group relative flex h-auto min-h-9 w-full shrink-0 cursor-pointer select-none gap-2 rounded-fish-lg p-2 text-left font-body text-body-xs font-normal outline-none transition-colors duration-fast data-[disabled]:pointer-events-none",
  /** `Destructive=false`: `text/title`; `fill/weak` on hover, highlight, open submenu, checked and selected; `text/disabled`. */
  itemDefault:
    "text-semantic-v2-text-title hover:bg-semantic-v2-fill-weak focus:bg-semantic-v2-fill-weak active:bg-semantic-v2-fill-weak data-[highlighted]:bg-semantic-v2-fill-weak data-[state=open]:bg-semantic-v2-fill-weak data-[state=checked]:bg-semantic-v2-fill-weak data-[selected=true]:bg-semantic-v2-fill-weak data-[disabled]:text-semantic-v2-text-disabled",
  /** `Destructive=true`: `status/danger/error` text, `status/danger/error-background` surface, `status/danger/error-disabled`. */
  itemDestructive:
    "text-semantic-v2-status-danger-default hover:bg-semantic-v2-status-danger-background focus:bg-semantic-v2-status-danger-background active:bg-semantic-v2-status-danger-background data-[highlighted]:bg-semantic-v2-status-danger-background data-[state=open]:bg-semantic-v2-status-danger-background data-[state=checked]:bg-semantic-v2-status-danger-background data-[selected=true]:bg-semantic-v2-status-danger-background data-[disabled]:text-semantic-v2-status-danger-disabled",
  /** `selectionAppearance="multiple"`: a selected row under pointer, keyboard or press takes `fill/default`. */
  itemMultiple:
    "data-[selected=true]:hover:bg-semantic-v2-fill-default data-[selected=true]:focus:bg-semantic-v2-fill-default data-[selected=true]:active:bg-semantic-v2-fill-default data-[selected=true]:data-[highlighted]:bg-semantic-v2-fill-default",
} as const;

export const dropdownMenuRecipe = defineRecipe({
  slots: {
    content: [
      "relative flex max-h-[var(--radix-dropdown-menu-content-available-height)] w-[200px] flex-col overflow-hidden",
      dropdownMenuClasses.layer,
      dropdownMenuClasses.shell,
      dropdownMenuClasses.motion,
    ].join(" "),
    viewport: `flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden p-1 ${dropdownMenuClasses.scrollbar}`,
    group: "flex shrink-0 flex-col gap-0.5",
    item: dropdownMenuClasses.itemRow,
    icon: "flex size-5 shrink-0 items-center justify-center [&>svg]:size-4 group-data-[disabled]:text-semantic-v2-text-disabled",
    text: "flex min-w-0 flex-1 flex-col items-start justify-center",
    title: "flex min-h-5 w-full items-start gap-2",
    label: "flex-1",
    description:
      "w-full whitespace-normal break-words font-description text-body-micro font-normal text-semantic-v2-text-description group-data-[disabled]:text-semantic-v2-text-disabled",
    slotRight:
      "flex min-h-5 shrink-0 items-center justify-center group-data-[disabled]:opacity-50",
    slotBottom: "flex min-h-5 w-full items-center gap-1 pt-1",
    indicator:
      "ml-auto flex size-5 shrink-0 items-center justify-center group-data-[disabled]:opacity-50",
    check: "size-4",
    chevron: "size-4",
    groupLabel:
      "flex shrink-0 gap-2 rounded-fish-lg px-2 pb-0.5 pt-1.5 font-body text-body-micro font-medium text-semantic-v2-text-description",
    separator: "flex h-1 shrink-0 items-center gap-2 rounded-fish-lg px-2",
    line: "h-px w-full bg-semantic-v2-border-light",
    shortcut:
      "font-body text-body-micro font-medium text-semantic-v2-text-description",
  },
  variants: {
    destructive: {
      false: { item: dropdownMenuClasses.itemDefault },
      true: { item: dropdownMenuClasses.itemDestructive },
    },
    // A row with an icon, description or slot aligns its regions to the top.
    structured: {
      false: { item: "items-center" },
      true: { item: "items-start" },
    },
    selectionAppearance: {
      default: "",
      multiple: { item: dropdownMenuClasses.itemMultiple },
    },
    matchTriggerWidth: {
      false: "",
      true: "w-[var(--radix-dropdown-menu-trigger-width)]",
    },
    // A SubTrigger with custom children truncates its last content child.
    customLabel: {
      none: "",
      chevron: {
        item: "[&>*:nth-last-child(2)]:min-w-0 [&>*:nth-last-child(2)]:flex-1 [&>*:nth-last-child(2)]:truncate",
      },
      plain: {
        item: "[&>*:last-child]:min-w-0 [&>*:last-child]:flex-1 [&>*:last-child]:truncate",
      },
    },
  },
  defaultVariants: {
    destructive: false,
    structured: false,
    selectionAppearance: "default",
    matchTriggerWidth: false,
    customLabel: "none",
  },
});

type DropdownMenuVariants = NonNullable<
  (typeof dropdownMenuRecipe)["config"]["variants"]
>;
export type DropdownMenuSlot = (typeof dropdownMenuRecipe.slots)[number];
export type DropdownMenuSelectionAppearance =
  keyof DropdownMenuVariants["selectionAppearance"];

import { defineRecipe } from "../system/recipe";

/**
 * Table recipe. Variant names are the design's properties of `Table / Cell`
 * (Content, Size) and `Table / Header Cell` (Type, Align, Sort; `Position`
 * is the header row's first and last cell, which take the 12px radius; body
 * rows round the same way so a hovered row matches the band). `size` is the
 * only table-level variant and is responsive; the others are chosen per
 * cell. Every colour resolves to a semantic-v2 token.
 */
const tableSizeStyles = {
  "40": { cell: "h-10" },
  "56": { cell: "h-14" },
} as const;

export const tableRecipe = defineRecipe({
  slots: {
    root: "w-full caption-bottom",
    wrapper:
      "relative isolate w-full overflow-auto rounded-[inherit] [scrollbar-color:var(--fish-v2-fill-medium)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-semantic-v2-fill-medium [&::-webkit-scrollbar]:size-1",
    header: "",
    body: "",
    row: "",
    // Hover and selection are painted per cell, because a `tr` cannot round
    // its corners; the end cells round only while painted so the dividers
    // stay straight at rest.
    cell: "border-b border-semantic-v2-border-light px-4 py-0 align-middle font-body text-body-xs transition-colors duration-fast [tr:last-child>&]:border-b-0 [tr:hover>&]:bg-[linear-gradient(var(--fish-v2-fill-weak),var(--fish-v2-fill-weak))] [tr:hover>&]:first:rounded-l-fish-lg [tr:hover>&]:last:rounded-r-fish-lg [tr[data-state=selected]>&]:bg-[linear-gradient(var(--fish-v2-fill-default),var(--fish-v2-fill-default))] [tr[data-state=selected]>&]:first:rounded-l-fish-lg [tr[data-state=selected]>&]:last:rounded-r-fish-lg",
    head: "h-8 bg-semantic-v2-fill-weak px-4 py-0 align-middle font-body text-body-micro font-medium text-semantic-v2-text-description first:rounded-l-fish-lg last:rounded-r-fish-lg",
    caption: "mt-4 font-body text-body-xs text-semantic-v2-text-description",
    content: "flex items-center",
    leading:
      "flex size-6 shrink-0 items-center justify-center text-semantic-v2-text-title [&>svg]:size-4",
    text: "flex min-w-0 flex-col",
    label: "font-medium text-semantic-v2-text-title",
    description: "text-body-micro font-normal text-semantic-v2-text-helper",
    sortIcon: "size-3.5 shrink-0 text-semantic-v2-text-title",
  },
  variants: {
    size: {
      ...tableSizeStyles,
      compact: tableSizeStyles["40"],
      default: tableSizeStyles["56"],
      sm: tableSizeStyles["40"],
      lg: tableSizeStyles["56"],
      // No design specimen: 32, 48 and 64px body rows.
      xs: { cell: "h-8" },
      md: { cell: "h-12" },
      xl: { cell: "h-16" },
    },
    content: {
      text: { content: "gap-3" },
      number: { content: "gap-3" },
      checkbox: { cell: "w-12 px-3", content: "gap-3" },
      actions: { content: "justify-end gap-1" },
    },
    emphasis: {
      default: { cell: "font-normal text-semantic-v2-text-body" },
      strong: { cell: "font-medium text-semantic-v2-text-title" },
    },
    type: {
      label: "",
      checkbox: { head: "w-12 px-3" },
    },
    align: {
      left: { head: "text-left" },
      right: { head: "text-right", content: "flex-row-reverse" },
    },
    // The fills are translucent, so a cell that stays in view paints them
    // over the page plane instead of over the rows scrolling beneath it.
    stickyHeader: {
      true: {
        head: "sticky top-0 z-floating bg-semantic-v2-background-default bg-[linear-gradient(var(--fish-v2-fill-weak),var(--fish-v2-fill-weak))]",
      },
      false: "",
    },
    pinned: {
      none: "",
      right: {
        head: "sticky right-0 z-raised bg-semantic-v2-background-default bg-[linear-gradient(var(--fish-v2-fill-weak),var(--fish-v2-fill-weak))] shadow-[inset_1px_0_0_var(--fish-v2-border-light)]",
        cell: "sticky right-0 z-raised bg-semantic-v2-background-default shadow-[inset_1px_0_0_var(--fish-v2-border-light)] [tr:hover>&]:bg-[linear-gradient(var(--fish-v2-fill-weak),var(--fish-v2-fill-weak))] [tr[data-state=selected]>&]:bg-[linear-gradient(var(--fish-v2-fill-default),var(--fish-v2-fill-default))]",
      },
    },
    sort: {
      none: "",
      sortable: { content: "inline-flex gap-1" },
      ascending: {
        head: "text-semantic-v2-text-title",
        content: "inline-flex gap-1",
      },
      descending: {
        head: "text-semantic-v2-text-title",
        content: "inline-flex gap-1",
      },
    },
  },
  compoundVariants: [
    { stickyHeader: true, pinned: "right", class: { head: "z-floating" } },
  ],
  responsive: ["size"],
  defaultVariants: {
    size: "56",
    content: "text",
    emphasis: "default",
    type: "label",
    align: "left",
    sort: "none",
    stickyHeader: false,
    pinned: "none",
  },
});

type TableVariants = NonNullable<(typeof tableRecipe)["config"]["variants"]>;
export type TableSlot = (typeof tableRecipe.slots)[number];
export type TableSize = keyof TableVariants["size"];
export type TableCellContent = keyof TableVariants["content"];
export type TableCellEmphasis = keyof TableVariants["emphasis"];
export type TableHeadType = keyof TableVariants["type"];
export type TableHeadAlign = keyof TableVariants["align"];
export type TableHeadSort = keyof TableVariants["sort"];
export type TablePinned = Exclude<keyof TableVariants["pinned"], "none">;

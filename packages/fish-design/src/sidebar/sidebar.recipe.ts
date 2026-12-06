import { defineRecipe } from "../system/recipe";

/**
 * Sidebar & Navigation Tree recipes.
 *
 * Defines three orthogonal variation axes:
 * 1. `surface` on `<Sidebar>`: `well` (recessed background-medium trough),
 *    `canvas` (flush background-default) or `floating` (bordered elevated card).
 * 2. `variant` on `<SidebarItem>`:
 *    - `elevated`: tactile raised card (`elevated/default` + `shadow-default` +
 *      inset `border-light` ring) when selected; `fill/weak` on hover when idle.
 *    - `subtle`: flat tonal pill (`fill/default` when selected, `fill/weak` on
 *      hover), matching the design's navigation row.
 *    - `accent`: `fill/weak` selected row with a 2px leading `accent/default`
 *      indicator bar and accent-tinted icon.
 * 3. `depth` (`1 | 2 | 3`): coordinated height, radius and type hierarchy across
 *    top-level items, group children and nested subgroup leaves.
 *
 * Every colour resolves to a semantic-v2 token; every scale value uses the
 * `@fishaudio/design-tokens` preset.
 */
const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-semantic-v2-border-inputFocus";

export const sidebarRecipe = defineRecipe({
  slots: {
    root: "flex min-h-0 flex-col text-semantic-v2-text-body",
    header:
      "flex h-control-xl shrink-0 items-center px-3.5 font-heading text-body-xs font-medium text-semantic-v2-text-title [[data-fish-density=compact]_&]:h-control-lg [[data-fish-density=compact]_&]:px-3",
    content:
      "iv-prompt-scrollbar min-h-0 flex-1 overflow-y-auto px-2.5 py-2 pb-5 [scrollbar-color:var(--fish-v2-fill-medium)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-semantic-v2-fill-medium [&::-webkit-scrollbar]:w-1 [[data-fish-density=compact]_&]:px-2 [[data-fish-density=compact]_&]:py-1.5 [[data-fish-density=compact]_&]:pb-3",
    footer:
      "flex shrink-0 items-center border-t border-semantic-v2-border-light px-3 py-2.5 font-body text-body-micro text-semantic-v2-text-description [[data-fish-density=compact]_&]:px-2.5 [[data-fish-density=compact]_&]:py-1.5",
  },
  variants: {
    surface: {
      well: {
        root: "border-r border-semantic-v2-border-light bg-semantic-v2-background-medium/50",
      },
      canvas: {
        root: "border-r border-semantic-v2-border-light bg-semantic-v2-background-default",
      },
      floating: {
        root: "rounded-fish-2xl border border-semantic-v2-border-light bg-semantic-v2-elevated-default shadow-semantic-v2-card",
      },
    },
    size: {
      full: { root: "h-full" },
      demo: { root: "h-72" },
      preview: { root: "h-28" },
    },
    framed: {
      true: {
        root: "overflow-hidden rounded-fish-xl border border-semantic-v2-border-light",
      },
      false: {},
    },
    scrollFade: {
      true: {
        content:
          "[--fade-bottom:0px] [--fade-top:0px] [mask-image:linear-gradient(to_bottom,transparent,black_var(--fade-top),black_calc(100%_-_var(--fade-bottom)),transparent)] data-[fade-bottom]:[--fade-bottom:16px] data-[fade-top]:[--fade-top:16px]",
      },
      false: {
        content: "",
      },
    },
  },
  defaultVariants: {
    surface: "well",
    size: "full",
    framed: false,
    scrollFade: true,
  },
});

export const sidebarGroupRecipe = defineRecipe({
  slots: {
    root: "pt-2 first:pt-0",
    staticHeader:
      "flex items-center justify-between gap-2 px-2.5 py-1.5 font-body text-body-micro font-medium text-semantic-v2-text-helper [font-feature-settings:'salt'_1,'liga'_0]",
    trigger: [
      "flex h-control-md w-full items-center justify-between gap-2 rounded-fish-md px-2.5 text-left",
      "font-heading text-body-xs font-medium text-semantic-v2-text-title",
      "transition-colors duration-fast ease-snappy hover:bg-semantic-v2-fill-weak",
      focusRing,
    ].join(" "),
    chevron:
      "size-icon-sm shrink-0 text-semantic-v2-text-helper transition-transform duration-normal ease-snappy motion-reduce:transition-none",
    activeDot: "size-1.5 shrink-0 rounded-full bg-semantic-v2-accent-default",
    content:
      "overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up motion-reduce:animate-none",
    list: "mt-0.5 space-y-0.5",
  },
  variants: {
    guideRail: {
      true: {
        list: "ml-2.5 border-l border-semantic-v2-border-light pl-2",
      },
      false: {
        list: "",
      },
    },
    collapsedActive: {
      true: {
        trigger: "bg-semantic-v2-fill-weak",
      },
      false: {},
    },
  },
  defaultVariants: {
    guideRail: true,
    collapsedActive: false,
  },
});

export const sidebarSubgroupRecipe = defineRecipe({
  slots: {
    root: "pt-0.5",
    trigger: [
      "flex h-control-sm w-full items-center justify-between gap-2 rounded-fish-md px-2 text-left",
      "font-body text-body-xs font-medium text-semantic-v2-text-subtitle [font-feature-settings:'salt'_1,'liga'_0]",
      "transition-colors duration-fast ease-snappy hover:bg-semantic-v2-fill-default hover:text-semantic-v2-text-title",
      focusRing,
    ].join(" "),
    chevron:
      "size-icon-sm shrink-0 text-semantic-v2-text-helper transition-transform duration-normal ease-snappy motion-reduce:transition-none",
    activeDot: "size-1.5 shrink-0 rounded-full bg-semantic-v2-accent-default",
    content:
      "overflow-hidden data-[state=open]:animate-collapsible-down data-[state=closed]:animate-collapsible-up motion-reduce:animate-none",
    list: "mt-0.5 space-y-0.5",
  },
  variants: {
    guideRail: {
      true: {
        list: "ml-2 border-l border-semantic-v2-border-light pl-2",
      },
      false: {
        list: "",
      },
    },
    collapsedActive: {
      true: {
        trigger: "bg-semantic-v2-fill-weak text-semantic-v2-text-title",
      },
      false: {},
    },
  },
  defaultVariants: {
    guideRail: true,
    collapsedActive: false,
  },
});

const elevatedSelected = [
  "bg-semantic-v2-elevated-default font-medium text-semantic-v2-text-title shadow-semantic-v2-default",
  "ring-1 ring-inset ring-semantic-v2-border-light",
  "hover:bg-semantic-v2-elevated-default hover:text-semantic-v2-text-title",
  "[&_[data-slot=icon]]:text-semantic-v2-text-title",
].join(" ");

const elevatedAriaCurrent = [
  "aria-[current=page]:bg-semantic-v2-elevated-default aria-[current=page]:font-medium aria-[current=page]:text-semantic-v2-text-title",
  "aria-[current=page]:shadow-semantic-v2-default aria-[current=page]:ring-1 aria-[current=page]:ring-inset aria-[current=page]:ring-semantic-v2-border-light",
  "aria-[current=page]:hover:bg-semantic-v2-elevated-default",
  "[&[aria-current=page]_[data-slot=icon]]:text-semantic-v2-text-title",
].join(" ");

const subtleSelected = [
  "bg-semantic-v2-fill-default font-medium text-semantic-v2-text-title",
  "hover:bg-semantic-v2-fill-medium hover:text-semantic-v2-text-title",
  "[&_[data-slot=icon]]:text-semantic-v2-text-title",
].join(" ");

const subtleAriaCurrent = [
  "aria-[current=page]:bg-semantic-v2-fill-default aria-[current=page]:font-medium aria-[current=page]:text-semantic-v2-text-title",
  "aria-[current=page]:hover:bg-semantic-v2-fill-medium",
  "[&[aria-current=page]_[data-slot=icon]]:text-semantic-v2-text-title",
].join(" ");

const accentSelected = [
  "bg-semantic-v2-fill-weak font-medium text-semantic-v2-text-title",
  "hover:bg-semantic-v2-fill-default hover:text-semantic-v2-text-title",
  "before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-semantic-v2-accent-default",
  "[&_[data-slot=icon]]:text-semantic-v2-accent-default",
].join(" ");

const accentAriaCurrent = [
  "aria-[current=page]:bg-semantic-v2-fill-weak aria-[current=page]:font-medium aria-[current=page]:text-semantic-v2-text-title",
  "aria-[current=page]:before:absolute aria-[current=page]:before:inset-y-1.5 aria-[current=page]:before:left-0 aria-[current=page]:before:w-0.5 aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-semantic-v2-accent-default",
  "[&[aria-current=page]_[data-slot=icon]]:text-semantic-v2-accent-default",
].join(" ");

export const sidebarItemRecipe = defineRecipe({
  slots: {
    root: [
      "group/item relative flex w-full cursor-pointer items-center gap-2 text-left font-body",
      "transition-[background-color,color,box-shadow] duration-fast ease-snappy motion-reduce:transition-none",
      "[font-feature-settings:'salt'_1,'liga'_0]",
      focusRing,
    ].join(" "),
    icon: "flex shrink-0 items-center justify-center text-semantic-v2-text-helper transition-colors duration-fast group-hover/item:text-semantic-v2-text-subtitle [&_svg]:size-icon-sm",
    label: "min-w-0 flex-1 truncate",
    badge: "shrink-0",
    dot: "size-1.5 shrink-0 rounded-full bg-semantic-v2-status-danger-default",
  },
  variants: {
    variant: {
      elevated: {
        root: `hover:bg-semantic-v2-fill-weak hover:text-semantic-v2-text-title active:bg-semantic-v2-fill-default ${elevatedAriaCurrent}`,
      },
      subtle: {
        root: `hover:bg-semantic-v2-fill-weak hover:text-semantic-v2-text-title active:bg-semantic-v2-fill-medium ${subtleAriaCurrent}`,
      },
      accent: {
        root: `hover:bg-semantic-v2-fill-weak hover:text-semantic-v2-text-title active:bg-semantic-v2-fill-default ${accentAriaCurrent}`,
      },
    },
    depth: {
      "1": {
        root: "h-control-md rounded-fish-lg px-2.5 text-body-xs text-semantic-v2-text-subtitle [[data-fish-density=compact]_&]:h-control-sm [[data-fish-density=compact]_&]:px-2",
        icon: "size-5",
      },
      "2": {
        root: "h-control-sm rounded-fish-md px-2 text-body-xs text-semantic-v2-text-subtitle",
        icon: "size-4",
      },
      "3": {
        root: "h-[30px] rounded-fish-sm px-2 text-body-micro text-semantic-v2-text-description",
        icon: "size-4 [&_svg]:size-3.5",
      },
    },
    active: {
      false: {},
      true: {},
    },
    disabled: {
      false: {},
      true: {
        root: "pointer-events-none text-semantic-v2-text-disabled opacity-60",
      },
    },
  },
  compoundVariants: [
    {
      variant: "elevated",
      active: true,
      class: { root: elevatedSelected },
    },
    {
      variant: "subtle",
      active: true,
      class: { root: subtleSelected },
    },
    {
      variant: "accent",
      active: true,
      class: { root: accentSelected },
    },
  ],
  defaultVariants: {
    variant: "elevated",
    depth: "1",
    active: false,
    disabled: false,
  },
});

type SidebarVariants = NonNullable<
  (typeof sidebarRecipe)["config"]["variants"]
>;
type SidebarItemVariants = NonNullable<
  (typeof sidebarItemRecipe)["config"]["variants"]
>;

export type SidebarSurface = keyof SidebarVariants["surface"];
export type SidebarSize = keyof SidebarVariants["size"];
export type SidebarItemVariant = keyof SidebarItemVariants["variant"];
export type SidebarItemDepth = 1 | 2 | 3 | "1" | "2" | "3";
export type SidebarSlot = (typeof sidebarRecipe.slots)[number];
export type SidebarGroupSlot = (typeof sidebarGroupRecipe.slots)[number];
export type SidebarSubgroupSlot = (typeof sidebarSubgroupRecipe.slots)[number];
export type SidebarItemSlot = (typeof sidebarItemRecipe.slots)[number];

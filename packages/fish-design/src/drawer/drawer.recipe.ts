import { modalClasses } from "../dialog/dialog.recipe";
import { defineRecipe } from "../system/recipe";

/**
 * Drawer recipe. The shell follows the design's `Dialog / Standard Drawer`
 * and `Drawer` component sets: an `elevated/default` floating panel with
 * 20px corners (`rounded-fish-2xl`), the Modal effect, no stroke, inset 8px
 * from the viewport edges; a 60px Header (16px horizontal and top padding,
 * 12px bottom padding, 16px item gap, 4px Title/Description gap, 32px Ghost
 * close), a caller-filled Context slot and a 68px Footer (16px horizontal
 * and bottom padding, 12px top padding, 8px action gap). `Size` (Small-480 /
 * Medium-720 / Max-1200) is the one variant property. `Drawer / Mobile` is
 * the bottom-sheet presentation: 16px top corners, a 52px Header with 12px
 * padding (8px below, 12px gap) painted in `elevated/default`, and a Footer
 * with 12px padding (8px above).
 */
const drawerSizeStyles = {
  "360": "",
  "480": "",
  "720": "",
  "1200": "",
  "1440": "",
} as const;

export const drawerRecipe = defineRecipe({
  slots: {
    content:
      "fixed z-modal flex flex-col bg-semantic-v2-elevated-default text-semantic-v2-text-body shadow-semantic-v2-modal",
    overlay: `fixed inset-0 z-backdrop ${modalClasses.overlay}`,
    header: "grid shrink-0 content-center text-left",
    title: modalClasses.title,
    description: modalClasses.description,
    close: "absolute",
    body: `relative min-h-0 flex-1 overflow-y-auto ${modalClasses.scrollbar}`,
    footer: "mt-auto flex shrink-0 flex-wrap items-center justify-end gap-2",
    indicator:
      "mx-auto mt-4 h-2 w-[100px] shrink-0 rounded-full bg-semantic-v2-fill-default",
  },
  variants: {
    presentation: {
      standard: {
        content:
          "rounded-fish-2xl transition ease-standard data-[state=open]:animate-in data-[state=closed]:animate-out duration-slow",
        overlay: modalClasses.overlayMotion,
        header: "min-h-[60px] gap-1 px-4 pb-3 pr-16 pt-4",
        close: "right-4 top-4",
        footer: "px-4 pb-4 pt-3",
      },
      mobile: {
        content: "inset-x-0 bottom-0 mt-24 h-auto rounded-t-fish-xl",
        header:
          "min-h-[52px] gap-1 rounded-t-fish-xl bg-semantic-v2-elevated-default px-3 pb-2 pr-14 pt-3",
        close: "right-3 top-3",
        footer: "px-3 pb-3 pt-2",
      },
    },
    // The design attaches the Standard drawer to the right edge; the other sides
    // are kept for the former Sheet callers.
    side: {
      right: "",
      left: "",
      top: "",
      bottom: "",
    },
    size: {
      ...drawerSizeStyles,
      xs: drawerSizeStyles["360"],
      sm: drawerSizeStyles["480"],
      md: drawerSizeStyles["720"],
      lg: drawerSizeStyles["1200"],
      xl: drawerSizeStyles["1440"],
    },
    // `title` given: the shell owns Header, body scroller and Footer.
    shell: {
      true: "",
      false: "",
    },
    fullScreen: {
      true: "",
      false: "",
    },
  },
  compoundVariants: [
    {
      presentation: "standard",
      side: "right",
      class:
        "inset-y-2 right-2 h-[calc(100%-16px)] max-w-[calc(100%-16px)] data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right",
    },
    {
      presentation: "standard",
      side: "left",
      class:
        "inset-y-2 left-2 h-[calc(100%-16px)] max-w-[calc(100%-16px)] data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left",
    },
    {
      presentation: "standard",
      side: "top",
      class:
        "inset-x-2 top-2 max-w-[calc(100%-16px)] data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
    },
    {
      presentation: "standard",
      side: "bottom",
      class:
        "inset-x-2 bottom-2 max-w-[calc(100%-16px)] data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
    },
    {
      presentation: "standard",
      side: ["left", "right"],
      size: ["360", "xs"],
      class: "w-panel-xs",
    },
    {
      presentation: "standard",
      side: ["left", "right"],
      size: ["480", "sm"],
      class: "w-panel-sm",
    },
    {
      presentation: "standard",
      side: ["left", "right"],
      size: ["720", "md"],
      class: "w-panel-md",
    },
    {
      presentation: "standard",
      side: ["left", "right"],
      size: ["1200", "lg"],
      class: "w-panel-lg",
    },
    {
      presentation: "standard",
      side: ["left", "right"],
      size: ["1440", "xl"],
      class: "w-panel-xl",
    },
    { presentation: "standard", shell: true, class: "overflow-hidden" },
    {
      presentation: "mobile",
      shell: true,
      class: {
        content:
          "isolate max-h-[80svh] overflow-hidden pb-[env(safe-area-inset-bottom)]",
        title: "truncate",
      },
    },
    {
      presentation: "mobile",
      fullScreen: true,
      class: {
        content:
          "h-[100svh] max-h-[100svh] rounded-none pt-[env(safe-area-inset-top)]",
        header: "rounded-none",
      },
    },
  ],
  responsive: ["size"],
  defaultVariants: {
    presentation: "standard",
    side: "right",
    size: "480",
    shell: false,
    fullScreen: false,
  },
});

type DrawerVariants = NonNullable<(typeof drawerRecipe)["config"]["variants"]>;
export type DrawerSlot = (typeof drawerRecipe.slots)[number];
export type DrawerPresentation = keyof DrawerVariants["presentation"];
export type DrawerSide = keyof DrawerVariants["side"];
export type DrawerSize = keyof DrawerVariants["size"];

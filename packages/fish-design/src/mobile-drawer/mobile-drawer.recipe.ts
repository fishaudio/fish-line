import { modalClasses } from "../dialog/dialog.recipe";
import { defineRecipe } from "../system/recipe";

/**
 * Mobile Drawer recipe. The shell follows the design's `Drawer / Mobile`
 * component: a full-width `elevated/default` bottom sheet with the Modal
 * effect, 16px top corners, no stroke and no shell padding; a 52px Header
 * row (12px padding, 8px below, 12px gap) painted in `elevated/default` that
 * holds the growing Title Context (Head/Heading 4, hidden Description/14
 * Regular, no gap) and the 32px Ghost close; a caller-filled Context slot
 * that scrolls; and a Footer (12px padding, 8px above, 8px action gap). The
 * component has no Size, Type or State property; `fullScreen` is the
 * implementation's whole-viewport mode. Every colour resolves to a
 * semantic-v2 token.
 */
export const mobileDrawerRecipe = defineRecipe({
  slots: {
    content: [
      "fixed inset-x-0 bottom-0 z-floating isolate flex h-auto max-h-[80svh] flex-col overflow-hidden rounded-t-fish-xl pb-[env(safe-area-inset-bottom)] outline-none",
      "bg-semantic-v2-elevated-default text-semantic-v2-text-body shadow-semantic-v2-modal",
    ].join(" "),
    overlay: `fixed inset-0 z-floating ${modalClasses.overlay}`,
    header:
      "flex min-h-[52px] shrink-0 items-center gap-3 rounded-t-fish-xl bg-semantic-v2-elevated-default px-3 pb-2 pt-3",
    titleContext: "flex min-w-0 flex-1 flex-col",
    title: `truncate ${modalClasses.title}`,
    description: modalClasses.description,
    close: "shrink-0",
    body: `relative min-h-0 flex-1 overflow-y-auto ${modalClasses.scrollbar}`,
    footer:
      "mt-auto flex shrink-0 flex-wrap items-center justify-end gap-2 px-3 pb-3 pt-2",
  },
  variants: {
    fullScreen: {
      true: {
        content:
          "h-[100svh] max-h-[100svh] rounded-none pt-[env(safe-area-inset-top)]",
        header: "rounded-none",
      },
      false: "",
    },
  },
  defaultVariants: { fullScreen: false },
});

export type MobileDrawerSlot = (typeof mobileDrawerRecipe.slots)[number];

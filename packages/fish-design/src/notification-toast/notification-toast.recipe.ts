import { defineRecipe } from "../system/recipe";

/**
 * Notification Toast recipe. The card is the design's `Notification Toast`:
 * a 12px-padded, 20px-radius surface around a `message` row of indicator,
 * message column, optional right slot and close button. The tone names are
 * the `variant` property of the nested `.notification-indicator` set; every
 * colour resolves to a semantic-v2 token.
 *
 * `layout` is a host extension, not a design property: `nested` is the card's
 * own DOM (root > row > parts); `flat` is Sonner's sibling DOM for native
 * toasts (`li > [data-icon], [data-content], [data-button], [data-close-button]`),
 * where the row cannot exist and the root lays the parts out on a grid.
 * `toaster` styles the Sonner host: per-toast centring, phone width and
 * offset, collapsed rear cards, and the few Sonner rules that are not
 * `:where()`-scoped and would otherwise out-rank the Button utilities on the
 * native close and action buttons.
 */
export const notificationToastRecipe = defineRecipe({
  slots: {
    root: [
      "pointer-events-auto box-border flex w-max max-w-[calc(100vw-32px)] items-center gap-4",
      "rounded-fish-2xl bg-semantic-v2-elevated-strong p-3 shadow-semantic-v2-popover ring-[0.5px] ring-inset ring-semantic-v2-border-light",
      "font-body text-body-xs font-medium text-semantic-v2-text-body",
    ].join(" "),
    row: "flex min-w-0 max-w-full items-start gap-1",
    indicator:
      "relative inline-flex size-8 shrink-0 items-center justify-center",
    indicatorBackground: "absolute inset-px rounded-full",
    indicatorIcon: "relative m-0 size-5",
    content: "flex min-w-12 max-w-[316px] flex-col items-start gap-3 px-2",
    message:
      '!m-0 flex min-h-8 w-fit min-w-8 max-w-[min(300px,100%)] items-center font-body text-body-xs font-medium text-semantic-v2-text-body [font-feature-settings:"liga"_0] [line-break:strict] [overflow-wrap:anywhere]',
    slot: "max-w-[300px] font-description text-body-xs font-normal text-semantic-v2-text-description [line-break:strict] [overflow-wrap:anywhere]",
    actions: "flex w-full flex-wrap items-center gap-2",
    action: "",
    close: "shrink-0",
    toaster: [
      "m-0 list-none p-0 [&_[data-sonner-toast]]:m-0",
      // Cards hug their content, so each toast is centred (or right-anchored) itself.
      "[&[data-x-position=center]_[data-sonner-toast]]:left-1/2 [&[data-x-position=center]_[data-sonner-toast]]:right-auto [&[data-x-position=center]_[data-sonner-toast]]:mx-0 [&[data-x-position=center]_[data-sonner-toast]]:[translate:-50%_0]",
      "[&[data-x-position=right]_[data-sonner-toast]]:right-0",
      // Phones: 16px side gutters, and a page may lift the stack above its composer.
      "max-[600px]:w-[calc(100vw-32px)]",
      "max-[767px]:data-[y-position=bottom]:bottom-[var(--fish-toast-mobile-bottom,var(--mobile-offset-bottom))]",
      // Collapsed rear cards take the front card's measured width and hide their content.
      "[&_[data-sonner-toast][data-expanded=false][data-front=false]]:w-[var(--fish-toast-front-width,var(--width))] [&_[data-sonner-toast][data-expanded=false][data-front=false]]:overflow-hidden [&_[data-sonner-toast][data-expanded=false][data-front=false]>*]:opacity-0",
      "[&_[data-sonner-toast]>*]:transition-opacity [&_[data-sonner-toast]>*]:duration-slow motion-reduce:[&_[data-sonner-toast]>*]:transition-none",
      // Sonner's close-button surface and first-button margin are plain attribute selectors; the native buttons keep Button's Ghost / Secondary families.
      "[&_[data-sonner-toast]_[data-close-button]]:bg-transparent [&_[data-sonner-toast]_[data-close-button]:active]:bg-semantic-v2-action-tertiary-background-pressed",
      "[&_[data-sonner-toast]:hover_[data-close-button]:hover]:border-transparent [&_[data-sonner-toast]:hover_[data-close-button]:hover]:bg-semantic-v2-action-tertiary-background-hover",
      "[&_[data-sonner-toast]_[data-button]]:mx-2",
    ].join(" "),
  },
  variants: {
    variant: {
      success: {
        indicator: "text-semantic-v2-status-success-default",
        indicatorBackground: "bg-semantic-v2-status-success-background",
      },
      warning: {
        indicator: "text-semantic-v2-status-warning-default",
        indicatorBackground: "bg-semantic-v2-status-warning-background",
      },
      info: {
        indicator: "text-semantic-v2-status-info-default",
        indicatorBackground: "bg-semantic-v2-status-info-background",
      },
      error: {
        indicator: "text-semantic-v2-status-danger-default",
        indicatorBackground: "bg-semantic-v2-status-danger-background",
      },
    },
    slotPlacement: {
      bottom: { slot: "w-full min-w-0" },
      right: { slot: "flex min-h-8 min-w-min items-center" },
    },
    hasBottomSlot: {
      true: {
        content: "gap-2",
        message: "min-h-0 pt-1.5",
      },
      false: "",
    },
    layout: {
      nested: "",
      flat: {
        root: "[&:has(>[data-content])]:grid [&:has(>[data-content])]:grid-cols-[auto_minmax(0,1fr)_auto] [&:has(>[data-content])]:items-start [&:has(>[data-content])]:gap-0 [&:has(>[data-content])]:gap-y-2 [&:has(>[data-button])_[data-title]]:min-h-0 [&:has(>[data-button])_[data-title]]:pt-1.5 [&:has([data-description])_[data-title]]:min-h-0 [&:has([data-description])_[data-title]]:pt-1.5",
        indicator: "col-start-1 row-start-1 m-0 me-1",
        content: "col-start-2 row-start-1 gap-2",
        close: "static col-start-3 row-start-1 ms-1 transform-none",
        action: "col-start-2 justify-self-start",
      },
    },
  },
  defaultVariants: {
    slotPlacement: "bottom",
    hasBottomSlot: false,
    layout: "nested",
  },
});

type NotificationToastVariants = NonNullable<
  (typeof notificationToastRecipe)["config"]["variants"]
>;
export type NotificationToastSlot =
  (typeof notificationToastRecipe.slots)[number];
export type NotificationToastRecipeVariant =
  keyof NotificationToastVariants["variant"];
export type NotificationToastSlotPlacement =
  keyof NotificationToastVariants["slotPlacement"];

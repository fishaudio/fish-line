import { defineRecipe } from "../system/recipe";

/**
 * Modal recipes. The shell follows the design's `Modal / Standard` component
 * set: an `elevated/default` surface with a 0.5px inside `border/border`
 * stroke, 16px radius and the two-layer Modal effect; a 52px Header (16px
 * padding, 4px below, 16px gap, 32px Ghost close), a caller-filled Context
 * slot and a Footer (16px padding, 4px above, 8px action gap). `Size`
 * (Small-480 / Medium-720 / Max-1200) is the one variant property.
 * `Modal / Confirm` is the same shell with an 8px Header gap, a 16/24 Lato
 * body and a 16px Footer top padding. Every colour resolves to a semantic-v2
 * token. The inside stroke is an inset ring so the shell is exactly as large
 * as its padded parts.
 */

/** Named class groups: the recipes compose them, `modalAppearance` aliases them. */
export const modalClasses = {
  /** Page backdrop: `utility/overlay` with a 2px blur. */
  overlay: "bg-semantic-v2-utility-overlay backdrop-blur-[2px]",
  /** Shell surface: `elevated/default`, Modal effect, 0.5px inside `border/border` drawn as an inset ring. */
  surface:
    "border-0 bg-semantic-v2-elevated-default text-semantic-v2-text-body shadow-semantic-v2-modal ring-[0.5px] ring-inset ring-semantic-v2-border-default",
  dialogRadius: "rounded-fish-xl",
  drawerRadius: "rounded-t-fish-xl",
  /** Head/Heading 4: Onest Medium 18/26, zero tracking, `text/title`. */
  title: "font-heading text-head-4 tracking-normal text-semantic-v2-text-title",
  /** Description/14 Regular in `text/description`. */
  description:
    "font-description text-body-xs font-normal text-semantic-v2-text-description",
  /** The body scroller's 4px `fill/default` thumb. */
  scrollbar:
    "[scrollbar-color:var(--fish-v2-fill-default)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb:hover]:bg-semantic-v2-fill-default [&::-webkit-scrollbar-thumb]:bg-semantic-v2-fill-default [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar]:w-1",
  overlayMotion:
    "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
  /** Fade and zoom around the centring translate. */
  surfaceMotion:
    "duration-normal data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%]",
} as const;

/** The composable Radix grid: 480px maximum, 16px padding, 4px row gap, whole-surface scrolling. */
export const dialogRecipe = defineRecipe({
  slots: {
    content: [
      "fixed left-[50%] top-[50%] z-modal grid max-h-[90dvh] w-[calc(100%-32px)] max-w-panel-sm translate-x-[-50%] translate-y-[-50%] gap-1 overflow-y-auto p-4",
      modalClasses.surfaceMotion,
      modalClasses.surface,
      modalClasses.dialogRadius,
    ].join(" "),
    overlay: `fixed inset-0 z-backdrop ${modalClasses.overlayMotion} ${modalClasses.overlay}`,
    header: "flex min-h-8 flex-col justify-center gap-0.5 pr-12 text-left",
    footer: "flex flex-row flex-wrap justify-end gap-2",
    title: modalClasses.title,
    description: modalClasses.description,
    close: "absolute right-4 top-4",
  },
});

const standardModalSizeStyles = {
  "360": "",
  "480": "",
  "720": "",
  "1200": "",
  "1440": "",
} as const;

export const standardModalRecipe = defineRecipe({
  slots: {
    root: `flex flex-col ${modalClasses.surface}`,
    overlay: `fixed inset-0 z-backdrop ${modalClasses.overlayMotion} ${modalClasses.overlay}`,
    indicator:
      "mx-auto mt-4 h-2 w-[100px] rounded-full bg-semantic-v2-fill-default",
    background: "absolute inset-0 z-0",
    backgroundImage: "absolute inset-0 h-full w-full object-cover",
    header: "relative z-raised flex shrink-0 items-start gap-4 px-4 pt-4",
    headerContent:
      "flex min-h-8 min-w-0 flex-1 flex-col justify-center gap-0.5 break-words",
    close: "",
    description: "sr-only",
    body: "relative min-h-0 flex-1 overflow-y-auto",
    footer:
      "relative z-raised flex shrink-0 flex-wrap justify-end gap-2 px-4 pb-4 pt-1",
    // The auth sheet's regions; their geometry lives in standard-modal-auth.css.
    authScroll: "standard-auth-mobile-scroll iv-prompt-scrollbar",
    authClose: "standard-auth-mobile-close",
    authBrand: "standard-auth-mobile-brand",
    authMedia: "standard-auth-mobile-media",
    authHeading: "standard-auth-mobile-heading",
    authBody: "standard-auth-mobile-body",
  },
  variants: {
    presentation: {
      dialog: {
        root: `fixed left-[50%] top-[50%] z-modal max-h-[90vh] max-w-[90vw] -translate-x-[50%] -translate-y-[50%] overflow-hidden ${modalClasses.dialogRadius} ${modalClasses.surfaceMotion}`,
        header: "pb-1",
      },
      drawer: {
        root: `fixed inset-x-0 bottom-0 z-modal mt-24 h-auto overflow-clip ${modalClasses.drawerRadius}`,
        header: "pb-2",
      },
    },
    size: {
      ...standardModalSizeStyles,
      xs: standardModalSizeStyles["360"],
      sm: standardModalSizeStyles["480"],
      md: standardModalSizeStyles["720"],
      lg: standardModalSizeStyles["1200"],
      xl: standardModalSizeStyles["1440"],
    },
    appearance: {
      standard: "",
      campaign: "",
      auth: "",
    },
    cornerRadius: {
      standard: "",
      large: "",
    },
    scrollbar: {
      default: { body: modalClasses.scrollbar },
      prompt: { body: "iv-prompt-scrollbar" },
    },
    headerAlignment: {
      start: { header: "justify-between", headerContent: "text-start" },
      center: {
        header: "justify-center",
        headerContent: "items-center px-8 text-center",
      },
    },
    // Without a title context the close action sits alone at the end.
    titled: {
      true: "",
      false: { header: "justify-end" },
    },
    // Inside a `container` the clamp is the container, not the viewport.
    contained: {
      true: { root: "max-h-[90%] max-w-[90%]" },
      false: "",
    },
    hidden: {
      true: { root: "invisible" },
      false: "",
    },
    focusable: {
      true: { root: "outline-none" },
      false: "",
    },
    // `animateSize`: width and height follow the content between steps.
    animated: {
      true: {
        root: "transition-[width,height] duration-slow ease-in-out motion-reduce:transition-none",
      },
      false: "",
    },
  },
  compoundVariants: [
    { presentation: "dialog", size: ["360", "xs"], class: "w-panel-xs" },
    { presentation: "dialog", size: ["480", "sm"], class: "w-panel-sm" },
    { presentation: "dialog", size: ["720", "md"], class: "w-panel-md" },
    { presentation: "dialog", size: ["1200", "lg"], class: "w-panel-lg" },
    { presentation: "dialog", size: ["1440", "xl"], class: "w-panel-xl" },
    {
      presentation: "dialog",
      cornerRadius: "large",
      class: "rounded-fish-3xl",
    },
    {
      presentation: "drawer",
      cornerRadius: "large",
      class: "rounded-t-fish-3xl",
    },
    // Campaign artwork paints its own surface; a centred dialog often sits on
    // a half pixel, and a surface under edge-to-edge artwork shows through its
    // anti-aliased edge as a light hairline.
    {
      presentation: "dialog",
      appearance: "campaign",
      class: "overflow-visible rounded-fish-3xl bg-transparent ring-0",
    },
    {
      presentation: "drawer",
      appearance: "campaign",
      class: "rounded-t-fish-3xl ring-0",
    },
    {
      presentation: "dialog",
      appearance: "auth",
      class: {
        root: "overflow-y-auto rounded-fish-4xl",
        header: "absolute end-5 start-[calc(50%+4px)] top-5 gap-0 p-0",
        headerContent: "min-h-0 gap-0",
        body: "flex-none overflow-visible",
      },
    },
    {
      presentation: "dialog",
      appearance: "auth",
      scrollbar: "prompt",
      class: "iv-prompt-scrollbar",
    },
    {
      presentation: "drawer",
      appearance: "auth",
      class:
        "standard-auth-mobile mt-0 overflow-hidden rounded-t-fish-4xl outline-none",
    },
    {
      headerAlignment: "center",
      appearance: ["standard", "campaign"],
      class: { close: "absolute right-4 top-4" },
    },
  ],
  responsive: ["size"],
  defaultVariants: {
    presentation: "dialog",
    size: "480",
    appearance: "standard",
    cornerRadius: "standard",
    scrollbar: "default",
    headerAlignment: "start",
    titled: true,
    contained: false,
    hidden: false,
    focusable: false,
    animated: false,
  },
});

/** ConfirmModal's own parts inside the StandardModal shell; `Modal / Confirm` binds the body to Description/16 Regular in `text/body`. */
export const confirmModalRecipe = defineRecipe({
  slots: {
    confirmContent: "flex flex-col",
    confirmSection: "space-y-4 px-4",
    confirmDescription:
      "font-description text-body-md font-normal text-semantic-v2-text-body",
    footerLead: "basis-full",
    confirmLabel: "grid place-items-center",
    confirmLabelText: "col-start-1 row-start-1",
    spinner: "col-start-1 row-start-1 size-4 animate-spin",
  },
  variants: {
    loading: {
      true: { confirmLabelText: "opacity-0" },
      false: "",
    },
  },
  defaultVariants: { loading: false },
});

type StandardModalVariants = NonNullable<
  (typeof standardModalRecipe)["config"]["variants"]
>;
export type DialogSlot = (typeof dialogRecipe.slots)[number];
export type StandardModalSlot = (typeof standardModalRecipe.slots)[number];
export type ConfirmModalSlot = (typeof confirmModalRecipe.slots)[number];
export type StandardModalSize = keyof StandardModalVariants["size"];
export type StandardModalAppearance = keyof StandardModalVariants["appearance"];
export type StandardModalCornerRadius =
  keyof StandardModalVariants["cornerRadius"];
export type StandardModalScrollbar = keyof StandardModalVariants["scrollbar"];
export type StandardModalHeaderAlignment =
  keyof StandardModalVariants["headerAlignment"];

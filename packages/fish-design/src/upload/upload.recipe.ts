import { defineRecipe } from "../system/recipe";

/**
 * Upload recipe. `variant` names the design's set: `Upload / Dragger`, a
 * full-width dashed surface with 16px padding, a 12px gap, the 60×48
 * `.file_icon` drawing, a Head 5 title over Description/14 Medium copy and
 * the `button group` slot; and `Upload / Small`, a 100px tile with a 4px
 * gap, a 24px glyph over Description/14 Regular. The design's `State` axis
 * is hover (a pseudo class), `disabled` (Dragger), `loading` and `uploaded`
 * (Small); `dragging` is the hover treatment while files are over the
 * surface. Neither set has a Size property, so there is no size variant.
 * The 1px dashed stroke is an inset outline, which keeps the design's box
 * (a CSS border would add 2px to the hugging Dragger) and, unlike a
 * box-shadow ring, can be dashed. Every colour resolves to a semantic-v2
 * token.
 */
export const uploadRecipe = defineRecipe({
  slots: {
    root: [
      "relative flex flex-col items-center justify-center text-center",
      "cursor-pointer outline outline-1 -outline-offset-1 outline-dashed transition-colors duration-fast",
      "has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-semantic-v2-border-inputFocus has-[input:focus-visible]:ring-offset-2 has-[input:focus-visible]:ring-offset-semantic-v2-elevated-default",
    ].join(" "),
    input: "sr-only",
    icon: "flex shrink-0 items-center justify-center",
    spinner: "size-6 animate-spin motion-reduce:animate-none",
    text: "flex w-full min-w-0 flex-col items-center break-words",
    title: "",
    description: "",
    actions:
      "flex flex-wrap items-center justify-center gap-2 [&_:disabled]:pointer-events-auto",
    preview: "absolute inset-0",
    remove: "absolute end-1 top-1 backdrop-blur-[4px]",
    uploaded: "flex w-full flex-col gap-2",
  },
  variants: {
    variant: {
      dragger: {
        root: "w-full gap-3 rounded-fish-xl bg-semantic-v2-fill-weak p-4 outline-semantic-v2-border-default hover:bg-semantic-v2-fill-default hover:outline-semantic-v2-action-primary-background-default",
        icon: "h-12 w-[60px] text-semantic-v2-text-helper",
        text: "gap-1",
        title:
          "font-heading text-body-md font-medium text-semantic-v2-text-title",
        description:
          "font-description text-body-xs font-bold text-semantic-v2-text-description",
      },
      small: {
        root: "size-[100px] shrink-0 gap-1 rounded-fish-xl bg-semantic-v2-fill-weak outline-semantic-v2-border-default hover:bg-semantic-v2-fill-default hover:outline-semantic-v2-action-primary-background-default",
        icon: "size-6 text-semantic-v2-text-title",
        text: "gap-0",
        title:
          "font-description text-body-xs font-normal text-semantic-v2-text-title",
        description:
          "font-description text-body-micro font-normal text-semantic-v2-text-description",
      },
    },
    dragging: {
      true: "bg-semantic-v2-fill-default outline-semantic-v2-action-primary-background-default",
      false: "",
    },
    loading: {
      true: "cursor-progress bg-semantic-v2-fill-default outline-semantic-v2-action-primary-background-default",
      false: "",
    },
    disabled: {
      true: {
        root: "cursor-not-allowed bg-semantic-v2-fill-weak outline-semantic-v2-border-default hover:bg-semantic-v2-fill-weak hover:outline-semantic-v2-border-default",
        icon: "opacity-50",
        title: "text-semantic-v2-text-disabled",
        description: "text-semantic-v2-text-disabled",
      },
      false: "",
    },
    uploaded: {
      true: "gap-2 overflow-hidden rounded-fish-lg bg-transparent p-0 outline-0 hover:bg-transparent",
      false: "",
    },
  },
  defaultVariants: {
    variant: "dragger",
    dragging: false,
    loading: false,
    disabled: false,
    uploaded: false,
  },
});

type UploadVariants = NonNullable<(typeof uploadRecipe)["config"]["variants"]>;
export type UploadSlot = (typeof uploadRecipe.slots)[number];
export type UploadRecipeVariant = keyof UploadVariants["variant"];

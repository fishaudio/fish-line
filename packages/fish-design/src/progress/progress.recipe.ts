import { defineRecipe } from "../system/recipe";

/**
 * Progress recipe. The design has no Progress master: the bar is the
 * Slider's bar (the `bar` and `select` layers of the `Slider` set) without
 * the handle, so both components share the track and fill tokens. Every
 * colour resolves to a semantic-v2 token. The 0.5px stroke is a ring, not a
 * layout border, so the indicator keeps the bar's full height.
 */
export const progressRecipe = defineRecipe({
  slots: {
    root: [
      "relative h-1 w-full overflow-hidden rounded-full",
      "bg-semantic-v2-fill-default ring-[0.5px] ring-semantic-v2-border-light",
    ].join(" "),
    indicator: "h-full w-full bg-semantic-v2-action-primary-background-default",
  },
});

export type ProgressSlot = (typeof progressRecipe.slots)[number];

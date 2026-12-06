import { defineRecipe } from "../system/recipe";

/**
 * Slider recipe. The variant name is the design's component-set property
 * `Text` of `Slider`: `basic` (the bar alone), `text` (two end labels under
 * the bar) and `input` (a 32px Input beside the bar). Orientation, disabled
 * and focus are Radix `data-*` states. Every colour of the bar, range and
 * handle resolves to a semantic-v2 token.
 */
export const sliderRecipe = defineRecipe({
  slots: {
    root: [
      "group relative flex min-w-0 w-full flex-col justify-center gap-2",
      "data-[orientation=vertical]:h-full data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-row data-[orientation=vertical]:justify-start",
      "data-[disabled]:cursor-not-allowed",
    ].join(" "),
    control: [
      "relative flex w-full touch-none select-none items-center",
      // A 16px hit area around the 4px bar without growing the painted box.
      "before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']",
      "data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1 data-[orientation=vertical]:flex-col",
      "data-[orientation=vertical]:before:inset-x-auto data-[orientation=vertical]:before:-inset-x-1.5 data-[orientation=vertical]:before:inset-y-0",
      "data-[disabled]:pointer-events-none",
    ].join(" "),
    track: [
      "h-1 w-full grow rounded-full",
      "border-hairline border-semantic-v2-border-light bg-semantic-v2-fill-default",
      "data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1",
    ].join(" "),
    // Over the bar, not inside it: the range covers the bar's whole box
    // whatever width the browser lays the hairline out at.
    clip: "pointer-events-none absolute inset-0 overflow-hidden rounded-full",
    range: [
      // Runs to the handle's outer edge so the fill stays tucked under the 16px circular thumb across 0%–100%.
      "absolute inset-y-0 h-full rounded-full bg-semantic-v2-action-primary-background-default",
      "transition-colors duration-fast ease-enter motion-reduce:transition-none",
      "data-[orientation=vertical]:inset-x-0 data-[orientation=vertical]:inset-y-auto data-[orientation=vertical]:h-auto data-[orientation=vertical]:w-full",
      "data-[disabled]:bg-semantic-v2-action-primary-background-disabled",
    ].join(" "),
    thumb: [
      "block size-4 rounded-full border-2 border-semantic-v2-action-primary-background-default bg-semantic-v2-elevated-default",
      "transition-colors duration-fast ease-enter motion-reduce:transition-none",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus focus-visible:ring-offset-2 focus-visible:ring-offset-semantic-v2-elevated-default",
      "data-[pointer-focus]:focus-visible:ring-0 data-[pointer-focus]:focus-visible:ring-offset-0",
      "data-[disabled]:border-semantic-v2-action-primary-background-disabled",
    ].join(" "),
    thumbGrip:
      "pointer-events-none size-4 shrink-0 text-semantic-v2-border-default group-data-[disabled]:text-semantic-v2-border-light",
    capsuleLabel: [
      "pointer-events-none absolute start-3 top-1/2 z-raised -translate-y-1/2 select-none truncate",
      "font-body text-label-md text-semantic-v2-text-title group-data-[disabled]:text-semantic-v2-text-disabled",
    ].join(" "),
    capsuleValue: [
      "pointer-events-none absolute end-3 top-1/2 z-raised -translate-y-1/2 select-none whitespace-nowrap tabular-nums",
      "font-body text-label-md text-semantic-v2-text-title group-data-[disabled]:text-semantic-v2-text-disabled",
    ].join(" "),
    labels: [
      "absolute inset-x-0 top-[calc(50%+6px)] flex justify-between gap-2",
      "font-description text-body-micro font-normal text-semantic-v2-text-description",
    ].join(" "),
    label: "min-w-0",
    input: "w-20 shrink-0",
    tooltip: [
      "pointer-events-none fixed z-popup -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap tabular-nums",
      "rounded-fish-md bg-semantic-v2-elevated-strong px-2 py-1 font-description text-body-micro font-normal text-semantic-v2-text-body",
      "shadow-semantic-v2-popover ring-[0.5px] ring-inset ring-semantic-v2-border-light",
      "duration-fast animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none",
    ].join(" "),
  },
  variants: {
    variant: {
      default: {},
      // The design's `Variant=Slider` capsule fader: 40px pill shell in fill/weak with 0.5px border-light inset ring,
      // fill/default range pill, inline Onest 14/500 label + value, and 36px elevated/default thumb with 3 border/border grip lines.
      capsule: {
        root: [
          "isolate h-control-lg flex-row items-center gap-0 overflow-hidden rounded-full",
          "bg-semantic-v2-fill-weak ring-[0.5px] ring-inset ring-semantic-v2-border-light",
        ].join(" "),
        control:
          "mx-0.5 h-full w-auto flex-1 before:-inset-x-0.5 before:inset-y-0",
        track: "h-full border-0 bg-transparent",
        clip: "-inset-x-0.5 inset-y-0",
        range: [
          "inset-y-0 start-0 rounded-full bg-semantic-v2-fill-default",
          "data-[disabled]:bg-semantic-v2-fill-weak",
        ].join(" "),
        thumb: [
          "relative z-floating flex size-9 items-center justify-center border-0 bg-semantic-v2-elevated-default shadow-semantic-v2-default",
          "focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-semantic-v2-border-inputFocus",
          "data-[pointer-focus]:focus-visible:outline-none",
        ].join(" "),
      },
    },
    text: {
      basic: {},
      // The design hugs the bar and hangs the labels 4px below it; the margin reserves their 20px.
      text: { root: "mb-5" },
      input: {
        root: "flex-row items-center justify-start",
        control: "w-auto flex-1",
      },
    },
  },
  defaultVariants: {
    variant: "default",
    text: "basic",
  },
});

type SliderVariants = NonNullable<(typeof sliderRecipe)["config"]["variants"]>;
export type SliderSlot = (typeof sliderRecipe.slots)[number];
export type SliderVariant = keyof SliderVariants["variant"];
export type SliderText = keyof SliderVariants["text"];

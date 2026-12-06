import { defineRecipe } from "../system/recipe";

/**
 * Select recipe. The trigger (root slot) follows the design's component-set
 * properties of `Select`: `Size` (size), `Full radius` (pill), `Borderless`
 * (borderless); `State` (Default / Hover / Focus / Error) is the interaction
 * state and `aria-invalid`, `Filled` is Radix `data-placeholder`. The menu
 * slots follow the related `Dropdown Select` master and its item set. Every
 * colour resolves to a semantic-v2 token.
 */

/** Named class groups: the recipe composes them, legacy exports alias them. */
export const selectClasses = {
  /** Bordered trigger surface: `elevated/medium` on `border/input`. */
  triggerSurface:
    "border-semantic-v2-border-input bg-semantic-v2-elevated-medium text-semantic-v2-text-body hover:border-semantic-v2-border-inputHover focus-visible:border-semantic-v2-border-inputFocus focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus/15 data-[state=open]:border-semantic-v2-border-inputFocus data-[placeholder]:text-semantic-v2-text-helper disabled:bg-semantic-v2-fill-weak disabled:text-semantic-v2-text-disabled disabled:data-[placeholder]:text-semantic-v2-text-disabled",
  /** Bordered error: a 1px `status/danger/error` border in every state. */
  triggerInvalid:
    "aria-[invalid=true]:border-semantic-v2-status-danger-default aria-[invalid=true]:hover:border-semantic-v2-status-danger-default aria-[invalid=true]:focus-visible:border-semantic-v2-status-danger-default aria-[invalid=true]:focus-visible:ring-semantic-v2-status-danger-default/15 aria-[invalid=true]:data-[state=open]:border-semantic-v2-status-danger-default",
  /** Borderless trigger: transparent at rest, `fill/weak` on hover, focus and open. */
  triggerBorderless:
    "border-transparent bg-transparent text-semantic-v2-text-body hover:border-transparent hover:bg-semantic-v2-fill-weak focus-visible:border-transparent focus-visible:bg-semantic-v2-fill-weak data-[state=open]:border-transparent data-[state=open]:bg-semantic-v2-fill-weak data-[placeholder]:text-semantic-v2-text-helper hover:data-[placeholder]:text-semantic-v2-text-description focus-visible:data-[placeholder]:text-semantic-v2-text-description data-[state=open]:data-[placeholder]:text-semantic-v2-text-description disabled:bg-transparent disabled:text-semantic-v2-text-disabled disabled:data-[placeholder]:text-semantic-v2-text-disabled",
  /** Borderless error: `status/danger/error-background`; keyboard focus looks like plain focus. */
  triggerBorderlessInvalid:
    "aria-[invalid=true]:bg-semantic-v2-status-danger-background aria-[invalid=true]:hover:bg-semantic-v2-status-danger-background aria-[invalid=true]:data-[state=open]:bg-semantic-v2-status-danger-background aria-[invalid=true]:focus-visible:bg-semantic-v2-fill-weak",
  /** Menu shell surface shared with the cmdk compositions. */
  contentSurface:
    "rounded-fish-xl border-hairline border-semantic-v2-border-light bg-semantic-v2-elevated-medium text-semantic-v2-text-title shadow-semantic-v2-popover",
  /** Single-line option row: 36px, 8px inset, 12px radius, Body/14 Regular. */
  optionRow:
    "flex h-9 w-full cursor-pointer select-none items-center gap-2 rounded-fish-lg px-2 font-body text-body-xs font-normal text-semantic-v2-text-title outline-none transition-colors",
  /** Radix item states: hover and checked fills, disabled text. */
  optionRowRadix:
    "hover:bg-semantic-v2-fill-weak data-[state=checked]:bg-semantic-v2-fill-weak data-[state=checked]:hover:bg-semantic-v2-fill-default data-[checked=true]:bg-semantic-v2-fill-weak data-[checked=true]:hover:bg-semantic-v2-fill-default data-[disabled]:pointer-events-none data-[disabled]:bg-transparent data-[disabled]:text-semantic-v2-text-disabled",
  /** cmdk item states: `aria-selected` is keyboard activity, `data-checked` the value. */
  optionRowCmdk:
    "data-[selected=true]:bg-semantic-v2-fill-weak data-[checked=true]:bg-semantic-v2-fill-weak data-[checked=true]:data-[selected=true]:bg-semantic-v2-fill-default",
  /** Keyboard highlight, applied by the content only after keyboard navigation. */
  keyboardNavContent:
    "[&[data-keyboard-nav=true]_[data-highlighted]]:bg-semantic-v2-fill-weak [&[data-keyboard-nav=true]_[data-state=checked][data-highlighted]]:bg-semantic-v2-fill-default",
  indicator: "ml-auto flex size-5 shrink-0 items-center justify-center",
  check: "size-4 text-current",
  label:
    "px-2 pb-0.5 pt-1.5 font-body text-body-micro font-medium text-semantic-v2-text-description",
  separator: "mx-2 my-0.5 h-px bg-semantic-v2-border-light",
} as const;

const selectSizeStyles = {
  "24": "h-control-xs gap-1 px-2 py-1 text-body-micro",
  "32": "h-control-sm gap-2 px-3 py-1.5 text-body-xs",
  "36": "h-control-md gap-2 px-3 py-1.5 text-body-xs",
  "40": "h-control-lg gap-2 px-3 py-2 text-body-xs",
  "48": "h-control-xl gap-2 px-4 py-3 text-body-md",
} as const;

export const selectRecipe = defineRecipe({
  slots: {
    root: [
      "flex w-full items-center justify-between border text-left font-body font-normal",
      "transition-colors focus:outline-none disabled:cursor-not-allowed",
      "[&>span]:block [&>span]:min-w-0 [&>span]:flex-1 [&>span]:truncate",
      "[&[data-state=open]>[data-slot=chevron]]:rotate-180 [&[aria-expanded=true]>[data-slot=chevron]]:rotate-180",
    ].join(" "),
    value: "block min-w-0 flex-1 truncate",
    chevron: "size-4 shrink-0 text-semantic-v2-text-helper",
    content: [
      "relative z-popup max-h-[360px] min-w-32 overflow-hidden",
      selectClasses.contentSurface,
      "data-[state=closed]:!pointer-events-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
      selectClasses.keyboardNavContent,
    ].join(" "),
    viewport:
      "iv-prompt-scrollbar p-1 [scrollbar-color:var(--fish-scrollbar-thumb)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[var(--fish-scrollbar-thumb)] [&::-webkit-scrollbar]:w-1",
    list: "flex flex-col gap-0.5",
    item: `${selectClasses.optionRow} ${selectClasses.optionRowRadix}`,
    indicator: selectClasses.indicator,
    check: selectClasses.check,
    label: selectClasses.label,
    separator: selectClasses.separator,
    scrollButton: "flex cursor-default items-center justify-center py-1",
    scrollIcon: "size-4 text-semantic-v2-text-helper",
    field: "flex flex-col gap-0",
    hint: "pt-1 font-description text-body-micro font-normal text-semantic-v2-text-description",
    error:
      "pt-1 font-description text-body-xs font-bold text-semantic-v2-status-danger-default",
  },
  variants: {
    size: {
      ...selectSizeStyles,
      xs: selectSizeStyles["24"],
      sm: selectSizeStyles["32"],
      md: selectSizeStyles["36"],
      lg: selectSizeStyles["40"],
      xl: selectSizeStyles["48"],
    },
    density: {
      default: {},
      compact: {
        content: "min-w-24 rounded-fish-lg",
        item: "h-control-xs gap-1 rounded-fish-md text-body-micro",
        indicator: "size-4",
        check: "size-3",
        scrollIcon: "size-3",
      },
    },
    pill: {
      true: "rounded-full",
      false: "",
    },
    borderless: {
      false: `${selectClasses.triggerSurface} ${selectClasses.triggerInvalid}`,
      true: `${selectClasses.triggerBorderless} ${selectClasses.triggerBorderlessInvalid}`,
    },
    position: {
      popper: {
        content:
          "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1",
        viewport:
          "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)]",
      },
      "item-aligned": "",
    },
    wrap: {
      true: { item: "h-auto min-h-9 py-2" },
      false: "",
    },
  },
  compoundVariants: [
    { pill: false, size: ["24", "32", "xs", "sm"], class: "rounded-fish-md" },
    {
      pill: false,
      size: ["36", "40", "48", "md", "lg", "xl"],
      class: "rounded-fish-lg",
    },
    { pill: false, size: ["48", "xl"], class: "px-3" },
    {
      density: "compact",
      wrap: true,
      class: { item: "h-auto min-h-6 py-1" },
    },
  ],
  responsive: ["size"],
  defaultVariants: {
    density: "default",
    size: "40",
    pill: true,
    borderless: false,
    position: "popper",
    wrap: false,
  },
});

type SelectVariants = NonNullable<(typeof selectRecipe)["config"]["variants"]>;
export type SelectSlot = (typeof selectRecipe.slots)[number];
export type SelectSize = keyof SelectVariants["size"];
export type SelectDensity = keyof SelectVariants["density"];
export type SelectShape = "pill" | "rounded";
export type SelectVariant = "default" | "borderless";

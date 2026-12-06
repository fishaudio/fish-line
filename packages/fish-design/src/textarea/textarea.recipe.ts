import { defineRecipe } from "../system/recipe";

/**
 * Textarea recipe. The design's `Textarea` component set has a single field
 * type with the states Default, Hover, Focus and Error and the filled axis
 * `Filled`; every colour resolves to a semantic-v2 token. Disabled is a
 * repository state extension, and so is `size`: `40` is the master (14/20,
 * 80px), `48` is the 16/24, 72px field beside 48px controls; `24`, `32` and
 * `36` keep the master's 80px and take the type of the controls they sit
 * beside.
 */
const textareaSizeStyles = {
  "24": "text-body-micro",
  "32": "text-body-xs",
  "36": "text-body-xs",
  "40": "text-body-xs",
  "48": "text-body-md",
} as const;

export const textareaRecipe = defineRecipe({
  slots: {
    root: [
      "iv-prompt-scrollbar flex min-h-14 w-full rounded-fish-lg border border-transparent px-3 py-2",
      "font-body font-normal",
      "focus:outline-none disabled:cursor-not-allowed",
      "transition-colors motion-reduce:transition-none",
      "[scrollbar-color:var(--fish-v2-fill-medium)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-semantic-v2-fill-medium [&::-webkit-scrollbar]:w-1",
    ].join(" "),
  },
  variants: {
    variant: {
      default:
        "border-semantic-v2-border-input bg-semantic-v2-elevated-medium text-semantic-v2-text-body placeholder:text-semantic-v2-text-helper hover:border-semantic-v2-border-inputHover focus:border-semantic-v2-border-inputFocus focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus/15 aria-[invalid=true]:border-semantic-v2-status-danger-default aria-[invalid=true]:focus-visible:ring-semantic-v2-status-danger-default/15 disabled:border-semantic-v2-border-light disabled:bg-semantic-v2-fill-weak disabled:text-semantic-v2-text-disabled disabled:placeholder:text-semantic-v2-text-disabled aria-[invalid=true]:disabled:border-semantic-v2-status-danger-disabled",
      borderless:
        "border-transparent bg-transparent text-semantic-v2-text-body placeholder:text-semantic-v2-text-helper hover:bg-semantic-v2-fill-weak hover:placeholder:text-semantic-v2-text-description focus:bg-semantic-v2-fill-weak aria-[invalid=true]:bg-semantic-v2-status-danger-background aria-[invalid=true]:focus:bg-semantic-v2-fill-weak disabled:bg-semantic-v2-fill-weak disabled:text-semantic-v2-text-disabled disabled:placeholder:text-semantic-v2-text-disabled",
    },
    size: {
      ...textareaSizeStyles,
      xs: textareaSizeStyles["24"],
      sm: textareaSizeStyles["32"],
      md: textareaSizeStyles["36"],
      lg: textareaSizeStyles["40"],
      xl: textareaSizeStyles["48"],
    },
    // The size's fixed field height; an explicit `rows` keeps native row-based sizing.
    height: {
      default: "",
      rows: "",
    },
  },
  compoundVariants: [
    {
      size: ["24", "32", "36", "40", "xs", "sm", "md", "lg"],
      height: "default",
      class: "h-20",
    },
    { size: ["48", "xl"], height: "default", class: "h-[72px]" },
  ],
  responsive: ["size"],
  defaultVariants: {
    variant: "default",
    size: "40",
    height: "default",
  },
});

type TextareaVariants = NonNullable<
  (typeof textareaRecipe)["config"]["variants"]
>;
export type TextareaSlot = (typeof textareaRecipe.slots)[number];
export type TextareaRecipeVariant = keyof TextareaVariants["variant"];
export type TextareaSize = keyof TextareaVariants["size"];

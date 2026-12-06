import { defineRecipe } from "../system/recipe";

/**
 * Avatar recipe. Size names follow the design system's Avatar sizes, the
 * `Size` property of its component set; `Rectangle` (rectangle) is the shape
 * and `Text` (text) is which Radix part shows: the picture (`image`) on the
 * `fill/default` surface, or the initials (`fallback`) on `accent/default`.
 * Every colour resolves to a semantic-v2 token. The rectangle radius follows
 * the design's picture layer per size band; the fallback typography uses the
 * Onest Medium steps of the type scale.
 */
const avatarSizeStyles = {
  "16": { root: "h-4 w-4", fallback: "text-body-micro" },
  "20": { root: "h-5 w-5", fallback: "text-body-micro" },
  "24": { root: "h-6 w-6", fallback: "text-body-micro" },
  "28": { root: "h-7 w-7", fallback: "text-body-micro" },
  "32": { root: "h-8 w-8", fallback: "text-body-micro" },
  "36": { root: "h-9 w-9", fallback: "text-body-micro" },
  "40": { root: "h-10 w-10", fallback: "text-body-xs" },
  "48": { root: "h-12 w-12", fallback: "text-body-md" },
  "56": { root: "h-14 w-14", fallback: "text-head-4" },
  "64": { root: "h-16 w-16", fallback: "text-head-3" },
  "72": { root: "h-[72px] w-[72px]", fallback: "text-head-3" },
  "80": { root: "h-20 w-20", fallback: "text-head-2" },
} as const;

export const avatarRecipe = defineRecipe({
  slots: {
    root: "relative flex shrink-0 overflow-hidden bg-semantic-v2-fill-default",
    image: "aspect-square h-full w-full rounded-[inherit] object-cover",
    fallback:
      "flex h-full w-full items-center justify-center rounded-[inherit] bg-semantic-v2-accent-default font-body font-medium text-semantic-v2-text-invert",
  },
  variants: {
    size: {
      ...avatarSizeStyles,
      xs: avatarSizeStyles["24"],
      sm: avatarSizeStyles["32"],
      md: avatarSizeStyles["40"],
      lg: avatarSizeStyles["48"],
      xl: avatarSizeStyles["64"],
    },
    rectangle: {
      true: "",
      false: "rounded-full",
    },
  },
  compoundVariants: [
    { rectangle: true, size: ["16", "20"], class: "rounded-fish-xs" },
    {
      rectangle: true,
      size: ["24", "28", "32", "xs", "sm"],
      class: "rounded-fish-sm",
    },
    {
      rectangle: true,
      size: ["36", "40", "48", "md", "lg"],
      class: "rounded-fish-md",
    },
    {
      rectangle: true,
      size: ["56", "64", "72", "80", "xl"],
      class: "rounded-fish-lg",
    },
  ],
  responsive: ["size"],
  defaultVariants: {
    size: "80",
    rectangle: false,
  },
});

type AvatarVariants = NonNullable<(typeof avatarRecipe)["config"]["variants"]>;
export type AvatarSlot = (typeof avatarRecipe.slots)[number];
export type AvatarSize = keyof AvatarVariants["size"];

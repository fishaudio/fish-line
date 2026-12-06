/**
 * Scale primitives of the Fish Audio web design system: the counterpart of
 * MUI's `theme.spacing`, `shape`, `zIndex`, `transitions` and `breakpoints`.
 * The Tailwind preset turns every entry into a `--fish-*` CSS variable and a
 * utility (`h-control-lg`, `rounded-fish-md`, `z-modal`, `duration-fast`).
 * An app or a subtree may override a variable's value; the names are fixed.
 *
 * Written by hand from the design's component sets: the token CSS files
 * carry only colour and font-family variables.
 */

/** The one size vocabulary of every sized component. */
export const sizes = ["xs", "sm", "md", "lg", "xl"] as const;
export type Size = (typeof sizes)[number];

export const scale = {
  /** Control heights: Button, Chip, Input, Select, SegmentedControl, Tabs. */
  control: { xs: 24, sm: 32, md: 36, lg: 40, xl: 48 },
  /** Icon size that belongs to each control size. */
  icon: { xs: 12, sm: 16, md: 16, lg: 18, xl: 22 },
  /** Dialog and Drawer widths (the design's Small-480, Medium-720, Max-1200; xs and xl have no design size). */
  panel: { xs: 360, sm: 480, md: 720, lg: 1200, xl: 1440 },
  /** Named like MUI Joy (sm 6, md 8, lg 12, xl 16), plus the larger panel radii. */
  radius: {
    xs: 4,
    sm: 6,
    md: 8,
    lg: 12,
    xl: 16,
    "2xl": 20,
    "3xl": 24,
    "4xl": 32,
  },
  /** Semantic container and layout spacing (default = comfortable; compact under `[data-fish-density="compact"]`). */
  space: {
    "card-padding": 24,
    "card-gap": 6,
    "panel-padding": 20,
    "dialog-padding": 16,
    "section-gap": 24,
  },
  /** Stacking order, lowest first. */
  layer: {
    raised: 10,
    floating: 50,
    backdrop: 999,
    modal: 1000,
    popup: 1001,
    "popup-top": 1003,
  },
  duration: { fast: 100, normal: 200, slow: 300 },
  easing: {
    standard: "cubic-bezier(0.4, 0, 0.2, 1)",
    enter: "cubic-bezier(0, 0, 0.2, 1)",
    exit: "cubic-bezier(0.4, 0, 1, 1)",
    snappy: "cubic-bezier(0.22, 1, 0.36, 1)",
  },
} as const;

/** Spacing is Tailwind's numeric scale: `p-1` is one 4px unit. */
export const spacingUnit = 4;

/** Mobile-first screens. Responsive size maps use sm, md and lg. */
export { breakpoints } from "./tokens";

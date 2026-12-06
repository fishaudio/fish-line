/**
 * Fish Audio design tokens as data: the same semantic-v2 variable names the
 * Tailwind preset turns into utilities, plus the breakpoints, text styles,
 * radii and shadows the Web component library defines. Import this where a
 * value is needed in JavaScript (charts, canvas, motion, inline styles):
 *
 * ```ts
 * import { tokens } from "@fishaudio/design-tokens";
 * ctx.fillStyle = readToken(tokens.color.text.title);   // resolved hex for canvas
 * style={{ color: tokens.color.text.title }}             // "var(--fish-v2-text-title)"
 * ```
 */

/** Tailwind screens; the breakpoints the recipes emit `sm:`/`md:`/`lg:` classes for. */
export const breakpoints = { sm: 640, md: 768, lg: 1024, xl: 1280 } as const;
export type Breakpoint = keyof typeof breakpoints;
/** Min-width per breakpoint in px; one object feeds `createFishPreset` (Tailwind screens) and `createFishTheme` (JavaScript). */
export type BreakpointValues = Record<Breakpoint, number>;

/** Font-family roles: Head/Body = Onest, Description = Lato, Code = Geist Mono. */
export const fonts = {
  heading: "var(--font-heading)",
  body: "var(--font-body)",
  description: "var(--font-description)",
  code: "var(--font-code)",
} as const;

/** Web component-library text styles; `text-<name>` utilities, paired with a font role. */
export const typography = {
  "display-1": {
    size: 56,
    lineHeight: 64,
    weight: 400,
    tracking: 0,
    family: "heading",
  },
  "display-2": {
    size: 48,
    lineHeight: 56,
    weight: 400,
    tracking: 0,
    family: "heading",
  },
  "display-3": {
    size: 36,
    lineHeight: 44,
    weight: 400,
    tracking: 0,
    family: "heading",
  },
  "head-1": {
    size: 28,
    lineHeight: 36,
    weight: 500,
    tracking: 0,
    family: "heading",
  },
  "head-2": {
    size: 24,
    lineHeight: 32,
    weight: 500,
    tracking: 0,
    family: "heading",
  },
  "head-3": {
    size: 20,
    lineHeight: 28,
    weight: 500,
    tracking: 0,
    family: "heading",
  },
  "head-4": {
    size: 18,
    lineHeight: 26,
    weight: 500,
    tracking: 0,
    family: "heading",
  },
  "head-5": {
    size: 16,
    lineHeight: 24,
    weight: 500,
    tracking: 0,
    family: "heading",
  },
  "body-lg": { size: 18, lineHeight: 28, weight: 400, family: "body" },
  "body-md": { size: 16, lineHeight: 24, weight: 400, family: "body" },
  "body-sm": { size: 14, lineHeight: 20, weight: 400, family: "body" },
  "body-xs": { size: 14, lineHeight: 20, weight: 400, family: "body" },
  "body-micro": { size: 12, lineHeight: 16, weight: 400, family: "body" },
  "label-lg": { size: 16, lineHeight: 24, weight: 500, family: "body" },
  "label-md": { size: 14, lineHeight: 20, weight: 500, family: "body" },
  "label-sm": { size: 12, lineHeight: 16, weight: 500, family: "body" },
  "code-md": { size: 14, lineHeight: 20, weight: 400, family: "code" },
  "code-sm": { size: 13, lineHeight: 20, weight: 400, family: "code" },
  "code-xs": { size: 12, lineHeight: 16, weight: 400, family: "code" },
} as const satisfies Record<
  string,
  {
    size: number;
    lineHeight: number;
    weight: number;
    tracking?: number;
    family: keyof typeof fonts;
  }
>;

export const radius = { "semantic-v2-lg": "0.5rem", pill: "9999px" } as const;

export const shadow = {
  "semantic-v2-default": "var(--fish-shadow-default)",
  "semantic-v2-card": "var(--fish-shadow-card)",
  "semantic-v2-popover": "var(--fish-shadow-popover)",
  "semantic-v2-modal": "var(--fish-shadow-modal)",
} as const;

/** semantic-v2 colour roles by variable name; the Tailwind utilities and `tokens.color` are both derived from it. */
export const semanticVars = {
  progressiveBlur: {
    start: "--fish-v2-progressive-blur-start",
    end: "--fish-v2-progressive-blur-end",
  },
  accent: {
    default: "--fish-v2-accent-default",
  },
  action: {
    primary: {
      background: {
        default: "--fish-v2-action-primary-background-default",
        hover: "--fish-v2-action-primary-background-hover",
        pressed: "--fish-v2-action-primary-background-pressed",
        focus: "--fish-v2-action-primary-background-focus",
        disabled: "--fish-v2-action-primary-background-disabled",
      },
      foreground: {
        default: "--fish-v2-action-primary-foreground-default",
        disabled: "--fish-v2-action-primary-foreground-disabled",
      },
    },
    secondary: {
      background: {
        default: "--fish-v2-action-secondary-background-default",
        hover: "--fish-v2-action-secondary-background-hover",
        pressed: "--fish-v2-action-secondary-background-pressed",
        focus: "--fish-v2-action-secondary-background-focus",
        disabled: "--fish-v2-action-secondary-background-disabled",
      },
      foreground: {
        default: "--fish-v2-action-secondary-foreground-default",
        disabled: "--fish-v2-action-secondary-foreground-disabled",
      },
    },
    tertiary: {
      background: {
        default: "--fish-v2-action-tertiary-background-default",
        hover: "--fish-v2-action-tertiary-background-hover",
        pressed: "--fish-v2-action-tertiary-background-pressed",
        focus: "--fish-v2-action-tertiary-background-focus",
        disabled: "--fish-v2-action-tertiary-background-disabled",
      },
      foreground: {
        default: "--fish-v2-action-tertiary-foreground-default",
        hover: "--fish-v2-action-tertiary-foreground-hover",
        disabled: "--fish-v2-action-tertiary-foreground-disabled",
      },
    },
  },
  background: {
    weak: "--fish-v2-background-weak",
    "weak-0": "--fish-v2-background-weak-0",
    default: "--fish-v2-background-default",
    "default-0": "--fish-v2-background-default-0",
    medium: "--fish-v2-background-medium",
    "medium-0": "--fish-v2-background-medium-0",
  },
  elevated: {
    default: "--fish-v2-elevated-default",
    "default-0": "--fish-v2-elevated-default-0",
    medium: "--fish-v2-elevated-medium",
    "medium-0": "--fish-v2-elevated-medium-0",
    strong: "--fish-v2-elevated-strong",
    "strong-0": "--fish-v2-elevated-strong-0",
    blur: "--fish-v2-elevated-blur",
  },
  fill: {
    weak: "--fish-v2-fill-weak",
    default: "--fish-v2-fill-default",
    medium: "--fish-v2-fill-medium",
    strong: "--fish-v2-fill-strong",
  },
  border: {
    light: "--fish-v2-border-border-light",
    default: "--fish-v2-border-border",
    divider: "--fish-v2-border-divider",
    input: "--fish-v2-border-input",
    inputHover: "--fish-v2-border-input-hover",
    inputFocus: "--fish-v2-border-input-focus",
  },
  text: {
    title: "--fish-v2-text-title",
    body: "--fish-v2-text-body",
    subtitle: "--fish-v2-text-subtitle",
    description: "--fish-v2-text-description",
    helper: "--fish-v2-text-helper",
    disabled: "--fish-v2-text-disabled",
    invert: "--fish-v2-text-invert",
  },
  status: {
    default: "--fish-v2-status-1",
    danger: {
      default: "--fish-v2-status-danger-error",
      background: "--fish-v2-status-danger-error-background",
      border: "--fish-v2-status-danger-error-border",
      hover: "--fish-v2-status-danger-error-hover",
      pressed: "--fish-v2-status-danger-error-pressed",
      focus: "--fish-v2-status-danger-error-focus",
      disabled: "--fish-v2-status-danger-error-disabled",
      foreground: "--fish-v2-status-danger-error-foreground",
    },
    info: {
      default: "--fish-v2-status-info-info",
      background: "--fish-v2-status-info-info-background",
      border: "--fish-v2-status-info-info-border",
      hover: "--fish-v2-status-info-info-hover",
      pressed: "--fish-v2-status-info-info-pressed",
      focus: "--fish-v2-status-info-info-focus",
      disabled: "--fish-v2-status-info-info-disabled",
      foreground: "--fish-v2-status-info-info-foreground",
    },
    success: {
      default: "--fish-v2-status-success-success",
      background: "--fish-v2-status-success-success-background",
      border: "--fish-v2-status-success-success-border",
      hover: "--fish-v2-status-success-success-hover",
      pressed: "--fish-v2-status-success-success-pressed",
      focus: "--fish-v2-status-success-success-focus",
      disabled: "--fish-v2-status-success-success-disabled",
      foreground: "--fish-v2-status-success-success-foreground",
    },
    warning: {
      default: "--fish-v2-status-warning-warning",
      background: "--fish-v2-status-warning-warning-background",
      border: "--fish-v2-status-warning-warning-border",
      hover: "--fish-v2-status-warning-warning-hover",
      pressed: "--fish-v2-status-warning-warning-pressed",
      focus: "--fish-v2-status-warning-warning-focus",
      disabled: "--fish-v2-status-warning-warning-disabled",
      foreground: "--fish-v2-status-warning-warning-foreground",
    },
  },
  utility: {
    bw: "--fish-v2-utility-bw",
    black: "--fish-v2-utility-black",
    white: "--fish-v2-utility-white",
    overlay: "--fish-v2-utility-overlay",
  },
} as const;

type VarTree = { readonly [key: string]: string | VarTree };
type CssVarTree<T> = {
  readonly [K in keyof T]: T[K] extends string
    ? `var(${T[K]})`
    : CssVarTree<T[K]>;
};

function toCssVars<T extends VarTree>(tree: T): CssVarTree<T> {
  return Object.fromEntries(
    Object.entries(tree).map(([key, value]) => [
      key,
      typeof value === "string" ? `var(${value})` : toCssVars(value),
    ]),
  ) as CssVarTree<T>;
}

/** The colour roles as `var(--fish-v2-…)` strings, mirroring the utility names (`tokens.color.text.title` ↔ `text-semantic-v2-text-title`). */
export const color = toCssVars(semanticVars);

export const tokens = {
  color,
  typography,
  fonts,
  radius,
  shadow,
  breakpoints,
} as const;

/** The current computed value of a token (`var(--fish-v2-…)` or a bare variable name) on an element; for canvas and other non-CSS consumers. */
export function readToken(
  token: string,
  element: Element = document.documentElement,
): string {
  const name = token.startsWith("var(") ? token.slice(4, -1) : token;
  return getComputedStyle(element).getPropertyValue(name).trim();
}

import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";
import { scale } from "./scale";

import {
  type BreakpointValues,
  breakpoints,
  radius,
  semanticVars,
  shadow,
  typography,
} from "./tokens";

// Semantic V2 tokens are bare hex `var()` values rather than space-separated
// channels, so Tailwind cannot fill `<alpha-value>` and `/NN` modifiers used to
// drop the whole rule. This resolver keeps an unmodified utility on the plain
// `var()` (Tailwind still adds its usual `--tw-*-opacity: 1`, as it does for its
// own palette) and only reaches for `color-mix` when a real alpha is asked for.
// A zero alpha is just `transparent`; that is also what keeps `color-mix` out of
// the implicit end stop Tailwind computes for a bare `from-*` gradient.
const v2 = (token: string): string => {
  const resolve = ({ opacityValue }: { opacityValue?: string | number }) => {
    if (opacityValue === undefined || String(opacityValue).includes("--tw-")) {
      return `var(${token})`;
    }
    if (Number(opacityValue) === 0) return "transparent";
    return `color-mix(in srgb, var(${token}) calc(${opacityValue} * 100%), transparent)`;
  };
  // Tailwind accepts colour functions at runtime; Config only types strings.
  return resolve as unknown as string;
};

/**
 * Tailwind surface of the Fish Audio semantic-v2 tokens. Apps add it with
 * `presets: [fishDesignTokens]`; every utility below resolves to a `--fish-v2-*`
 * variable from `@fishaudio/design-tokens/css/semantic-v2.css`.
 */
type ScaleGroup = keyof typeof scale;

function cssValue(group: ScaleGroup, value: number | string): string {
  if (typeof value === "string") return value;
  if (group === "layer") return String(value);
  if (group === "duration") return `${value}ms`;
  return `${value}px`;
}

/** `--fish-<group>-<name>` for every scale entry, declared on `:root`. */
const scaleVariables = Object.fromEntries(
  (Object.keys(scale) as ScaleGroup[]).flatMap((group) =>
    Object.entries(scale[group]).map(([name, value]) => [
      `--fish-${group}-${name}`,
      cssValue(group, value),
    ]),
  ),
);

/** Theme keys that read a scale group's variables. */
function scaleRefs(group: ScaleGroup, prefix = ""): Record<string, string> {
  return Object.fromEntries(
    Object.keys(scale[group]).map((name) => [
      `${prefix}${name}`,
      `var(--fish-${group}-${name})`,
    ]),
  );
}

const dimensions = {
  ...scaleRefs("control", "control-"),
  ...scaleRefs("icon", "icon-"),
};
const panels = scaleRefs("panel", "panel-");
const spaces = scaleRefs("space", "space-");

const comfortableSpaceVariables = Object.fromEntries(
  Object.entries(scale.space).map(([name, value]) => [
    `--fish-space-${name}`,
    cssValue("space", value),
  ]),
);

const compactSpaceVariables = {
  "--fish-space-card-padding": "16px",
  "--fish-space-card-gap": "4px",
  "--fish-space-panel-padding": "14px",
  "--fish-space-dialog-padding": "12px",
  "--fish-space-section-gap": "16px",
};

const lightShadowVariables = {
  "--fish-shadow-default":
    "0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 1px 2px -1px rgba(0, 0, 0, 0.03)",
  "--fish-shadow-card":
    "0 2px 8px -1px rgba(0, 0, 0, 0.04), 0 1px 2px 0 rgba(0, 0, 0, 0.02)",
  "--fish-shadow-popover":
    "0 12px 24px -4px rgba(0, 0, 0, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.04), 0 0 1px 0 rgba(0, 0, 0, 0.1)",
  "--fish-shadow-modal":
    "0 16px 36px -6px rgba(0, 0, 0, 0.12), 0 4px 12px -2px rgba(0, 0, 0, 0.06), 0 0 1px 0 rgba(0, 0, 0, 0.12)",
};

const darkShadowVariables = {
  "--fish-shadow-default":
    "0 1px 3px 0 rgba(0, 0, 0, 0.38), 0 1px 2px -1px rgba(0, 0, 0, 0.28)",
  "--fish-shadow-card":
    "0 4px 14px -2px rgba(0, 0, 0, 0.42), 0 1px 3px 0 rgba(0, 0, 0, 0.3)",
  "--fish-shadow-popover":
    "0 14px 28px -4px rgba(0, 0, 0, 0.56), 0 4px 10px -2px rgba(0, 0, 0, 0.36), 0 0 0 0.5px rgba(255, 255, 255, 0.07)",
  "--fish-shadow-modal":
    "0 20px 44px -8px rgba(0, 0, 0, 0.68), 0 6px 16px -4px rgba(0, 0, 0, 0.44), 0 0 0 0.5px rgba(255, 255, 255, 0.08)",
};

type VarTree = { readonly [key: string]: string | VarTree };
type ColorTree = { [key: string]: string | ColorTree };
function toTailwindColors(tree: VarTree): ColorTree {
  return Object.fromEntries(
    Object.entries(tree).map(([key, value]) => [
      key,
      typeof value === "string" ? v2(value) : toTailwindColors(value),
    ]),
  );
}

export function createFishPreset(
  options: { breakpoints?: Partial<BreakpointValues> } = {},
): Partial<Config> {
  const screens = { ...breakpoints, ...options.breakpoints };
  return {
    darkMode: ["class"],
    plugins: [
      plugin(({ addBase }) =>
        addBase({
          ':root, [data-semantic-v2-force-light="true"]': {
            ...lightShadowVariables,
            "--fish-segmented-indicator": "var(--fish-v2-elevated-default)",
          },
          ":root": scaleVariables,
          '.dark, [class~="dark"]': {
            ...darkShadowVariables,
            "--fish-v2-status-danger-error-foreground":
              "var(--fish-v2-base-red-red-400)",
            "--fish-segmented-indicator": "rgb(255 255 255 / 0.1)",
          },
          '[data-semantic-v2-force-light="true"]': {
            ...lightShadowVariables,
            "--fish-v2-status-danger-error-foreground":
              "var(--fish-v2-base-red-red-700)",
            "--fish-segmented-indicator": "var(--fish-v2-elevated-default)",
          },
          '[data-fish-density="comfortable"]': comfortableSpaceVariables,
          '[data-fish-density="compact"]': compactSpaceVariables,
        }),
      ),
    ],
    theme: {
      extend: {
        height: dimensions,
        minHeight: dimensions,
        width: { ...dimensions, ...panels },
        minWidth: dimensions,
        maxWidth: panels,
        size: dimensions,
        padding: spaces,
        gap: spaces,
        space: spaces,
        zIndex: scaleRefs("layer"),
        transitionDuration: scaleRefs("duration"),
        transitionTimingFunction: scaleRefs("easing"),
        screens: Object.fromEntries(
          Object.entries(screens).map(([name, px]) => [name, `${px}px`]),
        ),
        colors: {
          "semantic-v2": {
            ...toTailwindColors(semanticVars),
            "segmented-indicator": v2("--fish-segmented-indicator"),
          },
        },
        borderWidth: {
          hairline: "0.5px",
        },
        borderRadius: { ...radius, ...scaleRefs("radius", "fish-") },
        boxShadow: shadow,
        fontFamily: {
          heading: ["var(--font-heading)"],
          body: ["var(--font-body)"],
          description: ["var(--font-description)"],
          code: ["var(--font-code)"],
        },
        // Web component-library text styles (Display, Head, Body); pair with the
        // font-heading / font-body / font-description role.
        fontSize: Object.fromEntries(
          Object.entries(typography).map(([name, style]) => [
            name,
            [
              `${style.size}px`,
              {
                lineHeight: `${style.lineHeight}px`,
                fontWeight: String(style.weight),
                ...("tracking" in style
                  ? { letterSpacing: String(style.tracking) }
                  : {}),
              },
            ],
          ]),
        ),
        keyframes: {
          // The library's `loading Animation` band sweeping across a Skeleton.
          "skeleton-shimmer": {
            from: { transform: "translateX(-100%)" },
            to: { transform: "translateX(100%)" },
          },
          "collapsible-down": {
            from: { height: "0", opacity: "0" },
            to: {
              height: "var(--radix-collapsible-content-height)",
              opacity: "1",
            },
          },
          "collapsible-up": {
            from: {
              height: "var(--radix-collapsible-content-height)",
              opacity: "1",
            },
            to: { height: "0", opacity: "0" },
          },
          "accordion-down": {
            from: { height: "0", opacity: "0" },
            to: {
              height: "var(--radix-accordion-content-height)",
              opacity: "1",
            },
          },
          "accordion-up": {
            from: {
              height: "var(--radix-accordion-content-height)",
              opacity: "1",
            },
            to: { height: "0", opacity: "0" },
          },
        },
        animation: {
          "skeleton-shimmer": "skeleton-shimmer 1.5s ease-in-out infinite",
          "collapsible-down":
            "collapsible-down var(--fish-duration-normal) var(--fish-easing-snappy)",
          "collapsible-up":
            "collapsible-up var(--fish-duration-fast) var(--fish-easing-exit)",
          "accordion-down":
            "accordion-down var(--fish-duration-normal) var(--fish-easing-snappy)",
          "accordion-up":
            "accordion-up var(--fish-duration-fast) var(--fish-easing-exit)",
        },
      },
    },
  };
}

/** The preset with the token breakpoints; `createFishPreset({ breakpoints })` when the app overrides them. */
const fishDesignTokens = createFishPreset();

export { v2 };
export default fishDesignTokens;

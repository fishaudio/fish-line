import {
  type Breakpoint,
  type BreakpointValues,
  breakpoints as tokenBreakpoints,
} from "@fishaudio/design-tokens";
import * as React from "react";

import { isResponsiveMap, type Responsive } from "./recipe";

/**
 * Theme-level component configuration, the counterpart of MUI's
 * `theme.components.MuiX`. Each component augments `FishComponentsConfig`
 * with its own `{ defaultProps, classNames, variants }` shape, and an app
 * augments the component's `*VariantOverrides` interface to register extra
 * variants with full type safety.
 */
export interface FishComponentsConfig {}

/**
 * Named size presets shared by every sized component, the counterpart of
 * MUI's responsive `sx` values but declared once in the theme:
 *
 * ```ts
 * declare module "@fishaudio/design/theme" {
 *   interface FishSizePresets { form: true; agent: true }
 * }
 * createFishTheme({ sizes: { form: { base: "40", md: "48" }, agent: "32" } });
 * <Button size="form" /> <Input height="form" /> <SelectTrigger size="form" />
 * ```
 */
export interface FishSizePresets {}
export type FishSizePreset = keyof FishSizePresets;
/** A component size: one of its design sizes, a breakpoint map, or a theme preset. */
export type FishSize<T extends string | number> =
  | Responsive<T>
  | FishSizePreset;

/**
 * App-defined theme keys, the counterpart of augmenting MUI's `Theme`:
 *
 * ```ts
 * declare module "@fishaudio/design/theme" {
 *   interface FishThemeExtensions { brand?: "fish" | "enterprise" }
 * }
 * createFishTheme({ brand: "enterprise" });
 * useFishTheme().brand;
 * ```
 */
export interface FishThemeExtensions {}

export type FishBreakpoints = BreakpointValues;
export type FishDensity = "comfortable" | "compact";

export interface FishTheme extends FishThemeExtensions {
  components: FishComponentsConfig;
  sizes: Partial<Record<FishSizePreset, Responsive<string>>>;
  /** Min-width in px per breakpoint; the recipes' `sm:`/`md:`/`lg:` prefixes and `useBreakpoint` share it. */
  breakpoints: FishBreakpoints;
  /** Workspace density (`"comfortable"` by default; `"compact"` tightens `--fish-space-*` tokens and steps down un-sized controls). */
  density: FishDensity;
}

export type FishThemeOptions = Omit<Partial<FishTheme>, "breakpoints"> & {
  breakpoints?: Partial<FishBreakpoints>;
};

export function createFishTheme(theme: FishThemeOptions = {}): FishTheme {
  return {
    ...theme,
    components: { ...theme.components },
    sizes: { ...theme.sizes },
    breakpoints: { ...tokenBreakpoints, ...theme.breakpoints },
    density: theme.density ?? "comfortable",
  };
}

const defaultTheme = createFishTheme();
const FishThemeContext = React.createContext<FishTheme>(defaultTheme);

function mergeComponentConfig<T extends object>(parent?: T, child?: T): T {
  if (!parent) return (child ?? {}) as T;
  if (!child) return parent;
  const merged: Record<string, unknown> = {
    ...(parent as Record<string, unknown>),
  };
  for (const [key, value] of Object.entries(child)) {
    const current = merged[key];
    merged[key] =
      current &&
      value &&
      typeof current === "object" &&
      typeof value === "object"
        ? { ...(current as object), ...(value as object) }
        : value;
  }
  return merged as T;
}

/** Child themes merge over the parent: per component config, per preset, per breakpoint, and per extension key. */
export function mergeFishTheme(
  parent: FishTheme,
  child: FishThemeOptions,
): FishTheme {
  const components: Record<string, object> = {
    ...(parent.components as Record<string, object>),
  };
  for (const [name, config] of Object.entries(
    (child.components ?? {}) as Record<string, object>,
  )) {
    components[name] = mergeComponentConfig(components[name], config);
  }
  return {
    ...parent,
    ...child,
    components: components as FishComponentsConfig,
    sizes: { ...parent.sizes, ...child.sizes },
    breakpoints: { ...parent.breakpoints, ...child.breakpoints },
    density: child.density ?? parent.density,
  };
}

export function FishThemeProvider({
  theme,
  children,
}: {
  /** A theme, or a function of the parent theme (MUI's nesting form) returning the overrides. */
  theme: FishThemeOptions | ((parent: FishTheme) => FishThemeOptions);
  children: React.ReactNode;
}) {
  const parent = React.useContext(FishThemeContext);
  const value = React.useMemo<FishTheme>(() => {
    const child = typeof theme === "function" ? theme(parent) : theme;
    return parent === defaultTheme
      ? createFishTheme(child)
      : mergeFishTheme(parent, child);
  }, [parent, theme]);
  const content =
    value.density !== parent.density ? (
      <div data-fish-density={value.density} className="contents">
        {children}
      </div>
    ) : (
      children
    );
  return (
    <FishThemeContext.Provider value={value}>
      {content}
    </FishThemeContext.Provider>
  );
}

export function useFishTheme() {
  return React.useContext(FishThemeContext);
}

const COMPACT_DEFAULTS: Record<string, Record<string, unknown>> = {
  Accordion: { size: "sm" },
  Avatar: { size: "24" },
  Breadcrumb: { size: "sm" },
  Button: { size: "32" },
  Chip: { size: "24" },
  CodeBlock: { size: "sm" },
  Collapsible: { size: "sm" },
  DescriptionList: { size: "sm" },
  FilterChip: { size: "24" },
  Input: { size: "32" },
  InputNumber: { size: "32" },
  Kbd: { size: "sm" },
  SearchableSelect: { size: "32" },
  SegmentedControl: { size: "32" },
  Select: { size: "32", density: "compact" },
  Switch: { size: "16" },
  Table: { size: "40" },
  Tabs: { size: "32" },
  Textarea: { size: "32" },
};

export function useComponentConfig<Name extends keyof FishComponentsConfig>(
  name: Name,
): NonNullable<FishComponentsConfig[Name]> {
  const theme = React.useContext(FishThemeContext);
  const explicit = (theme.components[name] ?? {}) as Record<string, unknown>;
  const compactDefaults =
    theme.density === "compact" ? COMPACT_DEFAULTS[name as string] : undefined;
  if (!compactDefaults) {
    return explicit as NonNullable<FishComponentsConfig[Name]>;
  }
  return {
    ...explicit,
    defaultProps: {
      ...compactDefaults,
      ...((explicit.defaultProps as Record<string, unknown> | undefined) ?? {}),
    },
  } as NonNullable<FishComponentsConfig[Name]>;
}

/**
 * Resolves a size prop: a preset name becomes the theme's value, a map or
 * plain size passes through, `undefined` takes the fallback (the component's
 * theme default, then its design default). `allowed` is the recipe's size
 * list, used only to warn about an unregistered preset in development.
 */
export function useSizeValue<T extends string | number>(
  value: FishSize<T> | null | undefined,
  fallback: FishSize<T> | null | undefined,
  defaultSize: T,
  allowed: readonly string[],
): Responsive<T> {
  const theme = React.useContext(FishThemeContext);
  const sizes = theme.sizes as Record<string, Responsive<T> | undefined>;
  const resolve = (size: FishSize<T> | null | undefined) => {
    if (size == null) return undefined;
    if (isResponsiveMap(size)) return size;
    const preset = sizes[String(size)];
    if (preset != null) return preset;
    if (
      process.env.NODE_ENV !== "production" &&
      !allowed.includes(String(size))
    ) {
      console.warn(
        `[fish-design] size "${size}" is neither a size (${allowed.join(", ")}) nor a preset in theme.sizes.`,
      );
    }
    return size as T;
  };
  return resolve(value) ?? resolve(fallback) ?? defaultSize;
}

const noop = () => {};

/**
 * Whether the viewport is at least the theme's `breakpoint` (the JavaScript
 * side of the recipes' `md:` prefix; MUI's `useMediaQuery(theme.breakpoints.up(key))`).
 * `false` on the server and before hydration.
 */
export function useBreakpoint(breakpoint: Breakpoint): boolean {
  const px = useFishTheme().breakpoints[breakpoint];
  const query = `(min-width: ${px}px)`;
  return React.useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined") return noop;
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * The value of a `Responsive<T>` map for the current viewport: the largest
 * matched breakpoint wins, `base` is the fallback. For render-tree decisions
 * that cannot be made with classes.
 */
export function useResponsiveValue<T>(value: Responsive<T>): T | undefined {
  const sm = useBreakpoint("sm");
  const md = useBreakpoint("md");
  const lg = useBreakpoint("lg");
  const xl = useBreakpoint("xl");
  if (!isResponsiveMap(value)) return value;
  if (xl && value.xl !== undefined) return value.xl;
  if (lg && value.lg !== undefined) return value.lg;
  if (md && value.md !== undefined) return value.md;
  if (sm && value.sm !== undefined) return value.sm;
  return value.base;
}

/**
 * A subtree forced to the Light theme (a light-only modal). Portal surfaces
 * (Select content, menus, tooltips) read it and carry
 * `data-semantic-v2-force-light` so the tokens stay light outside the
 * subtree's DOM. Unlike DOM inheritance, this scope follows React children
 * through portals.
 */
const ForcedLightThemeContext = React.createContext<true | undefined>(
  undefined,
);

export const ForcedLightThemeProvider = ForcedLightThemeContext.Provider;

export function useForcedLightTheme() {
  return React.useContext(ForcedLightThemeContext);
}

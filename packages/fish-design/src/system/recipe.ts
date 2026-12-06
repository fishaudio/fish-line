import { cn, cnOverride } from "./cn";

/**
 * A recipe turns a component's design variant properties into class strings,
 * one per slot. It is the Tailwind counterpart of MUI's `styled()` +
 * `variants` block: variants are closed enums, every part of the component is
 * an addressable slot, and theme-registered variants extend the recipe at
 * runtime without touching callers.
 *
 * Variants listed in `responsive` accept a breakpoint map
 * (`{ base: "40", md: "48" }`); their classes are emitted again with the
 * Tailwind screen prefix for every breakpoint in the map. Every value of such
 * a variant must set the same properties, so the larger breakpoint overrides
 * the smaller one completely.
 */

export const breakpoints = ["sm", "md", "lg", "xl"] as const;
export type Breakpoint = (typeof breakpoints)[number];
export type ResponsiveMap<T> = { base?: T } & Partial<Record<Breakpoint, T>>;
export type Responsive<T> = T | ResponsiveMap<T>;

export type SlotClasses<Slot extends string> = Partial<Record<Slot, string>>;
export type SlotValue<Slot extends string> = string | SlotClasses<Slot>;

type VariantValues<Slot extends string> = Record<string, SlotValue<Slot>>;
export type VariantDefinitions<Slot extends string> = Record<
  string,
  VariantValues<Slot>
>;

type StringToBoolean<K> = K extends "true" | "false" ? boolean : K;

export type RecipeVariantProps<
  Slot extends string,
  Variants extends VariantDefinitions<Slot>,
  R extends keyof Variants = never,
> = {
  [K in keyof Variants]?: K extends R
    ? Responsive<StringToBoolean<keyof Variants[K]>> | null
    : StringToBoolean<keyof Variants[K]> | null;
};

type CompoundVariant<
  Slot extends string,
  Variants extends VariantDefinitions<Slot>,
> = {
  [K in keyof Variants]?:
    | StringToBoolean<keyof Variants[K]>
    | Array<StringToBoolean<keyof Variants[K]>>;
} & { class: SlotValue<Slot> };

export interface RecipeConfig<
  Slot extends string,
  Variants extends VariantDefinitions<Slot>,
  R extends keyof Variants = never,
> {
  /** Base classes per slot. The first slot is the root. */
  slots: Record<Slot, string>;
  variants?: Variants;
  compoundVariants?: Array<CompoundVariant<Slot, Variants>>;
  defaultVariants?: RecipeVariantProps<Slot, Variants>;
  /** Variants that accept a breakpoint map. Their classes are safelisted per breakpoint. */
  responsive?: R[];
}

export interface RecipeOptions<Slot extends string> {
  /** Caller or theme classes merged last, per slot. */
  classNames?: SlotClasses<Slot>;
  /** Takeover classes per slot: a family in here replaces the recipe's whole family (every state and breakpoint). */
  override?: SlotClasses<Slot>;
  /** Variants registered outside the recipe, typically by the app theme. */
  extend?: Partial<Record<string, VariantValues<Slot>>>;
}

export interface Recipe<
  Slot extends string,
  Variants extends VariantDefinitions<Slot>,
  R extends keyof Variants = never,
> {
  (
    props?: RecipeVariantProps<Slot, Variants, R> & Record<string, unknown>,
    options?: RecipeOptions<Slot>,
  ): Record<Slot, string>;
  slots: Slot[];
  config: RecipeConfig<Slot, Variants, R>;
}

export function isResponsiveMap<T>(
  value: Responsive<T> | null | undefined,
): value is ResponsiveMap<T> {
  return typeof value === "object" && value !== null;
}

export function mapResponsive<T, U>(
  value: Responsive<T>,
  fn: (value: T) => U,
): Responsive<U> {
  if (!isResponsiveMap(value)) return fn(value);
  const out: ResponsiveMap<U> = {};
  if (value.base != null) out.base = fn(value.base);
  for (const bp of breakpoints) {
    if (value[bp] != null) out[bp] = fn(value[bp] as T);
  }
  return out;
}

/** `"40"` or `"40 md:48"`, for `data-size`-style attributes. */
export function responsiveAttr<T extends string | number>(
  value: Responsive<T>,
): string {
  if (!isResponsiveMap(value)) return String(value);
  const parts = value.base != null ? [String(value.base)] : [];
  for (const bp of breakpoints) {
    if (value[bp] != null) parts.push(`${bp}:${value[bp]}`);
  }
  return parts.join(" ");
}

function toSlotClasses<Slot extends string>(
  value: SlotValue<Slot> | undefined,
  root: Slot,
): SlotClasses<Slot> {
  if (value == null) return {};
  return typeof value === "string"
    ? ({ [root]: value } as SlotClasses<Slot>)
    : value;
}

function prefixSlotClasses<Slot extends string>(
  classes: SlotClasses<Slot>,
  bp: string,
): SlotClasses<Slot> {
  const out: SlotClasses<Slot> = {};
  for (const [slot, value] of Object.entries(classes) as Array<
    [Slot, string | undefined]
  >) {
    if (value) {
      out[slot] = value
        .split(/\s+/)
        .filter(Boolean)
        .map((token) => `${bp}:${token}`)
        .join(" ");
    }
  }
  return out;
}

export function defineRecipe<
  Slot extends string,
  Variants extends VariantDefinitions<Slot>,
  R extends keyof Variants = never,
>(config: RecipeConfig<Slot, Variants, R>): Recipe<Slot, Variants, R> {
  const slots = Object.keys(config.slots) as Slot[];
  const root = slots[0];
  const responsive = new Set((config.responsive ?? []).map(String));
  const variants = config.variants as VariantDefinitions<Slot> | undefined;

  const lookup = (
    name: string,
    value: unknown,
    extend: RecipeOptions<Slot>["extend"],
  ) => {
    const key = String(value);
    return variants?.[name]?.[key] ?? extend?.[name]?.[key];
  };

  const compoundLayers = (
    resolved: Record<string, unknown>,
    changed?: Set<string>,
  ) => {
    const layers: SlotClasses<Slot>[] = [];
    for (const compound of config.compoundVariants ?? []) {
      const { class: classes, ...conditions } = compound;
      const names = Object.keys(conditions);
      if (changed && !names.some((name) => changed.has(name))) continue;
      const matches = names.every((name) => {
        const expected = conditions[name as keyof typeof conditions];
        const actual = resolved[name];
        return Array.isArray(expected)
          ? expected.some((item) => item === actual)
          : expected === actual;
      });
      if (matches) layers.push(toSlotClasses(classes, root));
    }
    return layers;
  };

  const recipe = ((props = {}, options = {}) => {
    const layers: SlotClasses<Slot>[] = [config.slots];
    const base: Record<string, unknown> = {};
    const perBreakpoint = new Map<Breakpoint, Record<string, unknown>>();
    const variantNames = new Set([
      ...Object.keys(config.variants ?? {}),
      ...Object.keys(options.extend ?? {}),
    ]);

    for (const name of variantNames) {
      const fallback = (config.defaultVariants as Record<string, unknown>)?.[
        name
      ];
      const raw = ((props as Record<string, unknown>)[name] ??
        fallback) as Responsive<unknown>;
      if (raw == null) continue;
      if (responsive.has(name) && isResponsiveMap(raw)) {
        const value = raw.base ?? fallback;
        if (value != null) base[name] = value;
        for (const bp of breakpoints) {
          if (raw[bp] == null) continue;
          const bucket = perBreakpoint.get(bp) ?? {};
          bucket[name] = raw[bp];
          perBreakpoint.set(bp, bucket);
        }
      } else {
        base[name] = raw;
      }
    }

    for (const [name, value] of Object.entries(base)) {
      layers.push(toSlotClasses(lookup(name, value, options.extend), root));
    }
    layers.push(...compoundLayers(base));

    let current = base;
    for (const bp of breakpoints) {
      const changes = perBreakpoint.get(bp);
      if (!changes) continue;
      current = { ...current, ...changes };
      const changed = new Set(Object.keys(changes));
      for (const [name, value] of Object.entries(changes)) {
        layers.push(
          prefixSlotClasses(
            toSlotClasses(lookup(name, value, options.extend), root),
            bp,
          ),
        );
      }
      for (const layer of compoundLayers(current, changed)) {
        layers.push(prefixSlotClasses(layer, bp));
      }
    }

    if (options.classNames) layers.push(options.classNames);

    const output = {} as Record<Slot, string>;
    for (const slot of slots) {
      output[slot] = cnOverride(
        cn(...layers.map((layer) => layer[slot])),
        options.override?.[slot],
      );
    }
    return output;
  }) as Recipe<Slot, Variants, R>;

  recipe.slots = slots;
  recipe.config = config;
  return recipe;
}

/**
 * Every breakpoint-prefixed class a recipe can emit for its responsive
 * variants. Tailwind cannot see these in source, so the tailwind config
 * safelists them (`packages/fish-design/tailwind.ts`).
 */
export function responsiveSafelist<
  Slot extends string,
  Variants extends VariantDefinitions<Slot>,
  R extends keyof Variants,
>(recipe: Recipe<Slot, Variants, R>): string[] {
  const config = recipe.config as RecipeConfig<
    string,
    VariantDefinitions<string>,
    string
  >;
  const names = config.responsive ?? [];
  if (names.length === 0) return [];
  const classes = new Set<string>();
  const collect = (value: SlotValue<string> | undefined) => {
    if (!value) return;
    const strings = typeof value === "string" ? [value] : Object.values(value);
    for (const s of strings) {
      for (const token of (s ?? "").split(/\s+/)) if (token) classes.add(token);
    }
  };
  for (const name of names) {
    for (const value of Object.values(config.variants?.[name] ?? {})) {
      collect(value);
    }
  }
  for (const compound of config.compoundVariants ?? []) {
    const { class: value, ...conditions } = compound;
    if (names.some((name) => name in conditions)) collect(value);
  }
  const out: string[] = [];
  for (const bp of breakpoints) {
    for (const token of classes) out.push(`${bp}:${token}`);
  }
  return out;
}

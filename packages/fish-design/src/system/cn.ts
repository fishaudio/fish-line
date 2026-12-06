import { typography } from "@fishaudio/design-tokens";
import { scale } from "@fishaudio/design-tokens/scale";
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const keys = (group: keyof typeof scale, prefix = "") =>
  Object.keys(scale[group]).map((name) => `${prefix}${name}`);
const dimensions = [...keys("control", "control-"), ...keys("icon", "icon-")];
const panels = keys("panel", "panel-");
const spaces = keys("space", "space-");

// Teach tailwind-merge the preset's own keys, so `text-body-xs` is a font
// size rather than a text colour and `rounded-fish-lg` replaces `rounded-full`.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      // `border-hairline` is a width, not a border colour.
      "border-w": [{ border: ["hairline"] }],
      shadow: [
        "shadow-semantic-v2-default",
        "shadow-semantic-v2-card",
        "shadow-semantic-v2-popover",
        "shadow-semantic-v2-modal",
      ],
      "font-size": [
        {
          text: Object.keys(typography),
        },
      ],
      rounded: [{ rounded: keys("radius", "fish-") }],
      "rounded-t": [{ "rounded-t": keys("radius", "fish-") }],
      "rounded-b": [{ "rounded-b": keys("radius", "fish-") }],
      h: [{ h: dimensions }],
      "min-h": [{ "min-h": dimensions }],
      w: [{ w: [...dimensions, ...panels] }],
      "min-w": [{ "min-w": dimensions }],
      "max-w": [{ "max-w": panels }],
      size: [{ size: dimensions }],
      p: [{ p: spaces }],
      px: [{ px: spaces }],
      py: [{ py: spaces }],
      pt: [{ pt: spaces }],
      pr: [{ pr: spaces }],
      pb: [{ pb: spaces }],
      pl: [{ pl: spaces }],
      gap: [{ gap: spaces }],
      "gap-x": [{ "gap-x": spaces }],
      "gap-y": [{ "gap-y": spaces }],
      "space-x": [{ "space-x": spaces }],
      "space-y": [{ "space-y": spaces }],
      z: [{ z: keys("layer") }],
      duration: [{ duration: keys("duration") }],
      ease: [{ ease: keys("easing") }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
// The property families a recipe owns, by the utility part of a class. An
// `override` class of one family removes every recipe class of that family,
// whatever its `hover:` / `md:` / `data-[…]:` modifiers, before merging.
const FAMILIES: Array<[string, RegExp]> = [
  [
    "text-size",
    /^text-(?:body-(?:lg|md|sm|xs|micro)|head-[1-5]|display-[1-3]|label-(?:lg|md|sm)|code-(?:md|sm|xs)|xs|sm|base|lg|\d?xl|\[[\d.]+(?:px|rem|em)\])$/,
  ],
  [
    "text-color",
    /^text-(?!left$|center$|right$|justify$|start$|end$|wrap$|nowrap$|balance$|pretty$|ellipsis$|clip$)/,
  ],
  [
    "bg",
    /^bg-(?!clip-|origin-|repeat|no-repeat$|fixed$|local$|scroll$|auto$|cover$|contain$|bottom$|center$|left|right|top$|none$)/,
  ],
  ["gradient", /^(?:from|via|to)-/],
  ["h", /^h-/],
  ["min-h", /^min-h-/],
  ["max-h", /^max-h-/],
  ["p", /^p-/],
  ["px", /^px-/],
  ["py", /^py-/],
  ["pt", /^pt-/],
  ["pr", /^(?:pr|pe)-/],
  ["pb", /^pb-/],
  ["pl", /^(?:pl|ps)-/],
  ["rounded", /^rounded(?:-|$)/],
  ["border-w", /^border(?:-(?:\d|hairline|[xytblr](?:-\d)?$)|$)/],
  ["border-style", /^border-(?:solid|dashed|dotted|double|none)$/],
  ["border-color", /^border-/],
  ["shadow", /^shadow(?:-|$)/],
  ["ring", /^ring(?:-|$)/],
  ["opacity", /^opacity-/],
  [
    "font-weight",
    /^font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/,
  ],
  ["font-family", /^font-/],
  ["leading", /^leading-/],
  ["tracking", /^tracking-/],
  ["gap-x", /^gap-x-/],
  ["gap-y", /^gap-y-/],
  ["gap", /^gap-/],
  ["size", /^size-/],
];
const CHILDREN: Record<string, string[]> = {
  p: ["px", "py", "pt", "pr", "pb", "pl"],
  px: ["pl", "pr"],
  py: ["pt", "pb"],
  gap: ["gap-x", "gap-y"],
};

/** The utility after its modifiers: `hover:!bg-x` → `bg-x`; brackets may hold colons. */
function utilityOf(token: string) {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < token.length; i++) {
    const char = token[i];
    if (char === "[") depth++;
    else if (char === "]") depth--;
    else if (char === ":" && depth === 0) start = i + 1;
  }
  return token.slice(start).replace(/^!?-?/, "");
}

function familyOf(token: string) {
  const utility = utilityOf(token);
  return FAMILIES.find(([, test]) => test.test(utility))?.[0];
}

/**
 * Merge `override` classes over a recipe's classes with takeover semantics:
 * each family present in `override` (background, height, radius, …) is
 * removed from `base` across every state and breakpoint, then `override` is
 * merged. `className` keeps tailwind-merge's per-modifier merge, which only
 * replaces the base layer; this is the complete replacement for the explicit
 * `override` prop.
 */
export function cnOverride(base: string, override?: string | null) {
  if (!override) return base;
  const taken = new Set<string>();
  for (const token of override.split(/\s+/)) {
    const family = familyOf(token);
    if (!family) continue;
    taken.add(family);
    for (const child of CHILDREN[family] ?? []) taken.add(child);
  }
  const kept = base.split(/\s+/).filter((token) => {
    const family = familyOf(token);
    return !family || !taken.has(family);
  });
  return cn(kept, override);
}

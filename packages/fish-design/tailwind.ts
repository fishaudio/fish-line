import { readdirSync } from "node:fs";
import { join } from "node:path";

import { responsiveSafelist } from "./src/system/recipe";

/**
 * Breakpoint-prefixed classes for every recipe's responsive variants
 * (`size={{ base: "40", md: "48" }}` emits `md:h-12 md:px-4 …` at runtime,
 * which Tailwind cannot find in source). Add `safelist: fishDesignSafelist()` to a
 * tailwind config that compiles @fishaudio/design. Loaded by Tailwind through
 * jiti, so the TypeScript recipes can be required directly.
 */
export function fishDesignSafelist(): string[] {
  const src = join(__dirname, "src");
  const classes = new Set<string>();
  for (const dir of readdirSync(src, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    let module: Record<string, unknown>;
    try {
      module = require(join(src, dir.name, `${dir.name}.recipe.ts`));
    } catch {
      continue;
    }
    for (const value of Object.values(module)) {
      if (typeof value === "function" && "config" in value) {
        for (const cls of responsiveSafelist(value as never)) {
          classes.add(cls);
        }
      }
    }
  }
  return [...classes];
}

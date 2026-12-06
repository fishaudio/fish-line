# Fish Design tokens (`@fishaudio/design-tokens`)

The Fish Audio design tokens, vendored for Fish Line so the open-source app renders with the same colours, type and scale as the Fish Audio web product.

- `css/base-v2.css` — Base DS primitives (never consumed by components directly)
- `css/semantic-v2.css` — `semantic-v2` roles, Light in `:root`, Dark in `.dark`
- `css/fonts.css` — font family roles (`--font-heading`, `--font-body`, `--font-description`, `--font-code`)
- `tailwind-preset.ts` — Tailwind preset exposing every semantic role as a utility
  (`bg-semantic-v2-action-primary-background-default`), plus hairline border, radius,
  shadow, typography and font-family roles

This is a vendored snapshot of the Fish Audio tokens. Keep changes small and deliberate so it stays easy to refresh.

## In JavaScript

`import { tokens, readToken, breakpoints, typography } from "@fishaudio/design-tokens"` exposes the same names as data: `tokens.color.text.title` is `var(--fish-v2-text-title)` (the utility is `text-semantic-v2-text-title`), `readToken(name)` returns the computed value for canvas and charts, `breakpoints` are the Tailwind screens the recipes emit prefixes for, and `typography` lists the text styles behind `text-head-*` / `text-display-*` / `text-body-*`. The Tailwind preset is generated from the same module, so the two never drift.

## Component scale

`@fishaudio/design-tokens/scale` exports named control heights, icon sizes, panel widths, radii, layers and transition values. The Tailwind preset exposes these as CSS variables and utilities such as `h-control-lg`, `rounded-fish-md` and `z-popup`. Override a variable within a subtree to configure that value.

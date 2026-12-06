# Fish Design (`@fishaudio/design`)

The Fish Audio React component library, vendored for Fish Line. Components are built on Radix primitives and styled with Tailwind utilities that resolve to `@fishaudio/design-tokens` semantic-v2 roles, so Light and Dark themes follow the `.dark` class.

The package is consumed from source through the pnpm workspace; there is no build step.

## Use the library

```tsx
import { Button } from "@fishaudio/design/button";
import { Card, CardContent, CardHeader, CardTitle } from "@fishaudio/design/card";
```

Most components are also re-exported from the package root (`@fishaudio/design`); `drawer`, `page-layout` and `surface` are imported by subpath.

An app that compiles the library needs, in its Tailwind config:

```ts
import fishDesignTokens from "@fishaudio/design-tokens/tailwind-preset";
import { fishDesignSafelist } from "@fishaudio/design/tailwind";
import animate from "tailwindcss-animate";

export default {
  presets: [fishDesignTokens],
  safelist: fishDesignSafelist(),
  plugins: [animate],
  content: ["./index.html", "./src/**/*.{ts,tsx}", "../../packages/fish-design/src/**/*.{ts,tsx}"],
};
```

and, in its global stylesheet, the token CSS before the Tailwind layers:

```css
@import "@fishaudio/design-tokens/css/base-v2.css";
@import "@fishaudio/design-tokens/css/semantic-v2.css";
@import "@fishaudio/design-tokens/css/fonts.css";
@tailwind base;
@tailwind components;
@tailwind utilities;
```

## Layout of a component

Each component lives in `src/<name>/`:

- `<name>.tsx` and `index.ts`: behaviour and public exports.
- `<name>.recipe.ts`: the component's variants and slots as Tailwind class strings.

`src/system/` holds the shared pieces: `cn`, the recipe engine, the theme provider and the overlay layer.

Comments name the design property a prop, variant or slot comes from (for example Figma `Size`). The design files themselves are not part of this repository.

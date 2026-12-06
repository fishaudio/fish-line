import fishDesignTokens from "@fishaudio/design-tokens/tailwind-preset";
import { fishDesignSafelist } from "@fishaudio/design/tailwind";
import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

export default {
  presets: [fishDesignTokens],
  safelist: fishDesignSafelist(),
  plugins: [animate],
  content: {
    relative: true,
    files: [
      "./index.html",
      "./src/**/*.{ts,tsx}",
      "../../packages/web-ui/src/**/*.{ts,tsx}",
      "../../packages/fish-design/src/**/*.{ts,tsx}",
    ],
  },
} satisfies Config;

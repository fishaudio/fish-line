import * as React from "react";

import { CopyButton } from "../copy-button/copy-button";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  type CodeLanguage,
  type CodeToken,
  type CodeTokenKind,
  detectCodeLanguage,
  tokenizeCode,
} from "./code-block.highlight";
import {
  codeBlockRecipe,
  type CodeBlockSize,
  type CodeBlockSlot,
  type CodeBlockVariant,
  codeTokenClasses,
} from "./code-block.recipe";

export type {
  CodeBlockSize,
  CodeBlockSlot,
  CodeBlockVariant,
  CodeLanguage,
  CodeToken,
  CodeTokenKind,
};

export interface CodeBlockProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "children"
> {
  /** The text shown, as written: a payload, a prompt, a command. */
  code: string;
  /** Syntax grammar (`"auto"` default, `"bash"`, `"tsx"`, `"ts"`, `"js"`, `"json"`, `"python"`, `"css"`, or `"text"` for plain text). */
  language?: CodeLanguage;
  /** Enable lightweight synchronous syntax highlighting (default `true`; ignored when `language="text"`). */
  highlight?: boolean;
  /** Figma `Style`: `filled` (`fill/weak` inside cards, default) or `outline` (`background/weak` with `border/border` on page canvas). */
  variant?: CodeBlockVariant;
  /** Padding: `md` (16px) or `sm` (8px), for a block inside a dense panel. */
  size?: CodeBlockSize;
  /** Wrap long lines instead of scrolling sideways; for prose such as a prompt. */
  wrap?: boolean;
  /** Show a copy action in the top right corner that copies `code`. */
  copyable?: boolean;
  /** Accessible name of the copy action; defaults to the theme's, then "Copy". */
  copyLabel?: string;
  /** Per-slot class overrides. `className` targets the root; a `max-h-*` there makes the block scroll. */
  classNames?: SlotClasses<CodeBlockSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<CodeBlockSlot>;
}

export interface CodeBlockThemeConfig {
  defaultProps?: Pick<
    CodeBlockProps,
    "variant" | "size" | "copyLabel" | "language" | "highlight"
  >;
  classNames?: SlotClasses<CodeBlockSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    CodeBlock?: CodeBlockThemeConfig;
  }
}

/**
 * Preformatted text in the code face, after MUI's `HighlightedCode`: the
 * root holds the copy action and a `pre > code` that scrolls inside it, with
 * lightweight synchronous syntax highlighting for CLI, JSON, TypeScript/JSX,
 * Python and CSS snippets.
 */
const CodeBlock = React.forwardRef<HTMLDivElement, CodeBlockProps>(
  function CodeBlock(props, ref) {
    const config = useComponentConfig("CodeBlock");
    const {
      code,
      language = config.defaultProps?.language ?? "auto",
      highlight = config.defaultProps?.highlight ?? true,
      variant = config.defaultProps?.variant ?? "filled",
      size = config.defaultProps?.size ?? "md",
      wrap = false,
      copyable = false,
      copyLabel = config.defaultProps?.copyLabel ?? "Copy",
      className,
      classNames,
      override,
      ...rest
    } = props;
    const classes = codeBlockRecipe(
      { variant, size, wrap, copyable },
      {
        classNames: {
          ...config.classNames,
          ...classNames,
          root: [config.classNames?.root, classNames?.root, className]
            .filter(Boolean)
            .join(" "),
        },
        override,
      },
    );

    const highlighted = React.useMemo(() => {
      if (!highlight || language === "text" || language === "plain") {
        return { resolvedLanguage: "text" as const, tokens: null };
      }
      const result = tokenizeCode(code, language);
      if (result.language === "text") {
        return { resolvedLanguage: "text" as const, tokens: null };
      }
      return { resolvedLanguage: result.language, tokens: result.tokens };
    }, [code, highlight, language]);

    return (
      <div
        {...rest}
        ref={ref}
        data-fish-component="CodeBlock"
        data-variant={variant}
        data-size={size}
        data-language={highlighted.resolvedLanguage}
        className={classes.root}
      >
        {/* A scrolling region must be reachable from the keyboard. */}
        <pre data-slot="pre" tabIndex={0} className={classes.pre}>
          <code data-slot="code" className={classes.code}>
            {highlighted.tokens
              ? highlighted.tokens.map((token, index) =>
                  token.kind === "plain" ? (
                    <React.Fragment key={index}>{token.value}</React.Fragment>
                  ) : (
                    <span
                      key={index}
                      data-token={token.kind}
                      className={codeTokenClasses[token.kind]}
                    >
                      {token.value}
                    </span>
                  ),
                )
              : code}
          </code>
        </pre>
        {copyable ? (
          <CopyButton
            value={code}
            aria-label={copyLabel}
            data-slot="copy"
            className={classes.copy}
          />
        ) : null}
      </div>
    );
  },
);

export {
  CodeBlock,
  codeBlockRecipe,
  codeTokenClasses,
  detectCodeLanguage,
  tokenizeCode,
};

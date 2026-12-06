import { defineRecipe } from "../system/recipe";
import type { CodeTokenKind } from "./code-block.highlight";

export const codeTokenClasses: Record<
  Exclude<CodeTokenKind, "plain">,
  string
> = {
  keyword:
    "text-[color:var(--shiki-token-keyword,var(--fish-v2-accent-default))]",
  function:
    "text-[color:var(--shiki-token-function,var(--fish-v2-status-info-info-foreground))]",
  link: "text-[color:var(--shiki-token-link,var(--fish-v2-status-info-info-foreground))]",
  string:
    "text-[color:var(--shiki-token-string,var(--fish-v2-status-success-success-foreground))]",
  constant:
    "text-[color:var(--shiki-token-constant,var(--fish-v2-status-warning-warning-foreground))]",
  parameter:
    "text-[color:var(--shiki-token-parameter,var(--fish-v2-text-subtitle))]",
  punctuation:
    "text-[color:var(--shiki-token-punctuation,var(--fish-v2-text-description))]",
  comment:
    "italic text-[color:var(--shiki-token-comment,var(--fish-v2-text-helper))]",
};

/**
 * Code block recipe. The design library has no code block master; this is
 * the block drawn for payloads, prompts and commands: Code 12/20
 * in `text/body` on `fill/weak` with a `border-light` stroke, scrolling
 * inside itself with the thin `fill/medium` scrollbar the Table uses.
 */
export const codeBlockRecipe = defineRecipe({
  slots: {
    root: "relative flex min-w-0 flex-col overflow-hidden rounded-fish-lg border",
    pre: "m-0 min-h-0 flex-1 overflow-auto font-code text-body-micro leading-5 text-semantic-v2-text-body [scrollbar-color:var(--fish-v2-fill-medium)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-semantic-v2-fill-medium [&::-webkit-scrollbar]:size-1",
    code: "font-code",
    copy: "absolute right-1.5 top-1.5",
  },
  variants: {
    variant: {
      filled: {
        root: "border-semantic-v2-border-light bg-semantic-v2-fill-weak",
      },
      outline: {
        root: "border-semantic-v2-border-default bg-semantic-v2-background-weak",
      },
    },
    size: {
      sm: { pre: "p-2" },
      md: { pre: "p-4" },
    },
    wrap: {
      true: { pre: "whitespace-pre-wrap break-words" },
      false: { pre: "whitespace-pre" },
    },
    // Room for the copy action beside the first line.
    copyable: { true: { pre: "pr-10" }, false: "" },
  },
  defaultVariants: {
    variant: "filled",
    size: "md",
    wrap: false,
    copyable: false,
  },
});

type CodeBlockVariants = NonNullable<
  (typeof codeBlockRecipe)["config"]["variants"]
>;
export type CodeBlockSlot = (typeof codeBlockRecipe.slots)[number];
export type CodeBlockVariant = keyof CodeBlockVariants["variant"];
export type CodeBlockSize = keyof CodeBlockVariants["size"];

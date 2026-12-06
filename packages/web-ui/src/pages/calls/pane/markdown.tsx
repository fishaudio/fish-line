import { cn } from "@fishaudio/design/cn";
import type { ReactNode } from "react";

type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] };

const HEADING = /^(#{1,6})\s+(.*?)\s*#*$/;
const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;

/** Splits a brief into the few block kinds the pane renders. Everything else is a paragraph. */
export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];

  const flush = () => {
    if (paragraph.length > 0) blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
    paragraph = [];
  };

  for (const raw of source.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: "heading", level: heading[1].length, text: heading[2] });
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    const item = bullet ?? numbered;
    if (item) {
      flush();
      const ordered = Boolean(numbered);
      const last = blocks[blocks.length - 1];
      if (last?.kind === "list" && last.ordered === ordered) last.items.push(item[1]);
      else blocks.push({ kind: "list", ordered, items: [item[1]] });
      continue;
    }
    const last = blocks[blocks.length - 1];
    // An indented line right under a list item continues that item.
    if (paragraph.length === 0 && last?.kind === "list" && /^\s+/.test(raw)) {
      last.items[last.items.length - 1] += ` ${line.trim()}`;
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}

const INLINE = /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;
const LINK = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/;

/** Bold, inline code and plain web links; any other markup stays as typed. */
function renderInline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (!part) return null;
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) {
      return (
        <strong key={index} className="font-bold text-semantic-v2-text-title">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={index}
          className="rounded-fish-xs bg-semantic-v2-fill-default px-1 py-px font-code text-xs text-semantic-v2-text-title"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const link = LINK.exec(part);
    if (link) {
      return (
        <a
          key={index}
          href={link[2]}
          target="_blank"
          rel="noreferrer noopener"
          className="text-semantic-v2-text-title underline underline-offset-2"
        >
          {link[1]}
        </a>
      );
    }
    return part;
  });
}

/**
 * A small, safe renderer for call briefs: headings, paragraphs, bulleted and
 * numbered lists, bold and inline code. It builds React elements only, so
 * nothing in a brief can inject markup.
 */
export function Markdown({ source, className }: { source: string; className?: string }) {
  const blocks = parseMarkdown(source);
  return (
    <div
      className={cn(
        "flex flex-col gap-2 font-description text-sm leading-5 text-semantic-v2-text-body [overflow-wrap:anywhere]",
        className,
      )}
    >
      {blocks.map((block, index) => {
        if (block.kind === "heading") {
          const Tag = block.level === 1 ? "h4" : "h5";
          return (
            <Tag
              key={index}
              className={cn(
                "font-heading text-sm font-medium leading-5 text-semantic-v2-text-title",
                index > 0 && "mt-2",
              )}
            >
              {renderInline(block.text)}
            </Tag>
          );
        }
        if (block.kind === "list") {
          const Tag = block.ordered ? "ol" : "ul";
          return (
            <Tag
              key={index}
              className={cn(
                "flex flex-col gap-1 pl-[18px] marker:text-semantic-v2-text-helper",
                block.ordered ? "list-decimal marker:font-code marker:text-xs" : "list-disc",
              )}
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="pl-0.5">
                  {renderInline(item)}
                </li>
              ))}
            </Tag>
          );
        }
        return <p key={index}>{renderInline(block.text)}</p>;
      })}
    </div>
  );
}

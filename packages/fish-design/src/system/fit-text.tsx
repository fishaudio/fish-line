import * as React from "react";

import { cn } from "./cn";

/**
 * Text that may not fit goes through here; how it is handled depends on where
 * the content comes from.
 *
 * - label: short interface copy (menu items, titles, hints, buttons). Wraps to
 *   at most 2 lines; only when 2 lines still do not fit is it clipped, and the
 *   full text shows on hover. Long languages (de/ru/fr/es/pt) fit by wrapping.
 * - body: explanatory copy (a model description) or expanded content. Shown in
 *   full, never clipped.
 * - content: user or data content (prompts, file names, model names,
 *   nicknames). Clipped at `lines`; the full text shows on hover.
 * - chip: control copy that must stay on one line (a toolbar pill). Clipped to
 *   one line; the caller makes sure a tooltip or aria-label carries the full
 *   text. Consider adding a shorter translation before adding a new one.
 */
export type FitTextKind = "label" | "body" | "content" | "chip";

type Lines = 1 | 2 | 3 | 4;

// Tailwind only sees complete class names, so look them up by line count.
const clampClassName: Record<Lines, string> = {
  1: "truncate",
  2: "line-clamp-2 break-words",
  3: "line-clamp-3 break-words",
  4: "line-clamp-4 break-words",
};

const desktopClampClassName: Record<Lines, string> = {
  1: "lg:line-clamp-1",
  2: "lg:line-clamp-2",
  3: "lg:line-clamp-3",
  4: "lg:line-clamp-4",
};

const kindClassName: Record<FitTextKind, string> = {
  label: "min-w-0 whitespace-normal break-words line-clamp-2",
  body: "min-w-0 whitespace-normal break-words",
  content: "min-w-0",
  chip: "min-w-0 truncate",
};

type FitTextOwnProps = {
  kind: FitTextKind;
  /** Applies to `content` only; 1 line by default. */
  lines?: Lines;
  /** Applies to `content` only: the line count at `lg` and above. */
  desktopLines?: Lines;
  /** The full text shown on hover when clipped; optional when children is plain text. */
  fullText?: string;
  as?: "span" | "p" | "h2" | "h3" | "div";
};

export type FitTextProps = FitTextOwnProps &
  Omit<React.HTMLAttributes<HTMLElement>, keyof FitTextOwnProps>;

function textOf(children: React.ReactNode): string | undefined {
  if (typeof children === "string" || typeof children === "number") {
    return String(children);
  }
  if (Array.isArray(children)) {
    const parts = children.map(textOf);
    return parts.every((part) => part !== undefined)
      ? parts.join("")
      : undefined;
  }
  return undefined;
}

export const FitText = React.forwardRef<HTMLElement, FitTextProps>(
  (
    {
      kind,
      lines = 1,
      desktopLines,
      fullText,
      as: Component = "span",
      className,
      children,
      onMouseEnter,
      ...props
    },
    ref,
  ) => {
    const hoverText = fullText ?? textOf(children);
    const canTruncate = kind !== "body";

    return (
      <Component
        ref={ref as React.Ref<never>}
        data-fit-text={kind}
        className={cn(
          kindClassName[kind],
          kind === "content" &&
            // `truncate` does not wrap; use line-clamp-1 when `lg` opens up more lines.
            (lines === 1 && desktopLines !== undefined
              ? "line-clamp-1 break-words"
              : clampClassName[lines]),
          kind === "content" &&
            desktopLines !== undefined &&
            desktopClampClassName[desktopLines],
          className,
        )}
        // Set `title` only when the text is really clipped, so unclipped text shows no duplicate hint.
        onMouseEnter={(event: React.MouseEvent<HTMLElement>) => {
          if (canTruncate && hoverText) {
            const element = event.currentTarget;
            const clipped =
              element.scrollWidth > element.clientWidth ||
              element.scrollHeight > element.clientHeight;
            if (clipped) element.title = hoverText;
            else element.removeAttribute("title");
          }
          onMouseEnter?.(event);
        }}
        {...props}
      >
        {children}
      </Component>
    );
  },
);
FitText.displayName = "FitText";

const MenuLabelWrapContext = React.createContext(false);

/**
 * Menu items and select options inside this scope wrap (at most 2 lines).
 * Outside it they keep the design system's single-line clipped menu item.
 */
export function MenuLabelWrapProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <MenuLabelWrapContext.Provider value>
      {children}
    </MenuLabelWrapContext.Provider>
  );
}

export function useMenuLabelWrap() {
  return React.useContext(MenuLabelWrapContext);
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  const wrap = useMenuLabelWrap();
  return (
    <FitText kind={wrap ? "label" : "chip"} className="flex-1">
      {children}
    </FitText>
  );
}

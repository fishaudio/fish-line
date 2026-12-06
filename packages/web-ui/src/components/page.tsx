import { cn } from "@fishaudio/design/cn";
import { PageFrame } from "@fishaudio/design/page-layout";
import { Surface, SurfaceBody } from "@fishaudio/design/surface";
import { type ReactNode, useContext } from "react";

import { ShellTitleContext } from "./shell-title";

/**
 * The standard page: one white workspace sheet filling the frame, a heading
 * row, and a scrolling body whose content is a centred column (forms and
 * prose never stretch past `width`).
 */
export function Page({
  title,
  description,
  actions,
  width = "form",
  children,
  footer,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** `form` caps content at 800px, `wide` at 1080px. */
  width?: "form" | "wide";
  children: ReactNode;
  /** Pinned under the scrolling body (for example a save bar). */
  footer?: ReactNode;
}) {
  // Inside the shell the top bar already shows the page name as its heading, so
  // it is not repeated here; a different title (a sub-view) is a section heading.
  const shellTitle = useContext(ShellTitleContext);
  const repeated = shellTitle !== null && title === shellTitle;
  const Heading = shellTitle === null ? "h1" : "h2";
  const hasHeader = !repeated || Boolean(description) || Boolean(actions);
  return (
    <PageFrame>
      <Surface size="lg">
        <SurfaceBody>
          <div
            className={cn(
              "mx-auto flex w-full flex-col gap-6 px-5 pt-6 md:px-8",
              // Leave room for a floating footer (the save bar) below the last field.
              footer ? "pb-28" : "pb-10",
              width === "form" ? "max-w-[848px]" : "max-w-[1128px]",
            )}
          >
            {hasHeader ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  {repeated ? null : (
                    <Heading className="font-heading text-head-3 text-semantic-v2-text-title">
                      {title}
                    </Heading>
                  )}
                  {description ? (
                    <p className="max-w-[60ch] font-description text-sm leading-5 text-semantic-v2-text-description">
                      {description}
                    </p>
                  ) : null}
                </div>
                {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
              </div>
            ) : null}
            {children}
          </div>
        </SurfaceBody>
        {footer}
      </Surface>
    </PageFrame>
  );
}

/**
 * A settings section: title and explanation on the left, controls on the
 * right, a hairline between sections. Stacks below `lg`.
 */
export function Section({
  title,
  description,
  aside,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Extra content under the description in the left column (a badge, a link). */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "grid grid-cols-1 gap-4 border-t border-semantic-v2-border-light pt-6 first:border-t-0 first:pt-0 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10",
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        <h2 className="font-heading text-head-5 text-semantic-v2-text-title">{title}</h2>
        {description ? (
          <p className="font-description text-xs leading-4 text-semantic-v2-text-description">
            {description}
          </p>
        ) : null}
        {aside ? <div className="pt-2">{aside}</div> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  );
}

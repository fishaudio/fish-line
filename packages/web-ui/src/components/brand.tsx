import { cn } from "@fishaudio/design/cn";

/** The handset of the Fish Line mark, on a 32 unit grid. */
const HANDSET =
  "M6.88 9.59C6.72 10.25 6.77 11 6.81 11.69C6.85 12.38 6.96 13.08 7.13 13.75C7.31 14.43 7.59 15.07 7.86 15.72C8.13 16.36 8.42 17 8.75 17.62C9.09 18.23 9.45 18.83 9.86 19.39C10.27 19.96 10.73 20.49 11.22 20.99C11.71 21.48 12.24 21.95 12.8 22.36C13.36 22.78 13.96 23.15 14.57 23.49C15.18 23.82 15.82 24.11 16.46 24.38C17.1 24.66 17.75 24.95 18.42 25.13C19.09 25.31 19.79 25.43 20.48 25.48C21.17 25.53 21.91 25.58 22.57 25.43C23.24 25.29 23.99 25.05 24.45 24.6C24.91 24.16 25.28 23.39 25.33 22.75C25.39 22.11 25.17 21.29 24.79 20.77C24.42 20.25 23.73 19.82 23.09 19.62C22.46 19.43 21.67 19.49 21.01 19.6C20.34 19.7 19.73 20.03 19.08 20.26C18.44 20.49 17.78 21 17.14 20.97C16.51 20.94 15.85 20.44 15.27 20.07C14.69 19.7 14.14 19.24 13.65 18.75C13.15 18.26 12.69 17.72 12.31 17.14C11.92 16.56 11.4 15.92 11.34 15.29C11.29 14.65 11.75 13.97 11.97 13.33C12.2 12.69 12.58 12.09 12.71 11.43C12.83 10.76 12.89 9.98 12.71 9.34C12.53 8.7 12.14 7.98 11.64 7.58C11.13 7.19 10.32 6.93 9.68 6.96C9.04 6.99 8.26 7.32 7.79 7.76C7.32 8.2 7.04 8.94 6.88 9.59Z";

/**
 * The Fish Line mark: a phone handset with three voice bars, the last one live,
 * on an ink tile. `public/favicon.svg` carries the same drawing.
 */
export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cn(
        "inline-flex shrink-0 overflow-hidden rounded-fish-md bg-semantic-v2-action-primary-background-default text-semantic-v2-action-primary-foreground-default",
        className,
      )}
    >
      <svg viewBox="0 0 32 32" width={size} height={size} fill="currentColor">
        <path d={HANDSET} />
        <rect x="16.6" y="9.4" width="2" height="4" rx="1" />
        <rect x="20" y="6.4" width="2" height="8.6" rx="1" />
        <rect x="23.4" y="8.2" width="2" height="4.8" rx="1" className="fill-semantic-v2-accent-default" />
      </svg>
    </span>
  );
}

/** The product lockup. The attribution always reads "by Fish Audio". */
export function BrandLockup({
  size = "md",
  className,
}: {
  size?: "md" | "lg";
  className?: string;
}) {
  const large = size === "lg";
  return (
    <span className={cn("inline-flex min-w-0 items-center", large ? "gap-3" : "gap-2.5", className)}>
      <BrandMark size={large ? 40 : 28} className={large ? "rounded-fish-lg" : undefined} />
      <span className="flex min-w-0 flex-col">
        <span
          className={cn(
            "truncate font-heading font-medium text-semantic-v2-text-title",
            large ? "text-head-3" : "text-[15px] leading-5",
          )}
        >
          Fish Line
        </span>
        <span
          className={cn(
            "truncate font-description text-semantic-v2-text-description",
            large ? "text-xs leading-4" : "text-[11px] leading-[14px]",
          )}
        >
          by Fish Audio
        </span>
      </span>
    </span>
  );
}

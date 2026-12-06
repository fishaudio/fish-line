import { cn } from "@fishaudio/design/cn";

const HEIGHTS = [6, 14, 9, 12, 5];

/**
 * Five-bar voice activity glyph. `level` runs from 0 (silent) to 1; bars rest
 * as small dashes and stretch with the level. Purely decorative: pair it with
 * a text label.
 */
export function VoiceBars({
  level,
  tone = "default",
  className,
}: {
  level: number;
  tone?: "default" | "accent" | "muted";
  className?: string;
}) {
  const active = level > 0.05;
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex h-4 w-5 shrink-0 items-center justify-center gap-[2px]", className)}
    >
      {HEIGHTS.map((height, index) => {
        const scale = active ? 0.45 + level * (0.55 + ((index * 7) % 5) / 10) : 0.25;
        return (
          <span
            key={index}
            style={{ height: `${Math.max(2, Math.min(16, height * scale * 1.15))}px` }}
            className={cn(
              "block w-[2px] rounded-full transition-[height,background-color] duration-100 ease-out motion-reduce:transition-none",
              !active || tone === "muted"
                ? "bg-semantic-v2-text-disabled"
                : tone === "accent"
                  ? "bg-semantic-v2-accent-default"
                  : "bg-semantic-v2-text-title",
            )}
          />
        );
      })}
    </span>
  );
}

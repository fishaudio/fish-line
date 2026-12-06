import { cn } from "@fishaudio/design/cn";
import type { ReactNode } from "react";

import type { CallStatus } from "../lib/api";

export type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "accent";

const DOT: Record<Tone, string> = {
  success: "bg-semantic-v2-status-success-default",
  warning: "bg-semantic-v2-status-warning-default",
  danger: "bg-semantic-v2-status-danger-default",
  info: "bg-semantic-v2-status-info-default",
  neutral: "bg-semantic-v2-text-helper",
  accent: "bg-semantic-v2-accent-default",
};

/** A 6px status dot; `live` adds a soft ping ring for things happening right now. */
export function StatusDot({
  tone,
  live = false,
  className,
}: {
  tone: Tone;
  live?: boolean;
  className?: string;
}) {
  return (
    <span aria-hidden="true" className={cn("relative inline-flex size-1.5 shrink-0", className)}>
      {live ? (
        <span
          className={cn(
            "absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping",
            DOT[tone],
          )}
        />
      ) : null}
      <span className={cn("relative size-1.5 rounded-full", DOT[tone])} />
    </span>
  );
}

/** The Fish Audio table-kit pill: white pill, light border, coloured dot, 12/16 label. */
export function StatusPill({
  tone,
  live = false,
  children,
  className,
}: {
  tone: Tone;
  live?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] max-w-full shrink-0 items-center gap-[5px] rounded-full border border-semantic-v2-border-light bg-semantic-v2-elevated-default px-2 font-description text-xs leading-4 text-semantic-v2-text-body",
        className,
      )}
    >
      <StatusDot tone={tone} live={live} />
      <span className="truncate">{children}</span>
    </span>
  );
}

const CALL_STATUS: Record<CallStatus, { tone: Tone; label: string; live: boolean }> = {
  queued: { tone: "warning", label: "Dialing", live: true },
  active: { tone: "success", label: "Live", live: true },
  completed: { tone: "neutral", label: "Completed", live: false },
  failed: { tone: "danger", label: "Failed", live: false },
};

export function CallStatusPill({
  status,
  suffix,
  className,
}: {
  status: CallStatus;
  /** Extra text after the label, for example a running timer. */
  suffix?: ReactNode;
  className?: string;
}) {
  const { tone, label, live } = CALL_STATUS[status];
  return (
    <StatusPill tone={tone} live={live} className={className}>
      {label}
      {suffix ? <span className="tabular-nums"> · {suffix}</span> : null}
    </StatusPill>
  );
}

/** A quiet 22px tag for facts about a call: voice, language, direction. */
export function SoftTag({
  icon,
  children,
  className,
}: {
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] shrink-0 items-center gap-1 rounded-full bg-semantic-v2-fill-default px-2 font-description text-xs leading-4 text-semantic-v2-text-subtitle [&_svg]:size-3 [&_svg]:shrink-0",
        className,
      )}
    >
      {icon}
      <span className="truncate">{children}</span>
    </span>
  );
}

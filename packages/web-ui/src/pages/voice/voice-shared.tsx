import { cn } from "@fishaudio/design/cn";
import {
  SegmentedControl,
  SegmentedControlItem,
  type SegmentedControlSize,
} from "@fishaudio/design/segmented-control";
import type { ReactNode } from "react";

import type { Capabilities, Language, MeResponse } from "../../lib/api";

/**
 * The setup session whose samples the preview plays. It is saved once that
 * session has made the voice on the account, never when a session merely starts.
 */
const ONBOARDING_ID_KEY = "fish-line-onboarding-id";
const DISMISSED_ONBOARDING_KEY = "fish-line-dismissed-onboarding-id";

export function readOnboardingId(): string | null {
  try {
    return window.localStorage.getItem(ONBOARDING_ID_KEY) || null;
  } catch {
    return null;
  }
}

export function rememberOnboardingId(id: string): void {
  try {
    window.localStorage.setItem(ONBOARDING_ID_KEY, id);
  } catch {
    // Storage may be unavailable; the preview is then looked up for the account's current voice.
  }
}

export function readDismissedOnboardingId(): string | null {
  try {
    return window.sessionStorage.getItem(DISMISSED_ONBOARDING_KEY) || null;
  } catch {
    return null;
  }
}

export function rememberDismissedOnboardingId(id: string): void {
  try {
    window.sessionStorage.setItem(DISMISSED_ONBOARDING_KEY, id);
  } catch {
    // Storage may be unavailable; dismissal still clears the active component state.
  }
}

/**
 * Whether keyboard focus fell back to the page, as it does when the focused
 * control is removed. Only then is focus moved by hand, so it is never taken
 * from a control the person is using.
 */
export function focusIsLost(): boolean {
  const active = document.activeElement;
  return !active || active === document.body;
}

export const LANGUAGE_LABEL: Record<Language, string> = { en: "English", es: "Spanish" };

const ALL_LANGUAGES: Language[] = ["en", "es"];

export function languagesOf(capabilities: Capabilities | undefined): Language[] {
  const supported = capabilities?.supported_languages.filter((language) =>
    ALL_LANGUAGES.includes(language),
  );
  return supported && supported.length > 0 ? supported : ALL_LANGUAGES;
}

export function firstNameOf(me: MeResponse): string | null {
  return me.user.display_name?.trim().split(/\s+/)[0] || null;
}

export const rowTitleClass =
  "font-heading text-sm font-medium leading-5 text-semantic-v2-text-title";
export const bodyClass = "font-description text-sm leading-5 text-semantic-v2-text-body";
export const descriptionClass =
  "font-description text-sm leading-5 text-semantic-v2-text-description";
export const hintClass = "font-description text-xs leading-4 text-semantic-v2-text-description";
export const linkClass =
  "rounded-fish-xs font-heading text-sm font-medium leading-5 text-semantic-v2-text-title underline decoration-semantic-v2-border-default underline-offset-4 transition-colors duration-fast hover:decoration-semantic-v2-text-title focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus motion-reduce:transition-none";

/** English / Spanish as a segmented control; renders nothing when only one language is offered. */
export function LanguageControl({
  value,
  onChange,
  languages,
  label,
  size = "36",
  disabled = false,
  className,
}: {
  value: Language;
  onChange: (language: Language) => void;
  languages: Language[];
  /** Accessible name of the group, for example "Preview language". */
  label: string;
  size?: SegmentedControlSize;
  disabled?: boolean;
  className?: string;
}) {
  if (languages.length < 2) return null;
  return (
    <SegmentedControl
      aria-label={label}
      size={size}
      value={value}
      disabled={disabled}
      className={className}
      onValueChange={(next) => {
        const language = languages.find((item) => item === next);
        if (language) onChange(language);
      }}
    >
      {languages.map((language) => (
        <SegmentedControlItem key={language} value={language}>
          {LANGUAGE_LABEL[language]}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

/** A section of the screen: heading and explanation, an optional control on the right. */
export function SectionHeading({
  title,
  description,
  aside,
  id,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-4 gap-y-3", className)}>
      <div className="min-w-0 space-y-1">
        <h2 id={id} className="font-heading text-head-5 text-semantic-v2-text-title">
          {title}
        </h2>
        {description ? <p className={descriptionClass}>{description}</p> : null}
      </div>
      {aside ? <div className="flex shrink-0 items-center gap-2">{aside}</div> : null}
    </div>
  );
}

/** A 36px round tile for the icon that names a card. */
export function IconTile({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full bg-semantic-v2-fill-default text-semantic-v2-text-title [&>svg]:size-4",
        className,
      )}
    >
      {children}
    </span>
  );
}

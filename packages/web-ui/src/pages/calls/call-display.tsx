import { cn } from "@fishaudio/design/cn";
import {
  AudioLines,
  Bot,
  Languages,
  MonitorSpeaker,
  PhoneIncoming,
  PhoneOutgoing,
} from "lucide-react";

import { SoftTag } from "../../components/status";
import type { CallDirection, CallPurpose, CallSummary } from "../../lib/api";
import { formatPhone } from "../../lib/format";

export interface CallIdentity {
  /** The primary label: a saved contact's name, or the formatted number. */
  title: string;
  /** The formatted number when `title` is a name; otherwise `null`. */
  number: string | null;
  /** True when the title is a name rather than digits. */
  named: boolean;
}

/** Who a call is with. `nameOf` resolves saved contacts (see `useContactNames`). */
export function callIdentity(
  call: Pick<CallSummary, "counterparty_e164" | "direction" | "purpose">,
  nameOf: (e164: string | null | undefined) => string | null,
): CallIdentity {
  const e164 = call.counterparty_e164;
  if (!e164) {
    const title =
      call.purpose === "self_test"
        ? "Voice self-test"
        : call.purpose === "onboarding"
          ? "Voice setup"
          : call.direction === "web_dial_in"
            ? "Browser call"
            : "Unknown caller";
    return { title, number: null, named: true };
  }
  const name = nameOf(e164);
  if (name) return { title: name, number: formatPhone(e164), named: true };
  return { title: formatPhone(e164), number: null, named: false };
}

const DIRECTION_LABEL: Record<CallDirection, string> = {
  outbound: "Outbound",
  inbound: "Inbound",
  web_dial_in: "Browser",
};

export function directionLabel(direction: CallDirection): string {
  return DIRECTION_LABEL[direction];
}

/** The label for calls that are not ordinary errands; `null` for those. */
export function purposeLabel(purpose: CallPurpose): string | null {
  switch (purpose) {
    case "reception":
      return "Screened call";
    case "onboarding":
      return "Voice setup";
    case "self_test":
      return "Self-test";
    default:
      return null;
  }
}

export function DirectionIcon({
  direction,
  className,
}: {
  direction: CallDirection;
  className?: string;
}) {
  const Icon =
    direction === "inbound" ? PhoneIncoming : direction === "outbound" ? PhoneOutgoing : MonitorSpeaker;
  return (
    <Icon
      aria-label={directionLabel(direction)}
      role="img"
      className={cn("size-4 shrink-0 text-semantic-v2-text-helper", className)}
    />
  );
}

/** Which voice spoke on the call. */
export function VoiceTag({ cloned, className }: { cloned: boolean; className?: string }) {
  return (
    <SoftTag
      className={className}
      icon={cloned ? <AudioLines aria-hidden="true" /> : <Bot aria-hidden="true" />}
    >
      {cloned ? "My voice" : "Assistant voice"}
    </SoftTag>
  );
}

/** Shown only for Spanish calls; English is the unmarked default. */
export function LanguageTag({ language, className }: { language: "en" | "es"; className?: string }) {
  if (language === "en") return null;
  return (
    <SoftTag className={className} icon={<Languages aria-hidden="true" />}>
      Spanish
    </SoftTag>
  );
}

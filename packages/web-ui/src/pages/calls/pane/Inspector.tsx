import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import {
  DescriptionDetails,
  DescriptionItem,
  DescriptionList,
  DescriptionTerm,
} from "@fishaudio/design/description-list";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

import { StatusDot, type Tone } from "../../../components/status";
import type { CallDetail, MeResponse } from "../../../lib/api";
import { formatDateTime, formatDuration, formatPhone } from "../../../lib/format";
import { isLiveStatus, usePresence } from "../../../lib/queries";
import { directionLabel, purposeLabel, type CallIdentity } from "../call-display";
import { Markdown } from "./markdown";
import { questionStatus } from "./wording";

const sectionTitle = "font-heading text-head-5 text-semantic-v2-text-title";
const meta = "font-description text-xs leading-4 text-semantic-v2-text-description";

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 border-t border-semantic-v2-border-light px-4 py-5 first:border-t-0 sm:px-5"
    >
      <h3 id={id} className={sectionTitle}>
        {title}
      </h3>
      {children}
    </section>
  );
}

function PresenceItem({ label, tone, state }: { label: string; tone: Tone; state: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="text-semantic-v2-text-subtitle">{label}</span>
      <StatusDot tone={tone} />
      {state}
    </span>
  );
}

/** Who can answer a question right now. */
function Presence() {
  const presence = usePresence();
  const terminal =
    presence.cliDaemon || presence.cliInteractive
      ? { tone: "success" as const, state: presence.cliDaemon ? "Listening" : "In a session" }
      : presence.cliDaemon === null
        ? { tone: "neutral" as const, state: "Not reported" }
        : { tone: "neutral" as const, state: "Offline" };
  return (
    <p className={cn(meta, "flex flex-wrap items-center gap-x-4 gap-y-1")}>
      <PresenceItem label="This browser" tone="success" state="Online" />
      <PresenceItem label="Terminal" tone={terminal.tone} state={terminal.state} />
    </p>
  );
}

function Questions({ call }: { call: CallDetail }) {
  const newestFirst = [...call.consults].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <Section title="Questions">
      {isLiveStatus(call.status) ? <Presence /> : null}
      {newestFirst.length === 0 ? (
        <p className="font-description text-sm leading-5 text-semantic-v2-text-description">
          {call.brief_markdown?.trim()
            ? "No questions. Your agent asks when something is outside the brief."
            : "No questions. Your agent did not need to check with you on this call."}
        </p>
      ) : (
        <ul className="flex flex-col">
          {newestFirst.map((consult) => {
            const status = questionStatus(consult, call);
            return (
              <li
                key={consult.id}
                className="flex flex-col gap-1.5 border-t border-semantic-v2-border-light py-3 first:border-t-0 first:pt-0 last:pb-0"
              >
                <p className="font-description text-sm leading-5 text-semantic-v2-text-title">
                  {consult.question}
                </p>
                <p className={cn(meta, "flex flex-wrap items-center gap-x-1.5 gap-y-1")}>
                  <StatusDot tone={status.tone} live={status.state === "pending"} />
                  <span className="text-semantic-v2-text-subtitle">{status.label}</span>
                  {status.took ? (
                    <span>
                      {status.took.prefix}{" "}
                      <span className="font-code tabular-nums">{status.took.duration}</span>
                    </span>
                  ) : null}
                </p>
                {consult.reply_text || status.action ? (
                  <blockquote className="border-l-2 border-semantic-v2-border-default pl-3 font-description text-sm leading-5 text-semantic-v2-text-body">
                    {status.action ? (
                      <span className="block font-description text-xs leading-4 text-semantic-v2-text-description">
                        {status.action}
                      </span>
                    ) : null}
                    {consult.reply_text}
                  </blockquote>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

/** About twelve lines of 14/20 text. */
const COLLAPSED_BRIEF = "max-h-60";

function isLongBrief(source: string): boolean {
  const lines = source.split("\n").filter((line) => line.trim());
  // The inspector fits about 40 characters to a line.
  const wrapped = lines.reduce((total, line) => total + Math.ceil(line.length / 40), 0);
  return wrapped > 14;
}

function Brief({ source }: { source: string }) {
  const long = isLongBrief(source);
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  return (
    <Section title="Brief">
      <div className="relative">
        <div id={bodyId} className={cn(long && !open && cn(COLLAPSED_BRIEF, "overflow-hidden"))}>
          <Markdown source={source} />
        </div>
        {long && !open ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-semantic-v2-background-weak to-semantic-v2-background-weak-0"
          />
        ) : null}
      </div>
      {long ? (
        <Button
          variant="ghost"
          size="32"
          aria-expanded={open}
          aria-controls={bodyId}
          className="-ml-3 self-start"
          iconRight={
            <ChevronDown
              className={cn(
                "transition-transform duration-fast motion-reduce:transition-none",
                open && "rotate-180",
              )}
            />
          }
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Show less" : "Show full brief"}
        </Button>
      ) : null}
    </Section>
  );
}

function Details({
  call,
  me,
  identity,
}: {
  call: CallDetail;
  me: MeResponse;
  identity: CallIdentity;
}) {
  const line = me.numbers.find((number) => number.id === call.phone_number_id);
  const purpose = purposeLabel(call.purpose);
  const code = "font-code tabular-nums";
  return (
    <Section title="Details">
      <DescriptionList size="sm" classNames={{ root: "gap-2.5", term: "w-20", details: "min-h-6" }}>
        <DescriptionItem>
          <DescriptionTerm>Direction</DescriptionTerm>
          <DescriptionDetails>
            {directionLabel(call.direction)}
            {purpose ? ` · ${purpose}` : null}
          </DescriptionDetails>
        </DescriptionItem>
        {line ? (
          <DescriptionItem>
            <DescriptionTerm>Line</DescriptionTerm>
            <DescriptionDetails>
              {line.label ? `${line.label} · ` : null}
              <span className={code}>{formatPhone(line.e164)}</span>
            </DescriptionDetails>
          </DescriptionItem>
        ) : null}
        {call.counterparty_e164 ? (
          <DescriptionItem>
            <DescriptionTerm>Number</DescriptionTerm>
            <DescriptionDetails copyValue={call.counterparty_e164} copyLabel="Copy number">
              <span className={code}>{identity.number ?? formatPhone(call.counterparty_e164)}</span>
            </DescriptionDetails>
          </DescriptionItem>
        ) : null}
        <DescriptionItem>
          <DescriptionTerm>Started</DescriptionTerm>
          <DescriptionDetails>{formatDateTime(call.created_at)}</DescriptionDetails>
        </DescriptionItem>
        {!isLiveStatus(call.status) && call.duration_ms !== null ? (
          <DescriptionItem>
            <DescriptionTerm>Duration</DescriptionTerm>
            <DescriptionDetails>
              <span className={code}>{formatDuration(call.duration_ms)}</span>
            </DescriptionDetails>
          </DescriptionItem>
        ) : null}
        <DescriptionItem>
          <DescriptionTerm>Language</DescriptionTerm>
          <DescriptionDetails>{call.language === "es" ? "Spanish" : "English"}</DescriptionDetails>
        </DescriptionItem>
        <DescriptionItem>
          <DescriptionTerm>Voice</DescriptionTerm>
          <DescriptionDetails>
            {call.used_cloned_voice ? "My voice" : "Assistant voice"}
          </DescriptionDetails>
        </DescriptionItem>
        <DescriptionItem>
          <DescriptionTerm>Call ID</DescriptionTerm>
          <DescriptionDetails
            copyValue={call.id}
            copyLabel="Copy call ID"
            title={call.id}
          >
            <span className={cn(code, "block truncate")}>{call.id}</span>
          </DescriptionDetails>
        </DescriptionItem>
      </DescriptionList>
    </Section>
  );
}

/** The side column of a call: its questions, the brief it ran on, and the plain facts. */
export function Inspector({
  call,
  me,
  identity,
}: {
  call: CallDetail;
  me: MeResponse;
  identity: CallIdentity;
}) {
  return (
    <div className="flex flex-col">
      <Questions call={call} />
      {call.brief_markdown?.trim() ? <Brief source={call.brief_markdown} /> : null}
      <Details call={call} me={me} identity={identity} />
    </div>
  );
}

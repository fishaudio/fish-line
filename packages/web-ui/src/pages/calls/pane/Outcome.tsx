import { Alert, AlertDescription, AlertTitle } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import {
  DescriptionDetails,
  DescriptionItem,
  DescriptionList,
  DescriptionTerm,
} from "@fishaudio/design/description-list";
import { ArrowRight, PhoneOutgoing } from "lucide-react";
import { useId } from "react";

import { StatusPill } from "../../../components/status";
import type { CallDetail } from "../../../lib/api";
import { Link } from "../../../lib/router";
import { parseAnalysis, splitValue, type KeyFact } from "./analysis";
import { outcomeTag } from "./wording";

const subheading = "font-heading text-sm font-medium leading-5 text-semantic-v2-text-title";

function FactValue({ value }: { value: string }) {
  return (
    <>
      {splitValue(value).map((part, index) =>
        part.code ? (
          <span key={index} className="font-code tabular-nums">
            {part.text}
          </span>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

function KeyFacts({ facts }: { facts: KeyFact[] }) {
  if (facts.length === 0) return null;
  return (
    <div className="flex flex-col gap-2.5">
      <h4 className={subheading}>Key facts</h4>
      <DescriptionList
        divided
        classNames={{
          root: "divide-semantic-v2-border-light",
          item: "py-2",
          term: "w-28 sm:w-40",
        }}
      >
        {facts.map((fact, index) => (
          <DescriptionItem key={`${fact.label}-${index}`}>
            <DescriptionTerm>{fact.label}</DescriptionTerm>
            <DescriptionDetails>
              <FactValue value={fact.value} />
            </DescriptionDetails>
          </DescriptionItem>
        ))}
      </DescriptionList>
    </div>
  );
}

function FollowUps({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <h4 className={subheading}>Follow-ups</h4>
      <ul className="flex flex-col gap-1.5">
        {items.map((item, index) => (
          <li
            key={index}
            className="flex gap-2 font-description text-sm leading-5 text-semantic-v2-text-body"
          >
            <ArrowRight
              aria-hidden="true"
              className="mt-[3px] size-3.5 shrink-0 text-semantic-v2-text-helper"
            />
            <span className="min-w-0">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function callAgainHref(call: CallDetail): string | null {
  if (call.direction !== "outbound" || call.purpose !== "mission") return null;
  return `/calls/new?from=${encodeURIComponent(call.id)}`;
}

/** What a finished call achieved: the summary, then the facts and follow-ups worth keeping. */
export function Outcome({ call }: { call: CallDetail }) {
  const titleId = useId();
  const analysis = parseAnalysis(call.analysis);
  const tag = outcomeTag(analysis.outcome);
  const summary = call.summary?.trim();
  const again = callAgainHref(call);

  if (call.status === "failed") {
    return (
      <section aria-label="Outcome" className="flex flex-col gap-5">
        <Alert variant="error" icon role="status">
          {/* The alert title is an h5 element; in this pane it is a third-level heading. */}
          <AlertTitle aria-level={3}>This call did not go through</AlertTitle>
          <AlertDescription>
            <p>{summary || "Your agent could not reach the other side."}</p>
            {again ? (
              <Button
                asChild
                variant="outline"
                size="32"
                iconLeft={<PhoneOutgoing />}
                className="mb-1 mt-2.5"
              >
                <Link to={again}>Call again</Link>
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
        <KeyFacts facts={analysis.keyFacts} />
        <FollowUps items={analysis.followUps} />
      </section>
    );
  }

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <h3 id={titleId} className="font-heading text-head-5 text-semantic-v2-text-title">
            Summary
          </h3>
          {tag ? <StatusPill tone={tag.tone}>{tag.label}</StatusPill> : null}
        </div>
        {summary ? (
          <p className="whitespace-pre-line font-description text-sm leading-5 text-semantic-v2-text-title">
            {summary}
          </p>
        ) : (
          <p className="font-description text-sm leading-5 text-semantic-v2-text-description">
            No summary yet. It appears a few moments after the call ends.
          </p>
        )}
      </div>
      <KeyFacts facts={analysis.keyFacts} />
      <FollowUps items={analysis.followUps} />
    </section>
  );
}

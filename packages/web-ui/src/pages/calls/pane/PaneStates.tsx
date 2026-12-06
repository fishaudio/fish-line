import { Alert, AlertDescription, AlertTitle } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import { EmptyState } from "@fishaudio/design/empty-state";
import { Skeleton } from "@fishaudio/design/skeleton";
import { PhoneMissed } from "lucide-react";

import { errorMessage } from "../../../lib/format";
import { Link } from "../../../lib/router";

const BUBBLES: { right: boolean; width: string; height: number }[] = [
  { right: false, width: "62%", height: 60 },
  { right: true, width: "48%", height: 40 },
  { right: false, width: "40%", height: 40 },
  { right: true, width: "66%", height: 60 },
  { right: false, width: "54%", height: 40 },
];

/** The pane while a call loads: a header and a few turns, in the shape of what is coming. */
export function CallPaneSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading call"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex shrink-0 flex-col gap-3 border-b border-semantic-v2-border-light px-4 py-4 sm:px-5">
        <Skeleton width={196} height={26} />
        <div className="flex items-center gap-2">
          <Skeleton width={92} height={22} rounded="full" />
          <Skeleton width={84} height={22} rounded="full" />
          <Skeleton width={120} height={12} rounded="4" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-4 px-4 py-5 sm:px-5">
          {BUBBLES.map((bubble, index) => (
            <div key={index} className={bubble.right ? "flex justify-end" : "flex justify-start"}>
              <Skeleton width={bubble.width} height={bubble.height} rounded="16" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CallNotFound() {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-10">
      <EmptyState
        illustration={
          <span className="flex size-12 items-center justify-center rounded-full bg-semantic-v2-fill-default">
            <PhoneMissed className="size-5" />
          </span>
        }
        classNames={{ copy: "max-w-[360px]", title: "text-head-4" }}
        title="Call not found"
        description="It may have been removed, or the link is incomplete."
        action={
          <Button asChild variant="secondary" size="36">
            <Link to="/calls">Back to calls</Link>
          </Button>
        }
      />
    </div>
  );
}

export function CallLoadError({
  error,
  onRetry,
  retrying,
}: {
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 py-5 sm:px-5">
      <Alert variant="error" icon className="mx-auto max-w-[720px]">
        <AlertTitle>This call could not be loaded</AlertTitle>
        <AlertDescription>
          <p>{errorMessage(error, "Check your connection and try again.")}</p>
          <Button
            variant="outline"
            size="32"
            className="mb-1 mt-2.5"
            loading={retrying}
            onClick={onRetry}
          >
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}

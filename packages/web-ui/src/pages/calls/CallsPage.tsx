import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import { EmptyState } from "@fishaudio/design/empty-state";
import {
  ListDetail,
  ListDetailList,
  ListDetailPane,
  PageFrame,
} from "@fishaudio/design/page-layout";
import { Skeleton } from "@fishaudio/design/skeleton";
import { Surface, SurfaceBody } from "@fishaudio/design/surface";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Phone } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { CallSummary, MeResponse } from "../../lib/api";
import { queryKeys, useCalls, useLiveCalls, type PendingConsult } from "../../lib/queries";
import { Link, useLocation } from "../../lib/router";
import { CallList } from "./CallList";
import { CallPane } from "./CallPane";
import { NewCallPane } from "./NewCallPane";

/** `auto` shows the most relevant call; `new` shows the call composer. */
export type CallSelection = { kind: "auto" } | { kind: "new" } | { kind: "call"; id: string };

export interface CallsPageProps {
  me: MeResponse;
  selection: CallSelection;
}

/**
 * The call to open when the URL names none: the one waiting on the owner, else
 * the first live call, else the newest. The choice is kept once made, so the
 * pane does not jump to another call when a question is answered or a call ends.
 */
function useAutoCall(
  calls: CallSummary[] | undefined,
  liveCalls: CallSummary[],
  pendingConsults: PendingConsult[],
): string | null {
  const queryClient = useQueryClient();
  const [kept, setKept] = useState<string | null>(null);

  // A pending question is only known once the details of the live calls have arrived.
  const liveDetailsSettled = liveCalls.every((call) => {
    const state = queryClient.getQueryState(queryKeys.call(call.id));
    return state !== undefined && state.status !== "pending";
  });
  const candidate =
    calls && liveDetailsSettled
      ? (pendingConsults[0]?.call.id ?? liveCalls[0]?.id ?? calls[0]?.id ?? null)
      : null;
  const keptIsListed = kept !== null && Boolean(calls?.some((call) => call.id === kept));
  const id = keptIsListed ? kept : candidate;

  useEffect(() => {
    if (id !== null && id !== kept) setKept(id);
  }, [id, kept]);

  return id;
}

/** Stands in for a call while the list decides which one to open. */
function PaneSkeleton() {
  return (
    <div aria-busy="true" className="flex min-h-0 flex-1 flex-col gap-6 p-6">
      <div className="flex items-center gap-3">
        <Skeleton height={24} width={180} />
        <Skeleton height={22} width={64} rounded="full" />
      </div>
      <Skeleton height={72} rounded="16" />
      <div className="flex flex-col gap-4">
        <Skeleton height={56} rounded="16" className="w-3/5" />
        <Skeleton height={56} rounded="16" className="ml-auto w-1/2" />
        <Skeleton height={56} rounded="16" className="w-2/3" />
      </div>
    </div>
  );
}

function FirstCallInvite() {
  return (
    <EmptyState
      className="min-h-0 flex-1 px-6 py-12"
      classNames={{ copy: "max-w-[440px]", title: "text-head-4" }}
      title="Hand your first call to your agent"
      description="Say who to call and what to get done. You can follow the call live, answer when your agent has a question, and read the summary afterwards."
      action={
        <Button asChild iconLeft={<Phone aria-hidden="true" />}>
          <Link to="/calls/new">Place a call</Link>
        </Button>
      }
    />
  );
}

/** The calls inbox: the list on the left, one call or the composer on the right. */
export function CallsPage({ me, selection }: CallsPageProps) {
  const calls = useCalls();
  const { liveCalls, pendingConsults } = useLiveCalls();
  const { search } = useLocation();
  const autoId = useAutoCall(calls.data, liveCalls, pendingConsults);
  const waiting = useMemo(
    () => new Set(pendingConsults.map((pending) => pending.call.id)),
    [pendingConsults],
  );

  const selectedId =
    selection.kind === "call" ? selection.id : selection.kind === "auto" ? autoId : null;
  // Below `lg` there is room for one column: the list, or whatever was opened from it.
  const paneOnly = selection.kind !== "auto";

  return (
    <PageFrame>
      <Surface size="lg">
        <SurfaceBody scroll="contained">
          <ListDetail className="md:flex-col lg:flex-row">
            <ListDetailList
              className={cn(
                "gap-0 px-0 pt-0 max-md:border-b-0 md:w-auto md:border-r-0 lg:w-[360px] lg:border-r",
                paneOnly ? "max-lg:hidden" : "max-lg:flex-1",
              )}
            >
              <CallList
                calls={calls}
                waiting={waiting}
                selectedId={selectedId}
                selectedOnWideOnly={selection.kind === "auto"}
                composing={selection.kind === "new"}
              />
            </ListDetailList>
            <ListDetailPane className={cn("gap-0", paneOnly ? undefined : "max-lg:hidden")}>
              {paneOnly ? (
                <div className="flex h-11 shrink-0 items-center border-b border-semantic-v2-border-light px-2 lg:hidden">
                  <Button
                    asChild
                    variant="ghost"
                    size="32"
                    iconLeft={<ArrowLeft aria-hidden="true" />}
                  >
                    <Link to="/calls">Calls</Link>
                  </Button>
                </div>
              ) : null}
              {selection.kind === "new" ? (
                <NewCallPane key={search} me={me} />
              ) : selectedId ? (
                <CallPane key={selectedId} callId={selectedId} me={me} />
              ) : calls.data?.length === 0 ? (
                <FirstCallInvite />
              ) : calls.isError && !calls.data ? (
                <EmptyState
                  illustration={null}
                  className="min-h-0 flex-1 px-6 py-12"
                  classNames={{ title: "text-head-5" }}
                  title="No call to show"
                  description="Your calls will open here once they have loaded."
                />
              ) : (
                <PaneSkeleton />
              )}
            </ListDetailPane>
          </ListDetail>
        </SurfaceBody>
      </Surface>
    </PageFrame>
  );
}

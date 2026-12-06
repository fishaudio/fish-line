import { Alert, AlertDescription } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import { EmptyState, EmptyStateIllustration } from "@fishaudio/design/empty-state";
import { Input } from "@fishaudio/design/input";
import { SegmentedControl, SegmentedControlItem } from "@fishaudio/design/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@fishaudio/design/select";
import { Skeleton } from "@fishaudio/design/skeleton";
import { Clock, Plus, Search } from "lucide-react";
import type { UseQueryResult } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";

import { CallStatusPill, SoftTag, StatusDot, StatusPill } from "../../components/status";
import type { CallSummary } from "../../lib/api";
import {
  formatClock,
  formatDayLabel,
  formatDuration,
  formatRelativeTime,
  formatTime,
} from "../../lib/format";
import { CALL_LIST_LIMIT, isLiveStatus, useContactNames } from "../../lib/queries";
import { Link } from "../../lib/router";
import { useNow } from "../../lib/use-now";
import {
  callIdentity,
  DirectionIcon,
  LanguageTag,
  purposeLabel,
  VoiceTag,
  type CallIdentity,
} from "./call-display";

/** Secondary row text; the selected row's fill needs the darker step to stay readable. */
const rowQuiet =
  "text-semantic-v2-text-description group-aria-[current=page]:text-semantic-v2-text-subtitle";

type DirectionFilter = "all" | "inbound" | "outbound";
type StatusFilter = "any" | "live" | "completed" | "failed";

interface ListView {
  query: string;
  direction: DirectionFilter;
  status: StatusFilter;
}

const DEFAULT_VIEW: ListView = { query: "", direction: "all", status: "any" };

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "any", label: "Any status" },
  { value: "live", label: "Live" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
];

/*
 * The list's filters and scroll position live outside React: the router mounts
 * a fresh Calls screen when the route changes between the list, a call and the
 * composer, and opening a call must not reset what the list is showing. They
 * are cleared once no list is on screen any more.
 */
let view: ListView = DEFAULT_VIEW;
let savedScrollTop = 0;
let mountedLists = 0;
const viewListeners = new Set<() => void>();

function subscribeView(listener: () => void): () => void {
  viewListeners.add(listener);
  return () => {
    viewListeners.delete(listener);
  };
}

function readView(): ListView {
  return view;
}

function updateView(patch: Partial<ListView>): void {
  view = { ...view, ...patch };
  for (const listener of viewListeners) listener();
}

/** Clears the search, both filters and the remembered scroll position. */
export function resetCallListView(): void {
  savedScrollTop = 0;
  updateView(DEFAULT_VIEW);
}

function useListView(): ListView {
  useEffect(() => {
    mountedLists += 1;
    return () => {
      mountedLists -= 1;
      window.setTimeout(() => {
        if (mountedLists === 0) resetCallListView();
      }, 0);
    };
  }, []);
  return useSyncExternalStore(subscribeView, readView, readView);
}

function matchesQuery(call: CallSummary, identity: CallIdentity, query: string): boolean {
  const text = query.trim().toLowerCase();
  if (!text) return true;
  const haystack = [identity.title, identity.number ?? "", call.summary ?? ""]
    .join("\n")
    .toLowerCase();
  if (haystack.includes(text)) return true;
  // A number typed in any format: compare digits only.
  if (!/^[\d\s()+.-]+$/.test(text)) return false;
  const digits = text.replace(/\D/g, "");
  return digits.length > 0 && (call.counterparty_e164 ?? "").replace(/\D/g, "").includes(digits);
}

function matchesFilters(call: CallSummary, direction: DirectionFilter, status: StatusFilter) {
  if (direction !== "all" && call.direction !== direction) return false;
  if (status === "live") return isLiveStatus(call.status);
  if (status !== "any") return call.status === status;
  return true;
}

interface CallGroup {
  key: string;
  label: string;
  calls: CallSummary[];
}

/** Live calls first (the ones waiting on the owner at the top), then the rest by day. */
function groupCalls(
  calls: CallSummary[],
  waiting: ReadonlySet<string>,
  now: number,
): CallGroup[] {
  const sorted = [...calls].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const groups: CallGroup[] = [];
  const live = sorted.filter((call) => isLiveStatus(call.status));
  if (live.length > 0) {
    live.sort((a, b) => Number(waiting.has(b.id)) - Number(waiting.has(a.id)));
    groups.push({ key: "live", label: "Live now", calls: live });
  }
  for (const call of sorted) {
    if (isLiveStatus(call.status)) continue;
    const label = formatDayLabel(call.created_at, now);
    const last = groups[groups.length - 1];
    if (last && last.key === `day:${label}`) last.calls.push(call);
    else groups.push({ key: `day:${label}`, label, calls: [call] });
  }
  return groups;
}

/** Ticks on its own so a running call does not re-render the whole list every second. */
function ElapsedClock({ since }: { since: string }) {
  const now = useNow(1000);
  return <>{formatClock(now - new Date(since).getTime())}</>;
}

function RowSummary({ call, waiting }: { call: CallSummary; waiting: boolean }) {
  if (isLiveStatus(call.status) && waiting) {
    return (
      <span className="flex items-center gap-1.5 font-description text-sm leading-5 text-semantic-v2-text-title">
        <StatusDot tone="accent" live />
        Needs your answer
      </span>
    );
  }
  const text =
    call.status === "active"
      ? "In progress"
      : call.status === "queued"
        ? "Waiting for someone to pick up"
        : call.status === "failed"
          ? (call.summary ?? "The call did not go through.")
          : (call.summary ?? "No summary");
  return (
    <span className={cn("line-clamp-2 font-description text-sm leading-5", rowQuiet)}>{text}</span>
  );
}

function RowMeta({ call }: { call: CallSummary }) {
  const purpose = purposeLabel(call.purpose);
  return (
    <span className="flex flex-wrap items-center gap-1.5 pt-1">
      {isLiveStatus(call.status) ? (
        <CallStatusPill
          status={call.status}
          suffix={
            call.status === "active" ? (
              <span className="font-code">
                <ElapsedClock since={call.created_at} />
              </span>
            ) : undefined
          }
        />
      ) : call.status === "failed" ? (
        <StatusPill tone="danger">Failed</StatusPill>
      ) : (
        <span
          className={cn(
            "inline-flex h-[22px] items-center gap-1 pr-1 font-code text-xs leading-4 tabular-nums",
            rowQuiet,
          )}
        >
          <Clock aria-hidden="true" className="size-3.5 text-semantic-v2-text-helper" />
          {formatDuration(call.duration_ms)}
        </span>
      )}
      <VoiceTag cloned={call.used_cloned_voice} />
      <LanguageTag language={call.language} />
      {purpose ? <SoftTag>{purpose}</SoftTag> : null}
    </span>
  );
}

function CallRow({
  call,
  identity,
  waiting,
  selected,
  selectedOnWideOnly,
  now,
}: {
  call: CallSummary;
  identity: CallIdentity;
  waiting: boolean;
  selected: boolean;
  selectedOnWideOnly: boolean;
  now: number;
}) {
  const today = formatDayLabel(call.created_at, now) === "Today";
  return (
    <li>
      <Link
        to={`/calls/${call.id}`}
        aria-current={selected ? "page" : undefined}
        className={cn(
          "group flex gap-2 rounded-fish-lg px-3 py-2 transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-semantic-v2-border-inputFocus motion-reduce:transition-none",
          !selected
            ? "hover:bg-semantic-v2-fill-weak"
            : selectedOnWideOnly
              ? "max-lg:hover:bg-semantic-v2-fill-weak lg:bg-semantic-v2-fill-default"
              : "bg-semantic-v2-fill-default",
        )}
      >
        <DirectionIcon direction={call.direction} className="mt-0.5" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline gap-2">
            <span
              className={cn(
                "min-w-0 flex-1 truncate text-sm leading-5 text-semantic-v2-text-title",
                identity.named ? "font-heading font-medium" : "font-code tabular-nums",
              )}
            >
              {identity.title}
            </span>
            <time
              dateTime={call.created_at}
              className={cn("shrink-0 font-description text-xs leading-4", rowQuiet)}
            >
              {today ? formatRelativeTime(call.created_at, now) : formatTime(call.created_at)}
            </time>
          </span>
          <RowSummary call={call} waiting={waiting} />
          <RowMeta call={call} />
        </span>
      </Link>
    </li>
  );
}

function RowSkeleton() {
  return (
    <div className="flex gap-2 px-3 py-2">
      <Skeleton width={16} height={16} rounded="full" className="mt-0.5 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center justify-between gap-6 py-0.5">
          <Skeleton height={14} className="w-2/5" />
          <Skeleton height={10} width={44} rounded="4" />
        </div>
        <Skeleton height={12} rounded="4" />
        <Skeleton height={12} rounded="4" className="w-3/4" />
        <div className="flex gap-1.5 pt-0.5">
          <Skeleton height={20} width={62} rounded="full" />
          <Skeleton height={20} width={78} rounded="full" />
        </div>
      </div>
    </div>
  );
}

export interface CallListProps {
  /** The `useCalls()` query. The screen owns it so the list and the pane share one poll. */
  calls: UseQueryResult<CallSummary[]>;
  /** Ids of live calls whose agent is waiting for an answer from the owner. */
  waiting: ReadonlySet<string>;
  /** The call open in the pane, if any; its row is marked as the current page. */
  selectedId: string | null;
  /**
   * True when the screen picked the call itself. The pane is then only visible
   * in the two-column layout, so the row is highlighted only there.
   */
  selectedOnWideOnly?: boolean;
  /** True while the composer is open: the New call action is then where the user already is. */
  composing?: boolean;
}

/** The inbox column: search and the New call action, the filters, then the grouped calls. */
export function CallList({
  calls,
  waiting,
  selectedId,
  selectedOnWideOnly = false,
  composing = false,
}: CallListProps) {
  const nameOf = useContactNames();
  const now = useNow(30_000);
  const { query, direction, status } = useListView();
  const scroller = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    if (scroller.current && savedScrollTop > 0) scroller.current.scrollTop = savedScrollTop;
  }, []);

  const all = calls.data;
  const visible = (all ?? []).filter(
    (call) =>
      matchesFilters(call, direction, status) &&
      matchesQuery(call, callIdentity(call, nameOf), query),
  );
  const groups = groupCalls(visible, waiting, now);
  const empty = all !== undefined && all.length === 0;
  // The server returns the newest calls only and has no paging: a full list may not be all of them.
  const loaded = all?.length ?? 0;
  const capped = loaded >= CALL_LIST_LIMIT;
  const searching = query.trim() !== "";
  const filtering = direction !== "all" || status !== "any";
  // Older calls were not looked at, so a full list cannot say the call does not exist.
  const noMatch = capped
    ? `No match in your latest ${loaded} calls.`
    : `No calls match ${searching ? "your search" : "these filters"}.`;

  const clearView = () => {
    resetCallListView();
    // The button leaves with the empty result; the search field is the stable place to land.
    search.current?.focus();
  };

  return (
    <>
      <div className="flex shrink-0 flex-col gap-3 px-5 pb-2 pt-4">
        <div className="flex items-center gap-2">
          {empty ? null : (
            <Input
              ref={search}
              type="search"
              size="36"
              className="min-w-0 flex-1"
              iconLeft={<Search />}
              placeholder="Search calls"
              aria-label="Search calls"
              value={query}
              onChange={(event) => updateView({ query: event.target.value })}
              clearAction={{ label: "Clear search", onClear: () => updateView({ query: "" }) }}
            />
          )}
          <Button
            asChild
            size="36"
            variant={composing ? "secondary" : "primary"}
            className="ml-auto shrink-0"
            iconLeft={<Plus aria-hidden="true" />}
          >
            <Link to="/calls/new" aria-current={composing ? "page" : undefined}>
              New call
            </Link>
          </Button>
        </div>
        {empty ? null : (
          <div className="flex items-center justify-between gap-2">
            <SegmentedControl
              size="32"
              aria-label="Direction"
              value={direction}
              onValueChange={(value) => updateView({ direction: value as DirectionFilter })}
            >
              <SegmentedControlItem value="all">All</SegmentedControlItem>
              <SegmentedControlItem value="inbound">Inbound</SegmentedControlItem>
              <SegmentedControlItem value="outbound">Outbound</SegmentedControlItem>
            </SegmentedControl>
            <Select
              value={status}
              onValueChange={(value) => updateView({ status: value as StatusFilter })}
            >
              <SelectTrigger
                size="32"
                variant="borderless"
                aria-label="Status"
                className={cn(
                  "w-auto shrink-0",
                  status === "any" && "text-semantic-v2-text-description",
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end" className="min-w-40">
                {STATUS_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <nav
        ref={scroller}
        aria-label="Calls"
        aria-busy={calls.isPending}
        onScroll={(event) => {
          savedScrollTop = event.currentTarget.scrollTop;
        }}
        className="fish-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-2 pb-3"
      >
        {calls.isPending ? (
          <div className="flex flex-col gap-0.5 pt-2">
            {Array.from({ length: 6 }, (_, index) => (
              <RowSkeleton key={index} />
            ))}
          </div>
        ) : all === undefined ? (
          <div className="px-3 pt-2">
            <Alert variant="error" icon>
              <AlertDescription>
                <p>Your calls could not be loaded. Check your connection and try again.</p>
                <Button
                  variant="ghost"
                  size="32"
                  className="-ml-2 mt-1"
                  loading={calls.isFetching}
                  onClick={() => void calls.refetch()}
                >
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          </div>
        ) : empty ? (
          // With two columns the pane carries the drawing and the invitation; alone, the list does.
          <EmptyState
            illustration={<EmptyStateIllustration className="size-32" />}
            className="flex-1 px-3 pb-10"
            classNames={{
              illustration: "lg:hidden",
              title: "text-head-4 lg:text-head-5",
              action: "lg:hidden",
            }}
            title="No calls yet"
            description="Calls your agent places and answers show up here."
            action={
              <Button asChild variant="secondary" size="36">
                <Link to="/calls/new">Place a call</Link>
              </Button>
            }
          />
        ) : groups.length === 0 ? (
          <div role="status" className="flex flex-col items-center gap-1 px-3 py-10 text-center">
            <p className="font-description text-sm leading-5 text-semantic-v2-text-description">
              {noMatch}
            </p>
            <Button variant="ghost" size="32" onClick={clearView}>
              {filtering ? "Clear filters" : "Clear search"}
            </Button>
          </div>
        ) : (
          <>
            {groups.map((group) => (
              <section key={group.key} aria-label={group.label}>
                <h2 className="px-3 pb-1 pt-3 font-description text-xs leading-4 text-semantic-v2-text-description">
                  {group.label}
                </h2>
                <ul className="flex flex-col gap-0.5">
                  {group.calls.map((call) => (
                    <CallRow
                      key={call.id}
                      call={call}
                      identity={callIdentity(call, nameOf)}
                      waiting={waiting.has(call.id)}
                      selected={call.id === selectedId}
                      selectedOnWideOnly={selectedOnWideOnly}
                      now={now}
                    />
                  ))}
                </ul>
              </section>
            ))}
            {capped ? (
              <p className="px-3 pb-1 pt-4 font-description text-xs leading-4 text-semantic-v2-text-description">
                Showing your latest {loaded} calls.
              </p>
            ) : null}
          </>
        )}
      </nav>
    </>
  );
}

import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo, useRef } from "react";

import {
  fetchCapabilities,
  fetchMe,
  fetchPresence,
  fetchProfile,
  getCallDetail,
  getInboundContext,
  listCalls,
  type CallDetail,
  type CallStatus,
  type CallSummary,
  type ConsultRequestRecord,
  type PresenceResponse,
} from "./api";

export const queryKeys = {
  capabilities: ["capabilities"] as const,
  me: ["me"] as const,
  calls: ["calls"] as const,
  call: (id: string) => ["call", id] as const,
  recording: (id: string) => ["recording", id] as const,
  profile: ["profile"] as const,
  inboundContext: ["inbound-context"] as const,
  presence: ["presence"] as const,
  samples: (id: string) => ["onboarding-samples", id] as const,
};

/** A call that is still dialing or in progress. */
export function isLiveStatus(status: CallStatus): boolean {
  return status === "queued" || status === "active";
}

/** The agent waits this long for an answer before falling back (mirrors the server). */
export const CONSULT_WAIT_MS = 180_000;

export function consultExpiresAt(consult: ConsultRequestRecord): number {
  if (consult.expires_at) {
    const explicit = new Date(consult.expires_at).getTime();
    if (!Number.isNaN(explicit)) return explicit;
  }
  return new Date(consult.created_at).getTime() + CONSULT_WAIT_MS;
}

export function useCapabilities() {
  return useQuery({
    queryKey: queryKeys.capabilities,
    queryFn: fetchCapabilities,
    retry: false,
    staleTime: 5 * 60_000,
  });
}

export function useMe() {
  return useQuery({ queryKey: queryKeys.me, queryFn: fetchMe, retry: false });
}

/** The most calls the server returns in one list; the list has no paging yet. */
export const CALL_LIST_LIMIT = 100;

/**
 * The unified call list. Polls faster while any call is live, and keeps
 * polling in a background tab: these requests are also what tells the server
 * this browser can still answer a question.
 */
export function useCalls(enabled = true) {
  return useQuery({
    queryKey: queryKeys.calls,
    queryFn: () => listCalls(CALL_LIST_LIMIT),
    enabled,
    refetchInterval: (query) =>
      query.state.data?.some((call) => isLiveStatus(call.status)) ? 3000 : 8000,
    refetchIntervalInBackground: true,
  });
}

/** How long a finished call is re-read while its summary and analysis are still being written. */
const SETTLE_WINDOW_MS = 15 * 60_000;

/**
 * Client-side start timestamp for completed calls whose `ended_at` has not yet been populated by the
 * post-call webhook, so calls longer than 15 minutes still poll for their summary.
 */
const settleStartedAt = new Map<string, number>();

/** The re-read interval for a call that just ended without a summary; `false` once it has settled. */
function settleInterval(call: CallDetail): number | false {
  if (call.status !== "completed" || call.summary || call.analysis != null) {
    settleStartedAt.delete(call.id);
    return false;
  }
  let endMs: number;
  if (call.ended_at) {
    endMs = new Date(call.ended_at).getTime();
  } else {
    let seenAt = settleStartedAt.get(call.id);
    if (seenAt === undefined) {
      seenAt = Date.now();
      settleStartedAt.set(call.id, seenAt);
    }
    endMs = seenAt;
  }
  const sinceEnd = Date.now() - endMs;
  if (sinceEnd >= SETTLE_WINDOW_MS) return false;
  return sinceEnd < 2 * 60_000 ? 5000 : 20_000;
}

/**
 * One call with transcript, analysis and consults. Polls while the call is
 * live, and for a short while after it ends: the server stores the summary,
 * analysis and final transcript a few moments after the status changes.
 */
export function useCallDetail(id: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.call(id ?? ""),
    queryFn: () => getCallDetail(id as string),
    enabled: Boolean(id),
    refetchInterval: (query) => {
      const call = query.state.data;
      if (!call) return false;
      if (isLiveStatus(call.status)) return 2500;
      return settleInterval(call);
    },
  });
}

export interface PendingConsult {
  consult: ConsultRequestRecord;
  call: CallDetail;
}

/**
 * Live calls with their details, plus every question an agent is currently
 * waiting on. Mounted once in the app shell so a pending question is surfaced
 * on every screen, not only on the call's own page.
 */
export function useLiveCalls(enabled = true): {
  liveCalls: CallSummary[];
  pendingConsults: PendingConsult[];
} {
  const calls = useCalls(enabled);
  const liveCalls = useMemo(
    () => (calls.data ?? []).filter((call) => isLiveStatus(call.status)),
    [calls.data],
  );
  const details = useQueries({
    queries: liveCalls.map((call) => ({
      queryKey: queryKeys.call(call.id),
      queryFn: () => getCallDetail(call.id),
      refetchInterval: 2500,
      // A question must be noticed, and presence kept alive, with the tab in the background too.
      refetchIntervalInBackground: true,
    })),
  });
  // Detail objects change identity on every poll, so the list is keyed by content.
  const latest = useRef<(CallDetail | undefined)[]>([]);
  latest.current = details.map((query) => query.data);
  const signature = latest.current
    .map((detail) =>
      detail
        ? `${detail.id}:${detail.status}:${detail.consults.map((c) => `${c.id}=${c.status}`).join(",")}`
        : "",
    )
    .join("|");
  const pendingConsults = useMemo(() => {
    void signature;
    const pending: PendingConsult[] = [];
    for (const detail of latest.current) {
      if (!detail || !isLiveStatus(detail.status)) continue;
      for (const consult of detail.consults) {
        if (consult.status === "pending") pending.push({ consult, call: detail });
      }
    }
    return pending.sort((a, b) => consultExpiresAt(a.consult) - consultExpiresAt(b.consult));
  }, [signature]);
  return { liveCalls, pendingConsults };
}

export function useProfile() {
  return useQuery({ queryKey: queryKeys.profile, queryFn: fetchProfile });
}

export function useInboundContext() {
  return useQuery({ queryKey: queryKeys.inboundContext, queryFn: getInboundContext });
}

/**
 * Who can answer a consult right now. This tab counts as online while it is
 * open: the call list keeps polling, in the background too, and those requests
 * are what keeps web presence alive on the server. Servers without a presence
 * endpoint leave the CLI state unknown (`null`).
 */
export function usePresence(): { web: boolean; cliDaemon: boolean | null; cliInteractive: boolean | null } {
  const query = useQuery<PresenceResponse | null>({
    queryKey: queryKeys.presence,
    queryFn: () => fetchPresence().catch(() => null),
    retry: false,
    refetchInterval: (q) => (q.state.data ? 10_000 : false),
    staleTime: 10_000,
  });
  return {
    web: true,
    cliDaemon: query.data ? query.data.cli_daemon_online : null,
    cliInteractive: query.data ? query.data.cli_interactive_online : null,
  };
}

/** Maps saved VIP numbers to names so call lists read like a contact list. */
export function useContactNames(): (e164: string | null | undefined) => string | null {
  const inbound = useInboundContext();
  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const vip of inbound.data?.vip_contacts ?? []) map.set(vip.phone_e164, vip.name);
    return map;
  }, [inbound.data]);
  return (e164) => (e164 ? (names.get(e164) ?? null) : null);
}

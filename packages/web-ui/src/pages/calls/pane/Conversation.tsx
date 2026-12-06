import { Button } from "@fishaudio/design/button";
import { EmptyState } from "@fishaudio/design/empty-state";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, PhoneOutgoing } from "lucide-react";
import {
  type Ref,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";

import { StatusDot } from "../../../components/status";
import { ApiError, getCallRecording, type CallDetail } from "../../../lib/api";
import { consultExpiresAt, isLiveStatus, queryKeys } from "../../../lib/queries";
import type { CallIdentity } from "../call-display";
import { Outcome } from "./Outcome";
import { QuestionComposer } from "./QuestionComposer";
import { playableLanes, Recording, type RecordingState } from "./Recording";
import { buildTimeline, turnAt } from "./timeline";
import { Transcript } from "./Transcript";
import { useRecordingPlayer } from "./use-recording-player";
import { useStickToBottom } from "./use-stick-to-bottom";

const quietLine = "font-description text-sm leading-5 text-semantic-v2-text-description";
const divided = "border-t border-semantic-v2-border-light pt-6";

/** Recording states that mean "not yet" rather than "never". */
const PREPARING = new Set(["processing", "pending", "queued", "in_progress"]);
const RECORDING_WAIT_MS = 10 * 60_000;
/** Track links are signed for a limited time; older than this they may have expired. */
const LINKS_FRESH_MS = 5 * 60_000;

function Dialing({ identity }: { identity: CallIdentity }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-10">
      <EmptyState
        illustration={
          <span className="flex size-12 items-center justify-center rounded-full bg-semantic-v2-fill-default">
            <PhoneOutgoing className="size-5" />
          </span>
        }
        classNames={{ copy: "max-w-[360px]", title: "text-head-4" }}
        title={
          <>
            Dialing{" "}
            <span className={identity.named ? undefined : "font-code tabular-nums"}>
              {identity.title}
            </span>
          </>
        }
        description="Your agent starts when someone picks up."
      />
    </div>
  );
}

export interface ConversationHandle {
  /** Moves focus to the conversation: the place to land when a focused control goes away. */
  focus(): void;
}

/**
 * The conversation column: the outcome and recording of a finished call, the
 * transcript, and (while the agent is waiting on the owner) the question
 * composer docked underneath.
 */
export function Conversation({
  call,
  identity,
  otherLabel,
  canTransfer,
  ref,
}: {
  call: CallDetail;
  identity: CallIdentity;
  otherLabel: string;
  /** Whether the owner has a transfer number, so "Transfer to me" has somewhere to go. */
  canTransfer: boolean;
  ref?: Ref<ConversationHandle>;
}) {
  const live = isLiveStatus(call.status);
  const completed = call.status === "completed";
  const transcriptTitleId = useId();
  // The server reports a call as completed a moment before it stores `ended_at`;
  // until then the time this pane saw it finish stands in.
  const [seenEndedAt, setSeenEndedAt] = useState<number | null>(null);
  useEffect(() => {
    if (completed) setSeenEndedAt((seen) => seen ?? Date.now());
  }, [completed]);
  const endedAt = call.ended_at ? new Date(call.ended_at).getTime() : (seenEndedAt ?? Date.now());
  // An old call whose recording never became ready is not asked about forever.
  const recentlyEnded = Date.now() - endedAt < RECORDING_WAIT_MS;

  const recording = useQuery({
    queryKey: queryKeys.recording(call.id),
    queryFn: () => getCallRecording(call.id),
    enabled: completed,
    retry: false,
    staleTime: LINKS_FRESH_MS,
    // Every read returns newly signed links, and new links restart the player.
    refetchOnReconnect: false,
    // Recordings are ready a few moments after the call ends; ask again until then.
    refetchInterval: (query) => {
      const { data, error } = query.state;
      const preparing = data
        ? PREPARING.has(data.status)
        : error instanceof ApiError && error.status === 409;
      return preparing && recentlyEnded ? 5000 : false;
    },
  });
  const lanes = useMemo(
    () => playableLanes(recording.data?.tracks ?? [], otherLabel),
    [recording.data, otherLabel],
  );
  const tracks = useMemo(
    () => lanes.map((lane) => ({ urls: lane.urls, durationMs: lane.durationMs })),
    [lanes],
  );
  const player = useRecordingPlayer(tracks);

  // Playback that fails on links read a while ago has most likely met an expired
  // link: read them again, once, so pressing play again works.
  const playbackFailed = player.error !== null;
  const { dataUpdatedAt: linksReadAt, refetch: readLinksAgain } = recording;
  useEffect(() => {
    if (playbackFailed && Date.now() - linksReadAt > LINKS_FRESH_MS) void readLinksAgain();
  }, [playbackFailed, linksReadAt, readLinksAgain]);

  let recordingState: RecordingState = { kind: "ready" };
  if (recording.isPending) recordingState = { kind: "loading" };
  else if (recording.isError) recordingState = { kind: "error", error: recording.error };
  else if (lanes.length === 0) {
    recordingState = { kind: "empty", preparing: PREPARING.has(recording.data.status) };
  }
  const playable = completed && recordingState.kind === "ready" && player.duration > 0;

  const items = useMemo(() => buildTimeline(call), [call]);
  const waiting = useMemo(
    () =>
      call.status === "active"
        ? call.consults
            .filter((consult) => consult.status === "pending")
            .sort((a, b) => consultExpiresAt(a) - consultExpiresAt(b))
        : [],
    [call.consults, call.status],
  );
  const asking = waiting[0] ?? null;

  const growth = `${call.transcript.length}|${call.consults.map((c) => c.status).join(",")}|${asking?.id ?? ""}`;
  const stick = useStickToBottom(live, growth);
  const scroller = stick.ref;
  useImperativeHandle(
    ref,
    () => ({ focus: () => scroller.current?.focus({ preventScroll: true }) }),
    [scroller],
  );

  // When the call ends the outcome appears at the top; bring it into view.
  const wasLive = useRef(live);
  useEffect(() => {
    if (wasLive.current && !live) scroller.current?.scrollTo({ top: 0 });
    wasLive.current = live;
  }, [live, scroller]);

  const { playFrom } = player;
  const seekToTurn = useCallback((offsetMs: number) => playFrom(offsetMs / 1000), [playFrom]);
  const hearing = playable && (player.playing || player.currentTime > 0);
  const activeIndex = hearing ? turnAt(call, player.currentTime) : null;

  const transcript =
    items.length > 0 ? (
      <Transcript
        call={call}
        items={items}
        otherLabel={otherLabel}
        composingId={asking?.id ?? null}
        activeIndex={activeIndex}
        onSeek={playable ? seekToTurn : undefined}
      />
    ) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scroller}
          // A tab stop so the conversation can be scrolled from the keyboard; it
          // also takes focus when the composer leaves.
          tabIndex={0}
          role="region"
          aria-label="Conversation"
          onScroll={stick.onScroll}
          className="fish-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-semantic-v2-border-inputFocus"
        >
          <div className="mx-auto flex min-h-full w-full max-w-[720px] flex-col gap-6 px-4 py-5 sm:px-5">
            {live ? null : <Outcome call={call} />}

            {completed ? (
              <div className={divided}>
                <Recording
                  state={recordingState}
                  lanes={lanes}
                  player={player}
                  onRetry={() => void recording.refetch()}
                  retrying={recording.isFetching}
                />
              </div>
            ) : null}

            {completed ? (
              <section aria-labelledby={transcriptTitleId} className={`flex flex-col gap-4 ${divided}`}>
                <h3
                  id={transcriptTitleId}
                  className="font-heading text-head-5 text-semantic-v2-text-title"
                >
                  Transcript
                </h3>
                {transcript ?? <p className={quietLine}>No transcript for this call</p>}
              </section>
            ) : null}

            {call.status === "queued" ? <Dialing identity={identity} /> : null}

            {call.status === "active" ? (
              <div
                role="log"
                aria-label="Live transcript"
                aria-live="polite"
                // Reads from the top down, like the finished transcript; once it fills
                // the pane the view follows the newest turn.
                className="flex flex-col gap-5"
              >
                {transcript ?? (
                  <p className={`${quietLine} text-center`}>
                    Connected. The transcript starts with the first words.
                  </p>
                )}
                <p className="flex items-center justify-center gap-2 font-description text-xs leading-4 text-semantic-v2-text-description">
                  <StatusDot tone="success" live />
                  Live transcript
                </p>
              </div>
            ) : null}
          </div>
        </div>

        {live && !stick.atBottom ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <span className="pointer-events-auto rounded-full bg-semantic-v2-elevated-strong shadow-semantic-v2-popover">
              <Button
                variant="outline"
                size="32"
                iconLeft={<ArrowDown />}
                onClick={() => stick.scrollToBottom(true)}
              >
                Jump to latest
              </Button>
            </span>
          </div>
        ) : null}
      </div>

      {asking ? (
        <QuestionComposer
          consult={asking}
          moreCount={waiting.length - 1}
          canTransfer={canTransfer}
          onAnswered={() => scroller.current?.focus({ preventScroll: true })}
        />
      ) : null}
    </div>
  );
}

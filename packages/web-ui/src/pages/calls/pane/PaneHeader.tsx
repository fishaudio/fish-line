import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import { useClipboard } from "@fishaudio/design/copy-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@fishaudio/design/dropdown-menu";
import { Copy, Ellipsis, Headphones, PanelRight, PhoneOff, PhoneOutgoing } from "lucide-react";
import type { Ref } from "react";

import { CallStatusPill, SoftTag } from "../../../components/status";
import type { CallDetail } from "../../../lib/api";
import { formatClock, formatDateTime, formatDuration } from "../../../lib/format";
import { notify } from "../../../lib/notify";
import { isLiveStatus } from "../../../lib/queries";
import { Link } from "../../../lib/router";
import { useNow } from "../../../lib/use-now";
import {
  DirectionIcon,
  LanguageTag,
  VoiceTag,
  directionLabel,
  purposeLabel,
  type CallIdentity,
} from "../call-display";

const metaText = "font-description text-xs leading-4 text-semantic-v2-text-description";
/** The status as it is read out when it changes; "live" is the word the pill uses too. */
const STATUS_SPOKEN: Record<CallDetail["status"], string> = {
  queued: "Dialing",
  active: "Call is live",
  completed: "Call completed",
  failed: "Call failed",
};
// The ghost destructive label is too light for body-size text on a white sheet;
// the danger foreground role keeps the meaning and passes contrast in both themes.
const DANGER_TEXT = "text-semantic-v2-status-danger-foreground";
// A ghost button leading the action row (stacked layout) lines its icon up with the title.
const LEADING_GHOST = "first:-ml-2.5";

function ElapsedPill({ call }: { call: CallDetail }) {
  const now = useNow(1000);
  const elapsed = Math.max(0, now - new Date(call.created_at).getTime());
  return (
    <CallStatusPill
      status={call.status}
      suffix={<span className="font-code">{formatClock(elapsed)}</span>}
    />
  );
}

function MoreMenu({ callId }: { callId: string }) {
  const { copy } = useClipboard();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="36" iconOnly aria-label="More actions">
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          iconLeft={<Copy />}
          onSelect={() => {
            void copy(callId).then((copied) => {
              if (copied) notify.success("Call ID copied");
              else notify.error("Copying was blocked by the browser. The ID is under Details.");
            });
          }}
        >
          Copy call ID
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Who the call is with, where it stands, and what can be done about it right now. */
export function PaneHeader({
  call,
  identity,
  listening,
  canListen,
  listenButtonRef,
  onToggleListen,
  onEnd,
  onOpenDetails,
}: {
  call: CallDetail;
  identity: CallIdentity;
  listening: boolean;
  /** False once the server has said it has no live audio to offer. */
  canListen: boolean;
  /** The "Listen live" button: where focus returns when the listen bar goes away. */
  listenButtonRef?: Ref<HTMLButtonElement>;
  onToggleListen: () => void;
  onEnd: () => void;
  onOpenDetails: () => void;
}) {
  const live = isLiveStatus(call.status);
  const purpose = purposeLabel(call.purpose);
  const canCallAgain = call.direction === "outbound" && call.purpose === "mission";

  return (
    <header className="flex shrink-0 flex-col gap-3 border-b border-semantic-v2-border-light px-4 py-4 sm:px-5 [@container(min-width:720px)]:flex-row [@container(min-width:720px)]:items-start [@container(min-width:720px)]:justify-between [@container(min-width:720px)]:gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h2
            className={cn(
              "min-w-0 truncate text-head-4 text-semantic-v2-text-title",
              identity.named ? "font-heading" : "font-code tabular-nums",
            )}
          >
            {identity.title}
          </h2>
          {identity.number ? (
            <span className="shrink-0 font-code text-sm leading-5 tabular-nums text-semantic-v2-text-description">
              {identity.number}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          {live ? <ElapsedPill call={call} /> : <CallStatusPill status={call.status} />}
          {/* Read out when the status changes; the ticking timer stays out of it. */}
          <span role="status" className="sr-only">
            {STATUS_SPOKEN[call.status]}
          </span>
          <SoftTag
            icon={
              <span aria-hidden="true" className="inline-flex">
                <DirectionIcon direction={call.direction} className="text-current" />
              </span>
            }
          >
            {directionLabel(call.direction)}
          </SoftTag>
          {purpose ? <SoftTag>{purpose}</SoftTag> : null}
          <VoiceTag cloned={call.used_cloned_voice} />
          <LanguageTag language={call.language} />
          <span className={metaText}>
            {formatDateTime(call.created_at)}
            {!live && call.duration_ms !== null ? (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-code tabular-nums">{formatDuration(call.duration_ms)}</span>
              </>
            ) : null}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        {call.status === "active" ? (
          <>
            {canListen ? (
              <Button
                ref={listenButtonRef}
                variant="outline"
                size="36"
                iconLeft={<Headphones />}
                selected={listening}
                aria-pressed={listening}
                onClick={onToggleListen}
              >
                Listen live
              </Button>
            ) : null}
            <Button
              variant="ghost"
              destructive
              size="36"
              className={cn(DANGER_TEXT, LEADING_GHOST)}
              iconLeft={<PhoneOff />}
              onClick={onEnd}
            >
              End call
            </Button>
          </>
        ) : null}
        {call.status === "queued" ? (
          <Button
            variant="ghost"
            destructive
            size="36"
            className={cn(DANGER_TEXT, LEADING_GHOST)}
            iconLeft={<PhoneOff />}
            onClick={onEnd}
          >
            Cancel call
          </Button>
        ) : null}
        {/* A failed call offers this next to its reason, in the outcome. */}
        {call.status === "completed" && canCallAgain ? (
          <Button asChild variant="outline" size="36" iconLeft={<PhoneOutgoing />}>
            <Link to={`/calls/new?from=${encodeURIComponent(call.id)}`}>Call again</Link>
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="36"
          iconLeft={<PanelRight />}
          className={cn(LEADING_GHOST, "[@container(min-width:800px)]:hidden")}
          onClick={onOpenDetails}
        >
          Details
        </Button>
        {!live ? <MoreMenu callId={call.id} /> : null}
      </div>
    </header>
  );
}

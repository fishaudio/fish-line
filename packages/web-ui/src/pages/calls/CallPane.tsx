import { ConfirmModal } from "@fishaudio/design/dialog";
import { Drawer, DrawerContent } from "@fishaudio/design/drawer";
import { SplitPanel, SplitPanelAside, SplitPanelMain } from "@fishaudio/design/page-layout";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { ApiError, endCall, type CallDetail, type MeResponse } from "../../lib/api";
import { notify } from "../../lib/notify";
import { queryKeys, useCallDetail, useContactNames } from "../../lib/queries";
import { callIdentity } from "./call-display";
import { Conversation, type ConversationHandle } from "./pane/Conversation";
import { Inspector } from "./pane/Inspector";
import { ListenBar } from "./pane/ListenBar";
import { PaneHeader } from "./pane/PaneHeader";
import { CallLoadError, CallNotFound, CallPaneSkeleton } from "./pane/PaneStates";
import { useListenLive } from "./pane/use-listen-live";
import { otherPartyLabel } from "./pane/wording";

export interface CallPaneProps {
  callId: string;
  me: MeResponse;
}

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function CallView({ call, me }: { call: CallDetail; me: MeResponse }) {
  const queryClient = useQueryClient();
  const nameOf = useContactNames();
  const identity = callIdentity(call, nameOf);
  const otherLabel = otherPartyLabel(call, nameOf(call.counterparty_e164));
  const listen = useListenLive(call.id, call.status);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const [ending, setEnding] = useState(false);
  const conversation = useRef<ConversationHandle>(null);
  const listenButton = useRef<HTMLButtonElement>(null);
  // The drawer and the confirmation open from state, not from a trigger, so the
  // control that opened them is remembered and given focus back by hand.
  const opener = useRef<HTMLElement | null>(null);

  const dialing = call.status === "queued";
  const inspector = <Inspector call={call} me={me} identity={identity} />;

  const rememberOpener = () => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  };

  const returnFocus = (event: Event) => {
    event.preventDefault();
    const target = opener.current;
    opener.current = null;
    if (target?.isConnected) {
      target.focus();
      if (document.activeElement === target) return;
    }
    // The opener is gone (the call ended) or hidden (the layout changed).
    conversation.current?.focus();
  };

  const end = async () => {
    setEnding(true);
    try {
      await endCall(call.id);
      // The header actions change once the call is over; the conversation is what stays.
      opener.current = null;
    } catch (error) {
      notify.error(error, "The call could not be ended. Try again.");
    } finally {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.call(call.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.calls }),
      ]);
      setEnding(false);
      setConfirmingEnd(false);
    }
  };

  const stopListening = () => {
    listen.stop();
    // The bar goes away with the button that was pressed. "Listen live" is where it
    // came from; on a server without live audio that button leaves too.
    if (listen.unavailable || !listenButton.current) conversation.current?.focus();
    else listenButton.current.focus();
  };

  return (
    // The pane is a size container: its layout follows its own width, not the window's.
    <div className="flex min-h-0 flex-1 flex-col [container-type:inline-size]">
      <PaneHeader
        call={call}
        identity={identity}
        listening={listen.phase !== "off"}
        // Stays while its message is on screen, so focus is not pulled from under the click.
        canListen={!listen.unavailable || listen.phase !== "off"}
        listenButtonRef={listenButton}
        onToggleListen={listen.phase === "off" ? listen.start : stopListening}
        onEnd={() => {
          rememberOpener();
          setConfirmingEnd(true);
        }}
        onOpenDetails={() => {
          rememberOpener();
          setDetailsOpen(true);
        }}
      />
      {listen.phase !== "off" ? (
        <ListenBar
          phase={listen.phase}
          error={listen.error}
          levels={listen.levels}
          muted={listen.muted}
          soundBlocked={listen.soundBlocked}
          otherLabel={otherLabel}
          onMutedChange={listen.setMuted}
          onTurnOnSound={listen.turnOnSound}
          onStop={stopListening}
          onRetry={listen.unavailable ? undefined : listen.start}
        />
      ) : null}

      <SplitPanel>
        <SplitPanelMain className="gap-0">
          <Conversation
            ref={conversation}
            call={call}
            identity={identity}
            otherLabel={otherLabel}
            canTransfer={Boolean(me.user.personal_phone_e164)}
          />
        </SplitPanelMain>
        <SplitPanelAside
          asChild
          aria-label="Call details"
          className="fish-scrollbar hidden w-80 flex-none gap-0 overflow-y-auto overscroll-contain [@container(min-width:800px)]:flex"
        >
          <aside>{inspector}</aside>
        </SplitPanelAside>
      </SplitPanel>

      <Drawer open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DrawerContent
          size="360"
          title="Call details"
          // Lines the title up with the section headings under it.
          classNames={{ header: "sm:pl-5" }}
          onCloseAutoFocus={returnFocus}
        >
          {inspector}
        </DrawerContent>
      </Drawer>

      <ConfirmModal
        open={confirmingEnd}
        onClose={() => setConfirmingEnd(false)}
        onCloseAutoFocus={returnFocus}
        danger
        loading={ending}
        title={dialing ? "Cancel this call?" : "End this call?"}
        description={
          dialing
            ? "Your agent stops dialing and nobody is reached."
            : "Your agent stops talking and hangs up right away."
        }
        confirmText={dialing ? "Cancel call" : "End call"}
        cancelText={dialing ? "Keep dialing" : "Keep going"}
        onConfirm={() => void end()}
      />
    </div>
  );
}

/** Everything about one call: live monitor while it runs, the record afterwards. */
export function CallPane({ callId, me }: CallPaneProps) {
  const detail = useCallDetail(callId);

  if (detail.data) return <CallView key={detail.data.id} call={detail.data} me={me} />;
  // A missing call is final: say so at once instead of waiting out the retries.
  if (isNotFound(detail.error) || isNotFound(detail.failureReason)) return <CallNotFound />;
  if (detail.isError) {
    return (
      <CallLoadError
        error={detail.error}
        retrying={detail.isFetching}
        onRetry={() => void detail.refetch()}
      />
    );
  }
  return <CallPaneSkeleton />;
}

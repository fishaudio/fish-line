import { Button } from "@fishaudio/design/button";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Page } from "../../components/page";
import type { Capabilities, MeResponse } from "../../lib/api";
import { HomeView } from "./HomeView";
import { SetupView } from "./SetupView";
import { focusIsLost } from "./voice-shared";

export interface VoicePageProps {
  me: MeResponse;
  capabilities?: Capabilities;
}

const SETUP_DESCRIPTION =
  "Have a two-minute conversation with your agent. It collects the details it needs for calls and, with your consent, clones your voice.";

/**
 * One screen, two views: with a cloned voice it opens on the voice (hear it,
 * test it, switch it on or off); without one it is the setup itself.
 */
export function VoicePage({ me, capabilities }: VoicePageProps) {
  // A voice finished here is shown right away, before the account refresh lands.
  const [createdVoiceId, setCreatedVoiceId] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [recordingAgain, setRecordingAgain] = useState(false);
  const voiceId = me.user.default_voice_id ?? createdVoiceId;
  const showingVoice = Boolean(voiceId || finished) && !recordingAgain;

  // Switching views removes the button that was pressed; focus then starts at the new view.
  const shown = useRef(showingVoice);
  useEffect(() => {
    if (shown.current === showingVoice) return;
    shown.current = showingVoice;
    if (focusIsLost()) document.getElementById("main")?.focus();
  }, [showingVoice]);

  if (showingVoice) {
    return (
      <Page
        title="Voice"
        description="Your agent speaks in your voice. Hear it, test it live, or record it again."
      >
        <HomeView
          me={me}
          voiceId={voiceId}
          capabilities={capabilities}
          onRecordAgain={() => setRecordingAgain(true)}
        />
      </Page>
    );
  }

  return (
    <Page
      title={voiceId ? "Record your voice again" : "Set up your voice"}
      description={SETUP_DESCRIPTION}
      actions={
        voiceId ? (
          <Button
            variant="ghost"
            size="36"
            iconLeft={<ArrowLeft />}
            className="max-sm:-ml-2.5"
            onClick={() => setRecordingAgain(false)}
          >
            Back to voice
          </Button>
        ) : null
      }
    >
      <SetupView
        me={me}
        capabilities={capabilities}
        resumeLatest={!voiceId}
        onDone={(newVoiceId) => {
          setCreatedVoiceId(newVoiceId);
          setFinished(true);
          setRecordingAgain(false);
        }}
      />
    </Page>
  );
}

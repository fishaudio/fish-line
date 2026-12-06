import { Alert, AlertDescription } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import { Card } from "@fishaudio/design/card";
import { CopyButton } from "@fishaudio/design/copy-button";
import { Input } from "@fishaudio/design/input";
import { SegmentedControl, SegmentedControlItem } from "@fishaudio/design/segmented-control";
import { Switch } from "@fishaudio/design/switch";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AudioLines, Mic, PhoneIncoming } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { StatusDot, StatusPill } from "../../components/status";
import {
  ApiError,
  endCall,
  getOnboardingSamples,
  patchMe,
  startTestCallPhone,
  startTestCallWeb,
  type Capabilities,
  type Language,
  type MeResponse,
  type OnboardingSamplesResponse,
  type TestCallPhoneResponse,
  type TestCallWebResponse,
  type VoiceMode,
} from "../../lib/api";
import {
  errorMessage,
  formatPhone,
  formatPhoneInternational,
  parsePhone,
} from "../../lib/format";
import { notify } from "../../lib/notify";
import { queryKeys } from "../../lib/queries";
import { Link } from "../../lib/router";
import { LiveCallPanel } from "./LiveCallPanel";
import { PreviewBody, PreviewSkeleton } from "./VoicePreview";
import {
  bodyClass,
  descriptionClass,
  firstNameOf,
  focusIsLost,
  hintClass,
  IconTile,
  LanguageControl,
  languagesOf,
  linkClass,
  readOnboardingId,
  rowTitleClass,
  SectionHeading,
} from "./voice-shared";

// ---------------------------------------------------------------------------
// Your voice
// ---------------------------------------------------------------------------

function YourVoiceCard({
  me,
  voiceId,
  onRecordAgain,
}: {
  me: MeResponse;
  voiceId: string | null;
  onRecordAgain: () => void;
}) {
  const queryClient = useQueryClient();
  const switchId = useId();
  const firstName = firstNameOf(me);
  const saved = me.user.voice_clone_enabled;
  const [enabled, setEnabled] = useState(saved);
  const inFlight = useRef(0);

  useEffect(() => {
    if (inFlight.current === 0) setEnabled(saved);
  }, [saved]);

  const toggle = async (next: boolean) => {
    setEnabled(next);
    inFlight.current += 1;
    try {
      await patchMe({ voice_clone_enabled: next });
    } catch (error) {
      if (inFlight.current === 1) setEnabled(!next);
      notify.error(error, "Your default voice could not be changed. Try again.");
    } finally {
      inFlight.current -= 1;
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    }
  };

  return (
    <Card aria-labelledby={`${switchId}-name`} role="region">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-5">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-full bg-semantic-v2-fill-default text-semantic-v2-text-title"
        >
          <AudioLines className="size-5" />
        </span>
        <div className="min-w-[184px] flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2
              id={`${switchId}-name`}
              className="truncate font-heading text-head-4 text-semantic-v2-text-title"
            >
              {firstName ? `${firstName}'s voice` : "Your voice"}
            </h2>
            <StatusPill tone="success">Ready</StatusPill>
          </div>
          {voiceId ? (
            <div className="flex min-w-0 items-center gap-1">
              <span className="truncate font-code text-xs leading-5 tabular-nums text-semantic-v2-text-description">
                {voiceId}
              </span>
              <CopyButton
                value={voiceId}
                aria-label="Copy voice ID"
                copiedLabel="Voice ID copied"
              />
            </div>
          ) : null}
        </div>
        <Button variant="outline" size="36" iconLeft={<Mic />} onClick={onRecordAgain}>
          Record again
        </Button>
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-semantic-v2-border-light px-5 py-4">
        <div className="min-w-0 space-y-0.5">
          <label htmlFor={switchId} className={`block ${rowTitleClass}`}>
            Use my voice by default
          </label>
          <p id={`${switchId}-hint`} className={hintClass}>
            When off, calls use the assistant voice unless you pick My voice for a call.
          </p>
        </div>
        <Switch
          id={switchId}
          aria-describedby={`${switchId}-hint`}
          checked={enabled}
          onCheckedChange={(next) => void toggle(next)}
        />
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Preview
// ---------------------------------------------------------------------------

type Preview =
  | { kind: "samples"; samples: OnboardingSamplesResponse }
  /** The session remembered here cloned the voice, and no samples came of it. */
  | { kind: "not_made" }
  /** No samples were found from this device; the session that has them is remembered elsewhere. */
  | { kind: "elsewhere" };

const PREVIEW_NOT_MADE = "The preview for this voice could not be made. Record again to make one.";
const PREVIEW_ELSEWHERE =
  "The preview is available on the device where you recorded your voice. " +
  "Record again to make one here.";

/**
 * The samples of the setup session remembered on this device, else of the
 * voice already on the account. Only newer servers answer for "current", so
 * finding nothing here does not mean the voice has no preview.
 */
async function loadPreview(remembered: string | null): Promise<Preview> {
  const ids = remembered && remembered !== "current" ? [remembered, "current"] : ["current"];
  let notMade = false;
  for (const id of ids) {
    try {
      const samples = await getOnboardingSamples(id);
      if (samples.en_url || samples.es_url) return { kind: "samples", samples };
      if (id === remembered && samples.voice_clone_status === "ready") notMade = true;
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw error;
    }
  }
  return { kind: notMade ? "not_made" : "elsewhere" };
}

function PreviewSection({ languages }: { languages: Language[] }) {
  const [language, setLanguage] = useState<Language>(languages[0]);
  const [remembered] = useState(readOnboardingId);
  const preview = useQuery({
    queryKey: queryKeys.samples(remembered ?? "current"),
    queryFn: () => loadPreview(remembered),
    retry: false,
    staleTime: 60_000,
  });
  const samples = preview.data?.kind === "samples" ? preview.data.samples : null;

  return (
    <section aria-labelledby="voice-preview-title" className="flex flex-col gap-4">
      <SectionHeading
        id="voice-preview-title"
        title="Preview"
        description="A 30-second sample call in your voice."
        aside={
          samples ? (
            <LanguageControl
              label="Preview language"
              value={language}
              onChange={setLanguage}
              languages={languages}
            />
          ) : null
        }
      />
      {preview.isPending ? (
        <PreviewSkeleton />
      ) : preview.isError ? (
        <Alert variant="error" icon>
          <AlertDescription>
            <p>The preview could not be loaded.</p>
            <Button
              variant="ghost"
              size="32"
              className="-ml-2 mt-1"
              onClick={() => void preview.refetch()}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : samples ? (
        <PreviewBody
          samples={{ en: samples.en_url, es: samples.es_url }}
          language={language}
          scenario={samples.scenario}
        />
      ) : (
        <p className={descriptionClass}>
          {preview.data.kind === "not_made" ? PREVIEW_NOT_MADE : PREVIEW_ELSEWHERE}
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Test it live
// ---------------------------------------------------------------------------

function TestCard({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <Card role="group" aria-labelledby={titleId} className="flex min-w-0 flex-col gap-4 p-5">
      <div className="flex items-center gap-3">
        <IconTile>{icon}</IconTile>
        <div className="min-w-0">
          <h3 id={titleId} className={rowTitleClass}>
            {title}
          </h3>
          <p className={hintClass}>{description}</p>
        </div>
      </div>
      {children}
    </Card>
  );
}

/** A quiet strip under a card's controls for what just happened. */
function Outcome({ children, live = false }: { children: ReactNode; live?: boolean }) {
  return (
    <p
      role="status"
      className={`flex items-start gap-2.5 rounded-fish-lg bg-semantic-v2-fill-weak px-3 py-2.5 ${bodyClass}`}
    >
      {live ? <StatusDot tone="warning" live className="mt-[7px]" /> : null}
      <span className="min-w-0">{children}</span>
    </p>
  );
}

const errorClass =
  "font-description text-xs leading-4 text-semantic-v2-status-danger-foreground";

interface TestOptions {
  language: Language;
  voiceMode: VoiceMode;
}

function PhoneTestCard({
  me,
  capabilities,
  options,
}: {
  me: MeResponse;
  capabilities?: Capabilities;
  options: TestOptions;
}) {
  const queryClient = useQueryClient();
  const willAutoProvision = !capabilities?.has_onboarding_number && me.numbers.length === 0;
  const [phone, setPhone] = useState(() =>
    me.user.personal_phone_e164 ? formatPhoneInternational(me.user.personal_phone_e164) : "",
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState<TestCallPhoneResponse | null>(null);
  const errorId = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const e164 = parsePhone(phone);
    if (!e164) {
      setError("Enter a full phone number with its area code, for example (415) 555-0123.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const call = await startTestCallPhone({
        phone_e164: e164,
        language: options.language,
        voice_mode: options.voiceMode,
      });
      setPlaced(call);
      void queryClient.invalidateQueries({ queryKey: queryKeys.calls });
      if (call.provisioned_number_e164) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      }
    } catch (reason) {
      setPlaced(null);
      setError(errorMessage(reason, "The call could not be placed. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <TestCard icon={<PhoneIncoming />} title="Call my phone" description="Your agent rings your mobile.">
      <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Input
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            aria-label="Your mobile"
            placeholder="(415) 555-0123"
            value={phone}
            invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            classNames={{ input: "font-code tabular-nums" }}
            onChange={(event) => {
              setPhone(event.target.value);
              if (error) setError(null);
            }}
          />
          <Button type="submit" variant="secondary" loading={busy} className="shrink-0">
            Call me
          </Button>
        </div>
        {willAutoProvision && !error ? (
          <p className={hintClass}>
            No number yet — this will automatically buy and assign a US number for your line.
          </p>
        ) : null}
        {error ? (
          <p id={errorId} role="alert" className={errorClass}>
            {error}
          </p>
        ) : null}
      </form>
      {placed ? (
        <Outcome live>
          Calling{" "}
          <span className="font-code text-[13px] tabular-nums text-semantic-v2-text-title">
            {formatPhone(placed.to_e164)}
          </span>
          . Pick up to talk with your agent.{" "}
          <Link to={`/calls/${placed.call_id}`} className={linkClass}>
            Open call
          </Link>
        </Outcome>
      ) : null}
    </TestCard>
  );
}

type BrowserTest =
  | { phase: "idle" }
  | { phase: "starting" }
  | { phase: "live"; call: TestCallWebResponse }
  | { phase: "ended"; callId: string };

function BrowserTestCard({
  options,
  onLiveChange,
}: {
  options: TestOptions;
  onLiveChange: (live: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [test, setTest] = useState<BrowserTest>({ phase: "idle" });
  const [error, setError] = useState<string | null>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const onScreen = useRef(true);
  const liveCallId = useRef<string | null>(null);

  // Leaving the screen mid-call hangs up as well: the panel leaves the room, and the
  // record is closed here so the call does not stay listed as live.
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
      if (liveCallId.current) void endCall(liveCallId.current).catch(() => undefined);
      liveCallId.current = null;
    };
  }, []);

  // The live panel takes the focus away with it; it goes back to where the call was started.
  const ended = test.phase === "ended";
  useEffect(() => {
    if (ended && focusIsLost()) startButton.current?.focus();
  }, [ended]);

  const begin = async () => {
    setError(null);
    setTest({ phase: "starting" });
    try {
      const call = await startTestCallWeb({
        language: options.language,
        voice_mode: options.voiceMode,
      });
      if (!onScreen.current) {
        // The screen was left before the call existed; nothing will ever hang it up.
        void endCall(call.call_id).catch(() => undefined);
        return;
      }
      liveCallId.current = call.call_id;
      setTest({ phase: "live", call });
      onLiveChange(true);
      void queryClient.invalidateQueries({ queryKey: queryKeys.calls });
    } catch (reason) {
      if (!onScreen.current) return;
      setTest({ phase: "idle" });
      setError(errorMessage(reason, "The conversation could not be started. Try again."));
    }
  };

  const finish = (callId: string) => {
    liveCallId.current = null;
    setTest({ phase: "ended", callId });
    onLiveChange(false);
    // Leaving the room is the hang-up; the record is closed too so it does not linger as live.
    void endCall(callId)
      .catch(() => undefined)
      .then(() => queryClient.invalidateQueries({ queryKey: queryKeys.calls }));
  };

  return (
    <TestCard
      icon={<Mic />}
      title="Talk in the browser"
      description="Uses this device's microphone."
    >
      {test.phase === "live" ? (
        <LiveCallPanel
          livekitUrl={test.call.livekit_url}
          token={test.call.livekit_token}
          callId={test.call.call_id}
          onEnded={() => finish(test.call.call_id)}
        />
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <Button
              ref={startButton}
              variant="secondary"
              loading={test.phase === "starting"}
              className="self-start"
              onClick={() => void begin()}
            >
              Start
            </Button>
            {error ? (
              <p role="alert" className={errorClass}>
                {error}
              </p>
            ) : null}
          </div>
          {test.phase === "ended" ? (
            <Outcome>
              Call ended.{" "}
              <Link to={`/calls/${test.callId}`} className={linkClass}>
                Open call record
              </Link>
            </Outcome>
          ) : null}
        </>
      )}
    </TestCard>
  );
}

function TestLiveSection({
  me,
  capabilities,
  languages,
}: {
  me: MeResponse;
  capabilities?: Capabilities;
  languages: Language[];
}) {
  const [language, setLanguage] = useState<Language>(languages[0]);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>("clone");
  const [live, setLive] = useState(false);
  const options: TestOptions = { language, voiceMode };

  return (
    <section
      aria-labelledby="voice-test-title"
      className="flex flex-col gap-4 border-t border-semantic-v2-border-light pt-6"
    >
      <SectionHeading
        id="voice-test-title"
        title="Test it live"
        description="Have a short conversation with your agent to hear how it sounds on a real call."
      />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2.5">
          <span id="voice-test-voice" className={`max-sm:w-14 ${hintClass}`}>
            Voice
          </span>
          <SegmentedControl
            aria-labelledby="voice-test-voice"
            size="32"
            value={voiceMode}
            disabled={live}
            onValueChange={(next) => setVoiceMode(next === "assistant" ? "assistant" : "clone")}
          >
            <SegmentedControlItem value="clone">My voice</SegmentedControlItem>
            <SegmentedControlItem value="assistant">Assistant voice</SegmentedControlItem>
          </SegmentedControl>
        </div>
        {languages.length > 1 ? (
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className={`max-sm:w-14 ${hintClass}`}>
              Language
            </span>
            <LanguageControl
              label="Language"
              size="32"
              value={language}
              onChange={setLanguage}
              languages={languages}
              disabled={live}
            />
          </div>
        ) : null}
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <PhoneTestCard me={me} capabilities={capabilities} options={options} />
        <BrowserTestCard options={options} onLiveChange={setLive} />
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

export function HomeView({
  me,
  voiceId,
  capabilities,
  onRecordAgain,
}: {
  me: MeResponse;
  /** `null` only in the moment between finishing setup and the account refresh. */
  voiceId: string | null;
  capabilities?: Capabilities;
  onRecordAgain: () => void;
}) {
  const languages = languagesOf(capabilities);
  return (
    <>
      <YourVoiceCard me={me} voiceId={voiceId} onRecordAgain={onRecordAgain} />
      <PreviewSection languages={languages} />
      <TestLiveSection me={me} capabilities={capabilities} languages={languages} />
    </>
  );
}

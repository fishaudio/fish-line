import { Alert, AlertDescription, AlertTitle } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import { Card } from "@fishaudio/design/card";
import { cn } from "@fishaudio/design/cn";
import { CopyButton } from "@fishaudio/design/copy-button";
import { Input } from "@fishaudio/design/input";
import { OptionGroup, OptionGroupItem } from "@fishaudio/design/option-group";
import { useQueryClient } from "@tanstack/react-query";
import { Mic, PhoneIncoming, PhoneOutgoing } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";

import { Field } from "../../components/field";
import { StatusDot } from "../../components/status";
import {
  getLatestOnboarding,
  startOnboarding,
  type Capabilities,
  type Language,
  type MeResponse,
  type OnboardingMode,
  type OnboardingSessionStatus,
  type OnboardingStartRequest,
  type OnboardingStartResponse,
} from "../../lib/api";
import {
  errorMessage,
  formatPhone,
  formatPhoneInternational,
  parsePhone,
} from "../../lib/format";
import { queryKeys } from "../../lib/queries";
import { LiveCallPanel } from "./LiveCallPanel";
import { SetupProgress } from "./SetupProgress";
import { useOnboardingProgress } from "./use-onboarding-progress";
import {
  bodyClass,
  descriptionClass,
  focusIsLost,
  hintClass,
  IconTile,
  LANGUAGE_LABEL,
  LanguageControl,
  languagesOf,
  readDismissedOnboardingId,
  rememberDismissedOnboardingId,
  rememberOnboardingId,
  rowTitleClass,
  SectionHeading,
} from "./voice-shared";

interface Way {
  mode: OnboardingMode;
  icon: ReactNode;
  title: string;
  description: string;
}

const WAYS: Way[] = [
  {
    mode: "ai_calls_user",
    icon: <PhoneIncoming />,
    title: "Call my phone",
    description: "Your agent calls you and walks you through it.",
  },
  {
    mode: "web_dial_in",
    icon: <Mic />,
    title: "Talk in the browser",
    description: "Use this device's microphone. Nothing to dial.",
  },
  {
    mode: "user_calls_ai",
    icon: <PhoneOutgoing />,
    title: "Call the setup line",
    description: "Dial in from any phone with a pairing code.",
  },
];

interface Session {
  start: OnboardingStartResponse;
  language: Language;
  /** Call my phone: the number being called. */
  phone?: string;
  /** Talk in the browser: whether the conversation is still connected. */
  conversation?: "live" | "ended";
}

// ---------------------------------------------------------------------------
// Panels for the chosen way, before a session starts
// ---------------------------------------------------------------------------

function PanelIntro({ children }: { children: ReactNode }) {
  return <p className={`max-w-[64ch] ${descriptionClass}`}>{children}</p>;
}

function StartError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="font-description text-xs leading-4 text-semantic-v2-status-danger-foreground"
    >
      {message}
    </p>
  );
}

function PhonePanel({
  me,
  willAutoProvision,
  busy,
  error,
  onStart,
}: {
  me: MeResponse;
  willAutoProvision: boolean;
  busy: boolean;
  error: string | null;
  onStart: (phone: string) => void;
}) {
  const [phone, setPhone] = useState(() =>
    me.user.personal_phone_e164 ? formatPhoneInternational(me.user.personal_phone_e164) : "",
  );
  const [invalid, setInvalid] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const e164 = parsePhone(phone);
    if (!e164) {
      setInvalid("Enter a full phone number with its area code, for example (415) 555-0123.");
      return;
    }
    setInvalid(null);
    onStart(e164);
  };

  return (
    <form noValidate onSubmit={submit}>
      <Field
        label="Your mobile"
        error={invalid ?? error}
        hint={
          willAutoProvision
            ? "No number yet — this will automatically buy and assign a US number for your line, then call you right away. The call takes about two minutes."
            : "Your agent calls this number right away. The call takes about two minutes."
        }
      >
        {({ id, describedBy, invalid: fieldInvalid }) => (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              id={id}
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="(415) 555-0123"
              value={phone}
              invalid={fieldInvalid}
              aria-describedby={describedBy}
              className="sm:max-w-[280px]"
              classNames={{ input: "font-code tabular-nums" }}
              onChange={(event) => {
                setPhone(event.target.value);
                if (invalid) setInvalid(null);
              }}
            />
            <Button type="submit" loading={busy} className="shrink-0 self-start sm:self-auto">
              Call me now
            </Button>
          </div>
        )}
      </Field>
    </form>
  );
}

// ---------------------------------------------------------------------------
// The session, once it exists
// ---------------------------------------------------------------------------

function PairingCode({ code }: { code: string }) {
  const digits = code.split("");
  return (
    <div
      role="img"
      aria-label={`Pairing code ${digits.join(" ")}`}
      className="flex items-center gap-1.5"
    >
      {digits.map((digit, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={cn(
            "grid h-11 w-9 place-items-center rounded-fish-md border border-semantic-v2-border-default bg-semantic-v2-elevated-default font-code text-xl leading-7 tabular-nums text-semantic-v2-text-title",
            index === Math.ceil(digits.length / 2) && digits.length > 4 ? "ml-2" : null,
          )}
        >
          {digit}
        </span>
      ))}
    </div>
  );
}

function DialInSteps({ number, code }: { number: string | null; code: string | null }) {
  const stepLabel = (index: number, text: string) => (
    <p className={`flex items-baseline gap-2 ${rowTitleClass}`}>
      <span className="font-code text-xs tabular-nums text-semantic-v2-text-description">{index}</span>
      {text}
    </p>
  );
  return (
    <ol className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
      <li className="flex flex-col gap-2">
        {stepLabel(1, "Call the number")}
        {number ? (
          <div className="flex min-h-11 items-center gap-1.5">
            <a
              href={`tel:${number}`}
              className="rounded-fish-xs font-code text-[22px] leading-8 tabular-nums text-semantic-v2-text-title focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus"
            >
              {formatPhoneInternational(number)}
            </a>
            <CopyButton
              value={number}
              size="32"
              aria-label="Copy the number"
              copiedLabel="Number copied"
            />
          </div>
        ) : (
          <p className={descriptionClass}>The setup line number is not available right now.</p>
        )}
      </li>
      <li className="flex flex-col gap-2">
        {stepLabel(2, "Enter the code when asked")}
        {code ? (
          <PairingCode code={code} />
        ) : (
          <p className={descriptionClass}>No pairing code was issued. Start over to get one.</p>
        )}
      </li>
    </ol>
  );
}

function Notice({ children, live = false }: { children: ReactNode; live?: boolean }) {
  return (
    <p role="status" className={`flex items-start gap-2.5 ${bodyClass}`}>
      {live ? <StatusDot tone="warning" live className="mt-[7px]" /> : null}
      <span className="min-w-0">{children}</span>
    </p>
  );
}

// ---------------------------------------------------------------------------

function resumedSessionFrom(
  status: OnboardingSessionStatus,
  personalPhone: string | null,
): Session {
  return {
    start: {
      onboarding_id: status.onboarding_id,
      mode: status.mode,
      fish_session_id: status.fish_session_id,
      livekit_url: null,
      livekit_token: null,
      dial_in_number: status.dial_in_number,
      pairing_code: status.pairing_code,
    },
    language: status.language,
    phone: status.mode === "ai_calls_user" ? (personalPhone ?? undefined) : undefined,
    conversation: status.mode === "web_dial_in" ? "ended" : undefined,
  };
}

export function SetupView({
  me,
  capabilities,
  resumeLatest = true,
  onDone,
}: {
  me: MeResponse;
  capabilities?: Capabilities;
  /** Resume the latest active/pending/failed session automatically when entering setup. */
  resumeLatest?: boolean;
  /** The new voice is ready; `voiceId` is known when the session reported it. */
  onDone: (voiceId: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const languages = languagesOf(capabilities);
  // Dialling in needs the setup line's own number. Being called works even before a user
  // owns a number: the server dials from a shared setup line or assigns a US number.
  const hasDialIn = Boolean(capabilities?.onboarding_dial_in_e164?.trim());
  const willAutoProvision = !capabilities?.has_onboarding_number && me.numbers.length === 0;
  const ways = WAYS.filter((item) => item.mode !== "user_calls_ai" || hasDialIn);

  const [language, setLanguage] = useState<Language>(languages[0]);
  const [chosen, setChosen] = useState<OnboardingMode>("ai_calls_user");
  const way = ways.find((item) => item.mode === chosen) ?? ways[0];

  const [session, setSession] = useState<Session | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const sessionId = session?.start.onboarding_id ?? null;
  const progress = useOnboardingProgress(sessionId);
  const hasSamples = Boolean(progress.samples.en || progress.samples.es);

  // Resume an in-progress, cloning, awaiting-preview, or recently failed session so
  // navigating away and back (or refreshing) never hides cloning progress or errors.
  const personalPhoneRef = useRef(me.user.personal_phone_e164);
  personalPhoneRef.current = me.user.personal_phone_e164;
  useEffect(() => {
    let active = true;
    getLatestOnboarding()
      .then((latest) => {
        if (!active || !latest) return;
        if (latest.onboarding_id === readDismissedOnboardingId()) return;
        if (!resumeLatest && latest.voice_clone_status !== "pending") return;
        setSession((current) => current ?? resumedSessionFrom(latest, personalPhoneRef.current));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [resumeLatest]);

  // Refresh account & phone numbers live when the agent assigns a number mid-call.
  const refreshedNumberFor = useRef<string | null>(null);
  const claimedPhoneNumber = progress.fields.includes("phone_number");
  useEffect(() => {
    if (!sessionId || !claimedPhoneNumber || refreshedNumberFor.current === sessionId) return;
    refreshedNumberFor.current = sessionId;
    void queryClient.invalidateQueries({ queryKey: queryKeys.me });
  }, [sessionId, claimedPhoneNumber, queryClient]);

  // The voice screen plays the preview of the session remembered here, so a session
  // is remembered once it has samples, never for having started.
  useEffect(() => {
    if (sessionId && hasSamples) rememberOnboardingId(sessionId);
  }, [sessionId, hasSamples]);

  // Starting or leaving a session, and the end of a browser conversation, remove the
  // control that was in use; focus goes to what took its place rather than to the page.
  const sessionCard = useRef<HTMLDivElement>(null);
  const waysSection = useRef<HTMLElement>(null);
  const wasInSession = useRef(false);
  const conversationEnded = session?.conversation === "ended";
  useEffect(() => {
    if (sessionId) {
      if (focusIsLost()) sessionCard.current?.focus();
    } else if (wasInSession.current && focusIsLost()) {
      waysSection.current?.focus();
    }
    wasInSession.current = Boolean(sessionId);
  }, [sessionId, conversationEnded]);

  const begin = async (
    request: OnboardingStartRequest,
    extra: Partial<Session> = {},
  ): Promise<OnboardingStartResponse | null> => {
    setStartError(null);
    setStarting(true);
    try {
      const start = await startOnboarding(request);
      setSession({ start, language, ...extra });
      if (request.mode === "ai_calls_user" || start.provisioned_number_e164) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      }
      return start;
    } catch (reason) {
      setStartError(errorMessage(reason, "Voice setup could not be started. Try again."));
      return null;
    } finally {
      setStarting(false);
    }
  };

  const backToChoosing = () => {
    if (sessionId) rememberDismissedOnboardingId(sessionId);
    setSession(null);
    setStartError(null);
  };

  const finish = () => {
    // This session made the voice now on the account, so its preview is the one to look for.
    if (sessionId) rememberOnboardingId(sessionId);
    void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    void queryClient.invalidateQueries({ queryKey: ["onboarding-samples"] });
    onDone(progress.voiceId);
  };

  // ---- A session is running ------------------------------------------------

  if (session) {
    const sessionWay = WAYS.find((item) => item.mode === session.start.mode) ?? way;
    const failure = progress.clone === "ready" ? null : progress.error;
    const complete = hasSamples || progress.previewMissing;
    const talking = progress.clone === "none";
    const { start } = session;

    let stage: ReactNode = null;
    if (failure || complete) {
      stage = null;
    } else if (start.mode === "web_dial_in") {
      stage =
        session.conversation === "ended" ? (
          talking ? (
            <Notice>Conversation ended.</Notice>
          ) : null
        ) : start.livekit_url && start.livekit_token ? (
          <LiveCallPanel
            livekitUrl={start.livekit_url}
            token={start.livekit_token}
            onEnded={() =>
              setSession((current) => (current ? { ...current, conversation: "ended" } : current))
            }
          />
        ) : (
          <Notice>The browser conversation is not available on this server.</Notice>
        );
    } else if (start.mode === "ai_calls_user" && talking) {
      const number = session.phone ? (
        <span className="font-code text-[13px] tabular-nums text-semantic-v2-text-title">
          {formatPhone(session.phone)}
        </span>
      ) : null;
      const provisionedLine = start.provisioned_number_e164 ? (
        <span className="font-code text-[13px] tabular-nums text-semantic-v2-text-title">
          {formatPhone(start.provisioned_number_e164)}
        </span>
      ) : null;
      stage = progress.consent ? (
        <Notice live>
          {number ? (
            <>On the call with your agent at {number}. Your voice clone starts automatically right after the call ends.</>
          ) : (
            <>On the call with your agent. Your voice clone starts automatically right after the call ends.</>
          )}
        </Notice>
      ) : progress.fields.length === 0 ? (
        <Notice live>
          {provisionedLine && number ? (
            <>
              Calling {number} from your new line {provisionedLine}. Pick up to begin.
            </>
          ) : number ? (
            <>Calling {number}. Pick up to begin.</>
          ) : (
            <>Calling your phone. Pick up to begin.</>
          )}
        </Notice>
      ) : (
        <Notice live>
          {number ? (
            <>On the call with your agent at {number}.</>
          ) : (
            <>On the call with your agent.</>
          )}
        </Notice>
      );
    } else if (start.mode === "user_calls_ai" && talking) {
      stage = (
        <DialInSteps
          number={start.dial_in_number ?? capabilities?.onboarding_dial_in_e164 ?? null}
          code={start.pairing_code}
        />
      );
    }

    return (
      <div className="flex flex-col gap-4">
        {failure ? (
          <Alert variant="error" icon>
            <AlertTitle>Voice setup stopped</AlertTitle>
            <AlertDescription>
              <p>{failure}</p>
              <Button variant="secondary" size="32" className="mt-2" onClick={backToChoosing}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        <Card
          ref={sessionCard}
          role="region"
          aria-label="Voice setup session"
          tabIndex={-1}
          className="focus:outline-none"
        >
          <div className="flex items-center gap-3 px-5 py-4">
            <IconTile>{sessionWay.icon}</IconTile>
            <div className="min-w-0 flex-1">
              <h2 className={rowTitleClass}>{sessionWay.title}</h2>
              <p className={hintClass}>Conversation in {LANGUAGE_LABEL[session.language]}</p>
            </div>
            {complete || failure ? null : (
              <Button variant="ghost" size="32" onClick={backToChoosing}>
                Start over
              </Button>
            )}
          </div>
          {stage ? (
            <div className="border-t border-semantic-v2-border-light px-5 py-4">{stage}</div>
          ) : null}
          <div className="border-t border-semantic-v2-border-light px-5 py-5">
            <SetupProgress
              onboardingId={start.onboarding_id}
              mode={start.mode}
              progress={failure ? { ...progress, error: failure } : progress}
              languages={languages}
              language={session.language}
              onDone={finish}
            />
          </div>
        </Card>
      </div>
    );
  }

  // ---- Choosing a way ------------------------------------------------------

  const languageLabel = "Conversation language";

  return (
    <section
      ref={waysSection}
      aria-labelledby="voice-setup-ways"
      tabIndex={-1}
      className="flex flex-col gap-4 focus:outline-none"
    >
      <SectionHeading
        id="voice-setup-ways"
        title="How would you like to do it?"
        aside={
          languages.length > 1 ? (
            <>
              <span aria-hidden="true" className={hintClass}>
                {languageLabel}
              </span>
              <LanguageControl
                label={languageLabel}
                size="32"
                value={language}
                onChange={setLanguage}
                languages={languages}
              />
            </>
          ) : null
        }
      />
      <OptionGroup
        aria-labelledby="voice-setup-ways"
        value={way.mode}
        onValueChange={(next) => {
          const picked = ways.find((item) => item.mode === next);
          if (picked) {
            setChosen(picked.mode);
            setStartError(null);
          }
        }}
        className="grid grid-cols-1 gap-3 md:grid-cols-2"
      >
        {ways.map((item) => (
          <OptionGroupItem
            key={item.mode}
            value={item.mode}
            icon={item.icon}
            title={item.title}
            description={item.description}
            classNames={{ item: "px-4 py-3" }}
          />
        ))}
      </OptionGroup>

      <Card role="group" aria-label={way.title} className="flex flex-col gap-4 p-5">
        {way.mode === "ai_calls_user" ? (
          <PhonePanel
            me={me}
            willAutoProvision={willAutoProvision}
            busy={starting}
            error={startError}
            onStart={(phone) =>
              void begin({ mode: "ai_calls_user", phone_e164: phone, language }, { phone })
            }
          />
        ) : null}
        {way.mode === "web_dial_in" ? (
          <>
            <PanelIntro>
              Your browser asks for the microphone, then your agent starts the conversation. A
              quiet room and headphones give the best result.
            </PanelIntro>
            <div className="flex flex-col gap-2">
              <Button
                className="self-start"
                loading={starting}
                onClick={() =>
                  void begin({ mode: "web_dial_in", language }, { conversation: "live" })
                }
              >
                Start conversation
              </Button>
              <StartError message={startError} />
            </div>
          </>
        ) : null}
        {way.mode === "user_calls_ai" ? (
          <>
            <PanelIntro>
              You get a number to call and a six-digit code. The code links the call to your
              account, so you can dial in from any phone.
            </PanelIntro>
            <div className="flex flex-col gap-2">
              <Button
                className="self-start"
                loading={starting}
                onClick={() => void begin({ mode: "user_calls_ai", language })}
              >
                Get a pairing code
              </Button>
              <StartError message={startError} />
            </div>
          </>
        ) : null}
      </Card>
    </section>
  );
}

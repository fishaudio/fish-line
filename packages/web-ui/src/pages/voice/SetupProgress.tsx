import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import { Spinner } from "@fishaudio/design/spinner";
import { useQuery } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { type ReactNode, useState } from "react";

import { SoftTag } from "../../components/status";
import { getOnboardingSamples, type Language, type OnboardingMode } from "../../lib/api";
import { queryKeys } from "../../lib/queries";
import type { OnboardingProgress } from "./use-onboarding-progress";
import { PreviewBody } from "./VoicePreview";
import { hintClass, LanguageControl, rowTitleClass } from "./voice-shared";

type StepState = "upcoming" | "active" | "done" | "failed";

const STATE_LABEL: Record<StepState, string> = {
  upcoming: "Not started",
  active: "In progress",
  done: "Done",
  failed: "Stopped",
};

const FIELD_LABEL: Record<string, string> = {
  full_name: "Name",
  preferred_name: "Preferred name",
  dob: "Date of birth",
  ssn_last4: "SSN last four",
  address: "Address",
  city: "City",
  state: "State",
  zip_code: "ZIP code",
  email: "Email",
  callback_phone: "Callback phone",
  phone_number: "Phone number",
  preferred_area_code: "Area code",
  preferred_language: "Language",
  accounts: "Accounts",
  notes: "Notes",
};

/** `full_name` reads "Name"; a field this screen has not met reads like "Account number". */
export function fieldLabel(name: string): string {
  const known = FIELD_LABEL[name];
  if (known) return known;
  const words = name.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : name;
}

const PREVIEW_MISSING = "Your voice is ready. The preview could not be made.";

interface Step {
  key: string;
  title: string;
  detail: string;
  state: StepState;
  content?: ReactNode;
}

function Marker({ state, index }: { state: StepState; index: number }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full border font-heading text-xs font-medium leading-4 transition-colors duration-normal motion-reduce:transition-none [&>svg]:size-3.5",
        state === "done" &&
          "border-transparent bg-semantic-v2-action-primary-background-default text-semantic-v2-action-primary-foreground-default",
        state === "active" &&
          "border-semantic-v2-border-default bg-semantic-v2-elevated-default text-semantic-v2-text-title",
        state === "upcoming" &&
          "border-semantic-v2-border-light bg-semantic-v2-fill-weak text-semantic-v2-text-description",
        state === "failed" &&
          "border-semantic-v2-status-danger-border bg-semantic-v2-status-danger-background text-semantic-v2-status-danger-default",
      )}
    >
      {state === "done" ? (
        <Check strokeWidth={2.4} />
      ) : state === "active" ? (
        <Spinner size="12" />
      ) : state === "failed" ? (
        <X strokeWidth={2.4} />
      ) : (
        index + 1
      )}
    </span>
  );
}

function buildSteps(
  mode: OnboardingMode,
  progress: OnboardingProgress,
  upload: "uploading" | "done" | undefined,
): Omit<Step, "content">[] {
  const manual = mode === "manual";
  const cloningStarted = progress.clone !== "none";
  const samplesReady = Boolean(progress.samples.en || progress.samples.es);
  const previewMissing = progress.previewMissing && !samplesReady;
  const consent = progress.consent || cloningStarted || manual;

  const steps: Omit<Step, "content">[] = [
    manual
      ? {
          key: "conversation",
          title: "Recording received",
          detail:
            upload === "uploading" && !cloningStarted
              ? "Sending your clip"
              : "Your clip is in",
          state: upload === "uploading" && !cloningStarted ? "active" : "done",
        }
      : {
          key: "conversation",
          title: "Conversation",
          detail: "Getting to know you",
          state: cloningStarted ? "done" : "active",
        },
    {
      key: "consent",
      title: "Consent",
      detail: consent
        ? "You agreed to a voice clone"
        : "Your agent asks before it clones your voice",
      state: consent ? "done" : "upcoming",
    },
    {
      key: "cloning",
      title: "Cloning your voice",
      detail:
        progress.clone === "ready"
          ? "Your voice is ready"
          : progress.clone === "pending"
            ? "This usually takes under a minute"
            : manual
              ? "Starts when your clip is in"
              : "Starts when the conversation ends",
      state:
        progress.clone === "ready"
          ? "done"
          : progress.clone === "pending"
            ? "active"
            : progress.clone === "failed"
              ? "failed"
              : "upcoming",
    },
    // Without a sample to play the step is still over: the voice is on the account.
    previewMissing
      ? { key: "preview", title: "No preview", detail: PREVIEW_MISSING, state: "done" }
      : {
          key: "preview",
          title: "Preview ready",
          detail:
            !samplesReady && progress.clone === "ready"
              ? "Making a 30-second sample call"
              : "A 30-second sample call in your new voice",
          state: samplesReady ? "done" : progress.clone === "ready" ? "active" : "upcoming",
        },
  ];

  if (progress.error) {
    // The step that was under way is where it stopped.
    const stopped =
      steps.find((step) => step.state === "active") ??
      steps.find((step) => step.state === "upcoming");
    if (stopped && !steps.some((step) => step.state === "failed")) stopped.state = "failed";
    for (const step of steps) if (step.state === "active") step.state = "upcoming";
  }
  return steps;
}

/** The four steps of a setup session, with the preview revealed on the last one. */
export function SetupProgress({
  onboardingId,
  mode,
  progress,
  upload,
  languages,
  language: initialLanguage,
  onDone,
}: {
  onboardingId: string;
  mode: OnboardingMode;
  progress: OnboardingProgress;
  /** The upload way only: whether the clip is still being sent. */
  upload?: "uploading" | "done";
  languages: Language[];
  /** The language the session was started in; the preview opens on it. */
  language: Language;
  onDone: () => void;
}) {
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const samplesReady = Boolean(progress.samples.en || progress.samples.es);
  const samples = useQuery({
    queryKey: [...queryKeys.samples(onboardingId), "session"],
    queryFn: () => getOnboardingSamples(onboardingId),
    enabled: samplesReady,
    retry: false,
    staleTime: Infinity,
  });

  const steps: Step[] = buildSteps(mode, progress, upload).map((step) => {
    if (step.key === "conversation" && mode !== "manual" && progress.fields.length > 0) {
      return {
        ...step,
        content: (
          <ul aria-label="Details captured" className="flex flex-wrap gap-1.5 pt-2">
            {progress.fields.map((name) => (
              <li key={name} className="flex motion-safe:animate-in motion-safe:fade-in-0">
                <SoftTag icon={<Check aria-hidden="true" />}>{fieldLabel(name)}</SoftTag>
              </li>
            ))}
          </ul>
        ),
      };
    }
    if (step.key === "preview" && step.state === "done" && !samplesReady) {
      // Nothing to play, but the way out stays: Done refreshes the account as it always does.
      return {
        ...step,
        content: (
          <div className="flex pt-3">
            <Button onClick={onDone}>Done</Button>
          </div>
        ),
      };
    }
    if (step.key === "preview" && step.state === "done") {
      return {
        ...step,
        content: (
          <div className="flex flex-col gap-4 pt-3">
            <LanguageControl
              label="Preview language"
              size="32"
              value={language}
              onChange={setLanguage}
              languages={languages}
            />
            <PreviewBody
              samples={progress.samples}
              language={language}
              scenario={samples.data?.scenario}
            />
            <Button className="self-start" onClick={onDone}>
              Done
            </Button>
          </div>
        ),
      };
    }
    return step;
  });

  const current = steps.find((step) => step.state === "active" || step.state === "failed");
  const announcement = progress.error
    ? "Voice setup stopped."
    : samplesReady
      ? "Preview ready."
      : progress.previewMissing
        ? PREVIEW_MISSING
        : current
          ? `${current.title}: ${current.detail}.`
          : "";

  return (
    <div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <ol aria-label="Setup progress" className="flex flex-col">
        {steps.map((step, index) => {
          const last = index === steps.length - 1;
          return (
            <li
              key={step.key}
              aria-current={step.state === "active" ? "step" : undefined}
              className="flex gap-3"
            >
              <div className="flex flex-col items-center">
                <Marker state={step.state} index={index} />
                {last ? null : (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "my-1 w-px flex-1 transition-colors duration-normal motion-reduce:transition-none",
                      step.state === "done"
                        ? "bg-semantic-v2-action-primary-background-default"
                        : "bg-semantic-v2-border-default",
                    )}
                  />
                )}
              </div>
              <div className={cn("min-w-0 flex-1 pt-0.5", last ? null : "pb-5")}>
                <p
                  className={cn(
                    rowTitleClass,
                    step.state === "upcoming" && "text-semantic-v2-text-description",
                  )}
                >
                  {step.title}
                  <span className="sr-only">, {STATE_LABEL[step.state]}</span>
                </p>
                <p className={hintClass}>{step.detail}</p>
                {step.content}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

import type {
  CallDetail,
  InboundContext,
  Language,
  OnboardingMode,
  PhoneNumber,
  UserProfile,
  UserSummary,
} from "../lib/api";

/** `agent` is the AI, `user` the other party, `tool` a system event, `human` the owner. */
export type TurnRole = "agent" | "user" | "tool" | "human";

export interface KeyFact {
  label: string;
  value: string;
}

export interface CallAnalysis {
  outcome: "success" | "partial" | "no_answer" | "screened" | "transferred";
  sentiment: "positive" | "neutral" | "negative";
  follow_ups: string[];
  key_facts: KeyFact[];
}

/** One line of a fixture transcript, before it is laid out on the clock. */
export interface Line {
  role: TurnRole;
  text: string;
  /** Start no earlier than this offset from the start of the call. */
  atMs?: number;
  /** Pause before this line, instead of the natural 0.3-0.9s gap. */
  gapMs?: number;
  /** Explicit length, for holds and other system events. */
  ms?: number;
  /** Stretch this line so the whole call reaches its target length. */
  flex?: boolean;
  /** Names the start of this line so a consult can be pinned to it. */
  mark?: string;
}

/**
 * A pending change to a live call. Steps are applied lazily, in order, whenever
 * the clock has passed `at`; nothing in the simulation runs on a timer.
 */
export type ScriptStep =
  | { at: number; kind: "activate" }
  | { at: number; kind: "turn"; role: TurnRole; text: string; filler?: boolean }
  | { at: number; kind: "expire"; consultId: string }
  | { at: number; kind: "complete"; summary: string; analysis: CallAnalysis };

export interface DemoOnboarding {
  id: string;
  mode: OnboardingMode;
  language: Language;
  startedAt: number;
  /** When a voice sample was uploaded; the clone timeline then runs from here. */
  uploadedAt: number | null;
  fish_session_id: string | null;
  dial_in_number: string | null;
  pairing_code: string | null;
}

/** Everything the demo backend knows. Plain JSON, so it can be cloned and inspected. */
export interface DemoState {
  seededAt: number;
  signedIn: boolean;
  /** Previewing a self-hosted server instead of the hosted product. */
  selfHosted: boolean;
  user: UserSummary;
  profile: UserProfile;
  numbers: PhoneNumber[];
  inbound: InboundContext;
  /** Newest first. */
  calls: CallDetail[];
  /** Remaining script steps for calls that are still changing, by call id. */
  scripts: Record<string, ScriptStep[]>;
  onboarding: Record<string, DemoOnboarding>;
  /** Shared counter for generated ids. */
  nextId: number;
}

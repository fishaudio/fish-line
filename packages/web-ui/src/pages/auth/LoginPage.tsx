import { Alert, AlertDescription, AlertTitle } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import { Input } from "@fishaudio/design/input";
import { Skeleton } from "@fishaudio/design/skeleton";
import { Surface } from "@fishaudio/design/surface";
import { InlineCode } from "@fishaudio/design/typography";
import { Eye, EyeOff, KeyRound, LockKeyhole, Sparkles, Terminal } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { BrandLockup } from "../../components/brand";
import { Field } from "../../components/field";
import { ApiError, localLogin, type Capabilities } from "../../lib/api";
import { isDemoMode } from "../../lib/demo-mode";
import { navigateSite, useSiteLocation } from "../../lib/router";
import { browser, hostedSignInUrl } from "../../lib/sign-in";
import { ThemeToggle } from "./ThemeToggle";

export interface LoginPageProps {
  capabilities?: Capabilities;
  /** Set when sign-in was required on the way to another screen (the CLI device approval). */
  returning: "device" | null;
  onSignedIn: () => Promise<void> | void;
}

/** How long the form may stay a skeleton before the screen says the server is not answering. */
const UNREACHABLE_AFTER_MS = 4000;

const SIGN_IN_FAILED = "Could not sign in. Check that your server is running.";

const linkClass =
  "rounded-fish-xs text-semantic-v2-text-subtitle underline decoration-semantic-v2-border-default underline-offset-4 transition-colors duration-fast hover:text-semantic-v2-text-title hover:decoration-semantic-v2-border-inputHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus motion-reduce:transition-none";

/** Self-hosted servers have one owner, who signs in with the server's admin token. */
function TokenForm({ onSignedIn }: Pick<LoginPageProps, "onSignedIn">) {
  const [token, setToken] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = token.trim();
    if (!value) {
      setError("Enter your admin token.");
      inputRef.current?.focus();
      return;
    }
    setPending(true);
    setError(null);
    try {
      await localLogin(value);
      await onSignedIn();
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 401 ? cause.message : SIGN_IN_FAILED);
    } finally {
      setPending(false);
    }
  };

  // The button is disabled while the request runs, so focus returns to the field afterwards.
  useEffect(() => {
    if (error) inputRef.current?.focus();
  }, [error]);

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="Admin token" error={error}>
        {({ id, describedBy, invalid }) => (
          <Input
            ref={inputRef}
            id={id}
            name="token"
            size="48"
            type={revealed ? "text" : "password"}
            value={token}
            onChange={(event) => {
              setToken(event.target.value);
              if (error) setError(null);
            }}
            placeholder="Paste your token"
            iconLeft={<KeyRound />}
            autoFocus
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            invalid={invalid}
            aria-describedby={describedBy}
          >
            <Button
              variant="ghost"
              size="32"
              iconOnly
              aria-label={revealed ? "Hide token" : "Show token"}
              className="-mr-2 shrink-0"
              // Keeps the caret in the field while the token is revealed or hidden.
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => setRevealed((value) => !value)}
            >
              {revealed ? <EyeOff /> : <Eye />}
            </Button>
          </Input>
        )}
      </Field>
      <Button type="submit" size="48" className="w-full" loading={pending}>
        Sign in
      </Button>
      <p className="text-balance font-description text-xs leading-5 text-semantic-v2-text-description">
        Your token is the <InlineCode>FISH_LINE_ADMIN_TOKEN</InlineCode> setting in your server&apos;s
        environment.
      </p>
    </form>
  );
}

/** Hosted lines hand sign-in to Fish Audio and come back with a session. */
function HostedSignIn() {
  const { pathname, search } = useSiteLocation();
  const [pending, setPending] = useState(false);

  const start = () => {
    setPending(true);
    if (isDemoMode()) {
      // The preview has no identity provider to visit, so it goes straight to the return leg.
      navigateSite("/oauth/callback?code=demo&state=demo");
      return;
    }
    // Come back to the screen sign-in was needed for (a terminal's device link, say).
    browser.assign(hostedSignInUrl(`${pathname}${search}`));
  };

  return (
    <div className="flex flex-col gap-4">
      <Button size="48" className="w-full" loading={pending} onClick={start}>
        Continue with Fish Audio
      </Button>
      <p className="flex items-center gap-1.5 font-description text-xs leading-4 text-semantic-v2-text-description">
        <LockKeyhole aria-hidden="true" className="size-3.5 shrink-0" />
        Fish Line never sees your password.
      </p>
    </div>
  );
}

/** Shaped like the token form, shown until the server says how it signs people in. */
function FormSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only" role="status">
        Connecting to Fish Line
      </span>
      <div className="flex flex-col gap-2">
        <Skeleton width={96} height={14} />
        <Skeleton height={48} rounded="full" />
      </div>
      <Skeleton height={48} rounded="full" />
      <Skeleton height={12} className="w-3/4" />
    </div>
  );
}

function Unreachable() {
  return (
    <Alert variant="error" icon>
      <AlertTitle>Can&apos;t reach your Fish Line server</AlertTitle>
      <AlertDescription className="gap-2 pb-1">
        <p>Check that the server is running and that this page is allowed to connect to it.</p>
        <Button variant="outline" size="32" onClick={() => browser.reload()}>
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  );
}

/** The heading names the server being signed in to, so a self-hosted owner knows this is their own. */
function headingFor(capabilities: Capabilities | undefined): string {
  return capabilities?.auth_mode === "local_token"
    ? "Sign in to your self-hosted server"
    : "Sign in to Fish Line";
}

function descriptionFor(capabilities: Capabilities | undefined): string | null {
  if (!capabilities) return null;
  return capabilities.auth_mode === "local_token"
    ? "Enter the admin token from your server to open your line."
    : "Use your Fish Audio account to open your line.";
}

/** Self-hosted servers run on the owner's own Fish Audio key; new accounts start with credit. */
function DeveloperCredit() {
  return (
    <aside className="flex gap-3 rounded-fish-3xl border border-semantic-v2-border-light px-6 py-5 sm:px-8">
      <Sparkles
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-semantic-v2-text-subtitle"
      />
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="font-heading text-sm font-medium leading-5 text-semantic-v2-text-title">
          Free $5 Fish Audio developer credit
        </h2>
        <p className="font-description text-sm leading-5 text-semantic-v2-text-description">
          New accounts on{" "}
          <a href="https://fish.audio" target="_blank" rel="noreferrer" className={linkClass}>
            fish.audio
          </a>{" "}
          include $5 in free credit, enough to try voice setup, voice cloning, the 30-second
          previews and live calls.
        </p>
      </div>
    </aside>
  );
}

/**
 * The sign-in screen: one focused column with the brand above a single sheet.
 * It is shown in place on any page of the app that needs a session, and it is
 * the home page of a self-hosted server.
 */
export function LoginPage({ capabilities, returning, onSignedIn }: LoginPageProps) {
  const known = Boolean(capabilities);
  const [unreachable, setUnreachable] = useState(false);

  useEffect(() => {
    if (known) {
      setUnreachable(false);
      return;
    }
    const timer = window.setTimeout(() => setUnreachable(true), UNREACHABLE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [known]);

  const description = descriptionFor(capabilities);
  const selfHosted = capabilities?.auth_mode === "local_token";

  return (
    <div className="relative flex h-dvh flex-col overflow-y-auto bg-semantic-v2-background-default text-semantic-v2-text-body">
      <ThemeToggle className="absolute right-4 top-4 sm:right-6 sm:top-6" />

      {/* Anchored from the top, not centred: the brand and the sheet stay put when a notice or an error appears. */}
      <div className="mx-auto flex w-full max-w-[488px] flex-col gap-4 px-4 pb-10 pt-16 sm:px-6 sm:pt-[14dvh]">
        <header className="pb-2">
          <BrandLockup size="lg" />
        </header>

        {returning === "device" ? (
          <Alert variant="info" role="status" icon={<Terminal />}>
            <AlertDescription>
              Sign in to connect your terminal. You will confirm the code next.
            </AlertDescription>
          </Alert>
        ) : null}

        <Surface size="lg" asChild className="w-full shrink-0">
          <main className="flex flex-col gap-6 p-6 sm:p-8">
            <div className="flex flex-col gap-1.5">
              <h1 className="font-heading text-head-3 text-semantic-v2-text-title">
                {headingFor(capabilities)}
              </h1>
              {description ? (
                <p className="text-balance font-description text-sm leading-5 text-semantic-v2-text-description">
                  {description}
                </p>
              ) : unreachable ? null : (
                <Skeleton height={14} className="mt-1 w-4/5" />
              )}
            </div>

            {!capabilities ? (
              unreachable ? (
                <Unreachable />
              ) : (
                <FormSkeleton />
              )
            ) : selfHosted ? (
              <TokenForm onSignedIn={onSignedIn} />
            ) : (
              <HostedSignIn />
            )}
          </main>
        </Surface>

        {selfHosted ? <DeveloperCredit /> : null}
      </div>
    </div>
  );
}

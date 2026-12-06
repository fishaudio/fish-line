import { Avatar, AvatarFallback } from "@fishaudio/design/avatar";
import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import { Input } from "@fishaudio/design/input";
import { Surface } from "@fishaudio/design/surface";
import { InlineCode } from "@fishaudio/design/typography";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ShieldAlert, Terminal } from "lucide-react";
import {
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import { BrandLockup } from "../../components/brand";
import { Field } from "../../components/field";
import { ApiError, approveDevice, type MeResponse } from "../../lib/api";
import { initialsOf } from "../../lib/format";
import { queryKeys } from "../../lib/queries";
import { Link } from "../../lib/router";
import { formatDeviceCode, isDeviceCode } from "./device-code";
import { ThemeToggle } from "./ThemeToggle";

export interface DevicePageProps {
  me: MeResponse;
  /** The `code` query parameter from the link `fish-line login` printed. */
  initialCode: string;
}

/** The glyph at the top of the sheet; it turns green in place once the terminal is connected. */
function IconTile({ tone, children }: { tone: "neutral" | "success"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "flex size-12 shrink-0 items-center justify-center rounded-fish-xl [&>svg]:size-6",
        tone === "success"
          ? "bg-semantic-v2-status-success-background text-semantic-v2-status-success-foreground"
          : "bg-semantic-v2-fill-default text-semantic-v2-text-title",
      )}
    >
      {children}
    </span>
  );
}

function Connected() {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The form that had focus is gone; put it on the result so a keyboard user is not stranded.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div role="status" className="flex flex-col items-center gap-6 p-6 text-center sm:p-8">
      <div className="flex flex-col items-center gap-4">
        <IconTile tone="success">
          <Check aria-hidden="true" />
        </IconTile>
        <div className="flex flex-col gap-1">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-heading text-head-3 text-semantic-v2-text-title focus-visible:outline-none"
          >
            Terminal connected
          </h1>
          <p className="text-balance font-description text-sm leading-5 text-semantic-v2-text-description">
            You can close this tab and go back to your terminal.
          </p>
        </div>
      </div>
      <Button asChild variant="secondary">
        <Link to="/calls">Open my calls</Link>
      </Button>
    </div>
  );
}

export function DevicePage({ me, initialCode }: DevicePageProps) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState(() => formatDeviceCode(initialCode));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [connected, setConnected] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const cameWithCode = initialCode.trim() !== "";

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const caret = input.selectionStart ?? input.value.length;
    const next = formatDeviceCode(input.value);
    // Where the caret lands once the text before it has been formatted the same way.
    const nextCaret = formatDeviceCode(input.value.slice(0, caret)).length;
    setCode(next);
    if (error) setError(null);
    if (input.value !== next) {
      input.value = next;
      input.setSelectionRange(nextCaret, nextCaret);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isDeviceCode(code)) {
      setError("Codes look like ABCD-1234.");
      inputRef.current?.focus();
      return;
    }
    setPending(true);
    setError(null);
    try {
      await approveDevice(code);
      setConnected(true);
      void queryClient.invalidateQueries({ queryKey: queryKeys.presence });
    } catch (cause) {
      setError(
        cause instanceof ApiError && cause.status === 404
          ? cause.message
          : "Could not approve the code. Try again.",
      );
    } finally {
      setPending(false);
    }
  };

  // The button is disabled while the request runs, so focus returns to the field afterwards.
  useEffect(() => {
    if (error) inputRef.current?.focus();
  }, [error]);

  return (
    <div className="relative flex h-dvh flex-col overflow-y-auto bg-semantic-v2-background-default text-semantic-v2-text-body">
      <ThemeToggle className="absolute right-4 top-4 sm:right-6 sm:top-6" />

      {/* Anchored from the top, not centred: the brand and the sheet stay put when the result replaces the form. */}
      <div className="mx-auto flex w-full max-w-[488px] flex-col items-center gap-8 px-4 pb-10 pt-16 sm:px-6 sm:pt-[15dvh]">
        <BrandLockup size="lg" />

        <Surface size="lg" asChild className="w-full shrink-0">
          <main>
            {connected ? (
              <Connected />
            ) : (
              <form onSubmit={submit} noValidate className="flex flex-col gap-6 p-6 sm:p-8">
                <div className="flex flex-col items-center gap-4 text-center">
                  <IconTile tone="neutral">
                    <Terminal aria-hidden="true" />
                  </IconTile>
                  <div className="flex flex-col gap-1">
                    <h1 className="font-heading text-head-3 text-semantic-v2-text-title">
                      Connect a terminal
                    </h1>
                    <p className="text-balance font-description text-sm leading-5 text-semantic-v2-text-description">
                      Approve the fish-line CLI to place calls and answer questions as you.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-center gap-1 text-center">
                  <Field
                    label="Code from your terminal"
                    error={error}
                    hint={
                      cameWithCode ? (
                        "Check that it matches the code shown in your terminal."
                      ) : (
                        <>
                          Run <InlineCode>fish-line login</InlineCode> in your terminal to get a
                          code.
                        </>
                      )
                    }
                    className="w-full items-center gap-2 [&>p]:text-balance"
                  >
                    {({ id, describedBy, invalid }) => (
                      <Input
                        ref={inputRef}
                        id={id}
                        name="user_code"
                        size="48"
                        value={code}
                        onChange={handleChange}
                        placeholder="ABCD-1234"
                        maxLength={9}
                        autoFocus={!cameWithCode}
                        autoComplete="off"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        invalid={invalid}
                        aria-describedby={describedBy}
                        classNames={{ input: "text-center font-code text-head-3 tabular-nums" }}
                      />
                    )}
                  </Field>
                </div>

                <div className="flex min-w-0 items-center justify-center gap-2 rounded-fish-lg bg-semantic-v2-fill-weak px-3 py-2.5">
                  <Avatar size="24">
                    <AvatarFallback className="bg-semantic-v2-fill-strong text-semantic-v2-text-title">
                      {initialsOf(me.user.display_name?.trim() || me.user.email) || "FL"}
                    </AvatarFallback>
                  </Avatar>
                  <p className="min-w-0 truncate font-description text-sm leading-5 text-semantic-v2-text-description">
                    Signed in as{" "}
                    <span className="text-semantic-v2-text-title">{me.user.email}</span>
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <Button type="submit" size="48" className="w-full" loading={pending}>
                    Approve
                  </Button>
                  <Button asChild variant="ghost" size="48" className="w-full">
                    <Link to="/calls">Cancel</Link>
                  </Button>
                  <p className="mt-2 flex items-start justify-center gap-1.5 font-description text-xs leading-4 text-semantic-v2-status-warning-foreground">
                    <ShieldAlert aria-hidden="true" className="size-3.5 shrink-0" />
                    Only approve a code you just requested yourself.
                  </p>
                </div>
              </form>
            )}
          </main>
        </Surface>
      </div>
    </div>
  );
}

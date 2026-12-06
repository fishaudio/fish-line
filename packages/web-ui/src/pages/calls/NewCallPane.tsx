import { Alert, AlertDescription, AlertTitle } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import { Chip } from "@fishaudio/design/chip";
import { cn } from "@fishaudio/design/cn";
import { Input } from "@fishaudio/design/input";
import { SegmentedControl, SegmentedControlItem } from "@fishaudio/design/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@fishaudio/design/select";
import { Skeleton } from "@fishaudio/design/skeleton";
import { Switch } from "@fishaudio/design/switch";
import { Textarea } from "@fishaudio/design/textarea";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { Field } from "../../components/field";
import {
  createCall,
  type CreateCallRequest,
  type Language,
  type MeResponse,
  type PhoneNumber,
  type UserProfile,
  type VoiceMode,
} from "../../lib/api";
import {
  errorMessage,
  formatDate,
  formatPhone,
  formatPhoneInternational,
  parsePhone,
} from "../../lib/format";
import { notify } from "../../lib/notify";
import {
  queryKeys,
  useCallDetail,
  useContactNames,
  useInboundContext,
  useProfile,
} from "../../lib/queries";
import { Link, navigate, useLocation } from "../../lib/router";
import {
  BRIEF_TEMPLATES,
  countWords,
  findPlaceholder,
  type BriefTemplate,
} from "./brief-templates";

export interface NewCallPaneProps {
  me: MeResponse;
}

const COLUMN = "mx-auto w-full max-w-[744px] px-5 [@container(min-width:600px)]:px-8";

const inlineLink =
  "whitespace-nowrap rounded-fish-xs text-semantic-v2-text-title underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus";

const NUMBER_MISSING = "Enter the number to call.";
const NUMBER_INVALID = "Enter a full phone number, for example (415) 555-0123.";
const BRIEF_MISSING = "Write a brief so your agent knows what to do.";
const BRIEF_PLACEHOLDER_LEFT = "Replace the parts in [brackets] with your details.";

const BRIEF_EXAMPLE =
  "Call Dr. Patel's office and move my Thursday cleaning to next week, mornings if possible. " +
  "Confirm there is no rescheduling fee, and check with me before agreeing to anything after " +
  "5:00 PM.";

/** A `to` query value. A literal `+` in a query string arrives as a space. */
function numberFromQuery(value: string | null): string {
  if (!value) return "";
  const e164 = parsePhone(value.startsWith(" ") ? `+${value.trim()}` : value);
  return e164 ? formatPhone(e164) : "";
}

function numberLabel(number: PhoneNumber): string {
  const formatted = formatPhone(number.e164);
  return number.label ? `${number.label} · ${formatted}` : formatted;
}

/** What the profile vault holds, as one short phrase; `null` when it is empty. */
function vaultSummary(profile: UserProfile): string | null {
  const parts: string[] = [];
  if (profile.full_name) parts.push("name");
  if (profile.dob) parts.push("date of birth");
  if (profile.ssn_last4) parts.push("SSN last 4");
  if (profile.address || profile.zip_code) parts.push("address");
  if (profile.email) parts.push("email");
  if (profile.callback_phone) parts.push("phone");
  const accounts = Object.keys(profile.accounts ?? {}).length;
  if (accounts > 0) parts.push(`${accounts} ${accounts === 1 ? "account" : "accounts"}`);
  if (parts.length === 0) return null;
  const text =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function OptionRow({
  title,
  titleId,
  description,
  inline = false,
  children,
}: {
  title: string;
  titleId: string;
  description: ReactNode;
  /** For a small control (a switch): it stays beside its label at every width. */
  inline?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex border-t border-semantic-v2-border-light px-4 py-3.5 first:border-t-0 [@container(min-width:600px)]:flex-row [@container(min-width:600px)]:items-center [@container(min-width:600px)]:justify-between [@container(min-width:600px)]:gap-6",
        inline ? "items-start justify-between gap-4" : "flex-col gap-3",
      )}
    >
      <div className={cn("flex min-w-0 flex-col gap-0.5", inline && "flex-1")}>
        <p
          id={titleId}
          className="font-heading text-sm font-medium leading-5 text-semantic-v2-text-title"
        >
          {title}
        </p>
        <div className="font-description text-xs leading-4 text-semantic-v2-text-description">
          {description}
        </div>
      </div>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  );
}

/** The composer for a new outbound call. */
export function NewCallPane({ me }: NewCallPaneProps) {
  const { params } = useLocation();
  const queryClient = useQueryClient();
  const profile = useProfile();
  const inbound = useInboundContext();
  const nameOf = useContactNames();
  const sourceId = params.get("from");
  const source = useCallDetail(sourceId);

  const [number, setNumber] = useState(() => numberFromQuery(params.get("to")));
  /** The number as it will be dialed, shown once the field is left or filled in for the user. */
  const [dialed, setDialed] = useState<string | null>(() => parsePhone(number));
  const [brief, setBrief] = useState("");
  const [opening, setOpening] = useState("");
  const [voiceMode, setVoiceMode] = useState<VoiceMode>("default");
  const [languageChoice, setLanguageChoice] = useState<Language | null>(null);
  const [shareProfile, setShareProfile] = useState(true);
  const [callerId, setCallerId] = useState(() => {
    if (me.numbers.length === 0) return "";
    return me.numbers.reduce((oldest, current) =>
      new Date(current.created_at).getTime() < new Date(oldest.created_at).getTime()
        ? current
        : oldest,
    ).id;
  });
  const [errors, setErrors] = useState<{ number?: string; brief?: string }>({});

  const numberRef = useRef<HTMLInputElement>(null);
  const briefRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<{ start: number; end: number } | null>(null);
  const voiceId = useId();
  const languageId = useId();
  const shareId = useId();
  const callerIdId = useId();

  const language = languageChoice ?? profile.data?.preferred_language ?? "en";
  const hasVoice = Boolean(me.user.default_voice_id);
  const canCall = me.numbers.length > 0;
  const contacts = (inbound.data?.vip_contacts ?? []).slice(0, 4);
  const ownerName = me.user.display_name?.trim();

  // "Call again": start from the earlier call, unless the owner already typed something.
  const appliedSource = useRef(false);
  useEffect(() => {
    const call = source.data;
    if (!call || appliedSource.current) return;
    appliedSource.current = true;
    if (call.counterparty_e164) {
      const e164 = call.counterparty_e164;
      setNumber((current) => current || formatPhone(e164));
      setDialed((current) => current ?? e164);
    }
    if (call.brief_markdown) {
      const earlier = call.brief_markdown;
      setBrief((current) => current || earlier);
    }
    setLanguageChoice((current) => current ?? call.language);
    if (call.phone_number_id && me.numbers.some((item) => item.id === call.phone_number_id)) {
      setCallerId(call.phone_number_id);
    }
  }, [source.data, me.numbers]);

  // On a desktop the composer is ready to type in: the number first, or the brief
  // when the number came with the link. Touch screens keep the keyboard down.
  useEffect(() => {
    if (sourceId || !window.matchMedia("(pointer: fine)").matches) return;
    if (numberRef.current?.value) briefRef.current?.focus();
    else numberRef.current?.focus();
  }, [sourceId]);

  // After a template is filled in, put the caret on its first [placeholder].
  useEffect(() => {
    const range = pendingSelection.current;
    if (!range || !briefRef.current) return;
    pendingSelection.current = null;
    briefRef.current.focus();
    briefRef.current.setSelectionRange(range.start, range.end);
  }, [brief]);

  const placeCall = useMutation({
    mutationFn: (request: CreateCallRequest) => createCall(request),
    networkMode: "always",
    onSuccess: async (result, request) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.calls });
      notify.success(`Calling ${formatPhone(request.to_e164)}`);
      navigate(`/calls/${result.call_id}`);
    },
  });

  const changeNumber = (value: string) => {
    setNumber(value);
    setDialed(null);
    // An error stays only until the number becomes valid.
    if (errors.number && parsePhone(value)) setErrors((current) => ({ ...current, number: undefined }));
  };

  const settleNumber = () => {
    const e164 = parsePhone(number);
    setDialed(e164);
    if (e164) {
      setNumber(formatPhone(e164));
      setErrors((current) => ({ ...current, number: undefined }));
    } else if (number.trim() !== "") {
      setErrors((current) => ({ ...current, number: NUMBER_INVALID }));
    }
  };

  const pickContact = (e164: string) => {
    setNumber(formatPhone(e164));
    setDialed(e164);
    setErrors((current) => ({ ...current, number: undefined }));
  };

  const changeBrief = (value: string) => {
    setBrief(value);
    if (errors.brief && value.trim() !== "" && !findPlaceholder(value)) {
      setErrors((current) => ({ ...current, brief: undefined }));
    }
  };

  const applyTemplate = (template: BriefTemplate) => {
    pendingSelection.current = findPlaceholder(template.brief);
    setBrief(template.brief);
    setErrors((current) => ({ ...current, brief: undefined }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (placeCall.isPending || !canCall) return;
    const e164 = parsePhone(number);
    const placeholder = findPlaceholder(brief);
    const next = {
      number: number.trim() === "" ? NUMBER_MISSING : e164 === null ? NUMBER_INVALID : undefined,
      brief:
        brief.trim() === "" ? BRIEF_MISSING : placeholder ? BRIEF_PLACEHOLDER_LEFT : undefined,
    };
    setErrors(next);
    if (next.number || e164 === null) {
      numberRef.current?.focus();
      return;
    }
    if (next.brief) {
      briefRef.current?.focus();
      if (placeholder) briefRef.current?.setSelectionRange(placeholder.start, placeholder.end);
      return;
    }
    placeCall.mutate({
      to_e164: e164,
      from_number_id: callerId || null,
      brief_markdown: brief.trim(),
      first_message: opening.trim() || null,
      language,
      voice_mode: voiceMode,
      include_profile: shareProfile,
    });
  };

  const submitOnShortcut = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.currentTarget.requestSubmit();
    }
  };

  const dialedName = dialed ? nameOf(dialed) : null;
  const words = countWords(brief);
  const briefLines = brief.split("\n").length;
  const sourceLoading = Boolean(sourceId) && source.isPending;
  const vault = profile.data ? vaultSummary(profile.data) : null;

  return (
    <form
      noValidate
      aria-label="New call"
      onSubmit={submit}
      onKeyDown={submitOnShortcut}
      className="flex min-h-0 flex-1 flex-col [container-type:inline-size]"
    >
      <div className="fish-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className={cn(COLUMN, "flex flex-col gap-6 pb-8 pt-5")}>
          {/* The top bar names the page; the form opens with what it is for. */}
          <div className="flex flex-col gap-1">
            <p className="max-w-[64ch] font-description text-sm leading-5 text-semantic-v2-text-description">
              Tell your agent who to call and what to get done. It calls right away and checks with
              you if something is outside the brief.
            </p>
            {source.data ? (
              <p className="pt-1 font-description text-xs leading-4 text-semantic-v2-text-description">
                Filled in from your call on {formatDate(source.data.created_at)}. Change anything
                before you place it.
              </p>
            ) : null}
          </div>

          {canCall ? null : (
            <Alert variant="warning" icon role="status">
              {/* The alert title is an h5 element; here it sits right under the page heading. */}
              <AlertTitle aria-level={2}>You need a phone number to place calls</AlertTitle>
              <AlertDescription>
                <p>
                  Your agent calls from a number on your line.{" "}
                  <Link to="/numbers" className={inlineLink}>
                    Get a number
                  </Link>
                </p>
              </AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-2">
            <Field
              label="Number to call"
              error={errors.number}
              hint={
                dialed ? (
                  <>
                    {dialedName ? `${dialedName} · ` : "Will call "}
                    <span className="font-code tabular-nums">
                      {formatPhoneInternational(dialed)}
                    </span>
                  </>
                ) : (
                  "Add + and the country code for numbers outside the US."
                )
              }
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  ref={numberRef}
                  id={id}
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  placeholder="(415) 555-0123"
                  value={number}
                  invalid={invalid}
                  aria-describedby={describedBy}
                  aria-required="true"
                  classNames={{ input: "font-code tabular-nums" }}
                  onChange={(event) => changeNumber(event.target.value)}
                  onBlur={settleNumber}
                />
              )}
            </Field>
            {contacts.length > 0 ? (
              <div role="group" aria-label="Saved contacts" className="flex flex-wrap gap-1.5">
                {contacts.map((contact) => {
                  const selected = parsePhone(number) === contact.phone_e164;
                  return (
                    <Chip
                      key={contact.phone_e164}
                      size="24"
                      icon={null}
                      selected={selected}
                      aria-pressed={selected}
                      // Keep focus where it is: leaving the number field would validate a
                      // half-typed number just before this chip replaces it.
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pickContact(contact.phone_e164)}
                    >
                      {contact.name}
                    </Chip>
                  );
                })}
              </div>
            ) : null}
          </div>

          <Field
            label="Call brief"
            error={errors.brief}
            hint={
              <span className="flex items-baseline justify-between gap-4">
                <span>Say what you want done, what to collect, and when to check with you.</span>
                {words > 0 ? (
                  <span className="shrink-0 tabular-nums text-semantic-v2-text-description">
                    {words} {words === 1 ? "word" : "words"}
                  </span>
                ) : null}
              </span>
            }
          >
            {({ id, describedBy, invalid }) => (
              <div className="relative">
                <Textarea
                  ref={briefRef}
                  id={id}
                  rows={Math.min(24, Math.max(10, briefLines + 1))}
                  placeholder={sourceLoading ? "" : BRIEF_EXAMPLE}
                  value={brief}
                  invalid={invalid}
                  aria-describedby={describedBy}
                  aria-required="true"
                  className="min-h-[220px] resize-y"
                  onChange={(event) => changeBrief(event.target.value)}
                />
                {brief === "" && !sourceLoading ? (
                  <div
                    role="group"
                    aria-label="Start from a template"
                    className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-center gap-1.5"
                  >
                    <span className="pr-0.5 font-description text-xs leading-4 text-semantic-v2-text-description">
                      Start from
                    </span>
                    {BRIEF_TEMPLATES.map((template) => (
                      <Chip
                        key={template.id}
                        size="24"
                        icon={null}
                        className="pointer-events-auto"
                        onClick={() => applyTemplate(template)}
                      >
                        {template.label}
                      </Chip>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </Field>

          <Field
            label="Opening line"
            optional
            hint="Leave empty to let your agent wait for the other side to speak first."
          >
            {({ id, describedBy }) => (
              <Input
                id={id}
                placeholder={
                  ownerName
                    ? `Hi, I'm calling for ${ownerName} about...`
                    : "Hi, I'm calling about..."
                }
                value={opening}
                aria-describedby={describedBy}
                onChange={(event) => setOpening(event.target.value)}
              />
            )}
          </Field>

          <section
            aria-label="Call options"
            className="rounded-fish-xl border border-semantic-v2-border-light"
          >
            <OptionRow
              title="Voice"
              titleId={voiceId}
              description={
                !hasVoice ? (
                  <>
                    Calls use the assistant voice for now.{" "}
                    <Link to="/voice" className={inlineLink}>
                      Set up your voice
                    </Link>
                  </>
                ) : voiceMode === "clone" ? (
                  "Your agent speaks in your cloned voice on this call."
                ) : voiceMode === "assistant" ? (
                  "Your agent speaks in the neutral assistant voice on this call."
                ) : (
                  <>
                    Default uses your voice when it is on in{" "}
                    <Link to="/voice" className={inlineLink}>
                      Voice
                    </Link>
                    . It is {me.user.voice_clone_enabled ? "on" : "off"} now.
                  </>
                )
              }
            >
              <SegmentedControl
                size="36"
                aria-labelledby={voiceId}
                value={voiceMode}
                onValueChange={(value) => setVoiceMode(value as VoiceMode)}
              >
                <SegmentedControlItem value="default">Default</SegmentedControlItem>
                <SegmentedControlItem value="clone" disabled={!hasVoice}>
                  My voice
                </SegmentedControlItem>
                <SegmentedControlItem value="assistant">Assistant voice</SegmentedControlItem>
              </SegmentedControl>
            </OptionRow>

            <OptionRow
              title="Language"
              titleId={languageId}
              description="The language your agent speaks on this call."
            >
              <SegmentedControl
                size="36"
                aria-labelledby={languageId}
                value={language}
                onValueChange={(value) => setLanguageChoice(value as Language)}
              >
                <SegmentedControlItem value="en">English</SegmentedControlItem>
                <SegmentedControlItem value="es">Spanish</SegmentedControlItem>
              </SegmentedControl>
            </OptionRow>

            <OptionRow
              inline
              title="Share my profile"
              titleId={shareId}
              description={
                <>
                  <p>Lets your agent confirm your identity with details from your profile vault.</p>
                  <div className="flex min-h-4 flex-wrap items-center gap-x-1.5 pt-0.5 text-semantic-v2-text-description">
                    {profile.isPending ? (
                      <Skeleton height={8} width={200} rounded="4" />
                    ) : (
                      <>
                        <span>{vault ? `${vault}.` : "Your vault is empty."}</span>
                        <Link to="/profile" className={inlineLink}>
                          {vault ? "Review" : "Add details"}
                        </Link>
                      </>
                    )}
                  </div>
                </>
              }
            >
              <Switch
                aria-labelledby={shareId}
                checked={shareProfile}
                onCheckedChange={setShareProfile}
              />
            </OptionRow>

            {canCall ? (
              <OptionRow
                title="Caller ID"
                titleId={callerIdId}
                description="The number the other side sees when your agent calls."
              >
                <Select value={callerId} onValueChange={setCallerId}>
                  <SelectTrigger
                    size="36"
                    aria-labelledby={callerIdId}
                    className="w-full [@container(min-width:600px)]:w-[248px]"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent align="end">
                    {me.numbers.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {numberLabel(item)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </OptionRow>
            ) : null}
          </section>
        </div>
      </div>

      <div className="shrink-0 border-t border-semantic-v2-border-light">
        <div className={cn(COLUMN, "flex flex-col gap-3 py-3")}>
          {placeCall.isError ? (
            <Alert variant="error" icon>
              <AlertDescription>
                {errorMessage(placeCall.error, "The call could not be placed. Try again.")}
              </AlertDescription>
            </Alert>
          ) : null}
          <div className="flex items-center justify-end gap-2">
            <Button asChild variant="ghost">
              <Link to="/calls">Cancel</Link>
            </Button>
            <Button
              type="submit"
              iconLeft={<Phone aria-hidden="true" />}
              loading={placeCall.isPending}
              disabled={!canCall}
            >
              Place call
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

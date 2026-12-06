import { cn } from "@fishaudio/design/cn";
import { Input } from "@fishaudio/design/input";
import { SearchableSelect, type SearchableSelectItem } from "@fishaudio/design/searchable-select";
import { SegmentedControl, SegmentedControlItem } from "@fishaudio/design/segmented-control";
import { Textarea } from "@fishaudio/design/textarea";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, useEffect, useId, useMemo, useRef, useState } from "react";

import { Field } from "../../components/field";
import { Section } from "../../components/page";
import { SaveBar } from "../../components/save-bar";
import {
  patchProfile,
  supportsProfileNotes,
  type UserProfile,
  type UserProfilePatch,
} from "../../lib/api";
import { notify } from "../../lib/notify";
import { queryKeys } from "../../lib/queries";
import { AccountsEditor } from "./AccountsEditor";
import {
  buildPatch,
  firstInvalidField,
  formatPhoneField,
  formatSsnInput,
  formatZipInput,
  formFromProfile,
  hasUnsavedChanges,
  isEmptyPatch,
  NOTES_MAX_LENGTH,
  todayIsoDate,
  toIsoDate,
  validateForm,
  type FieldKey,
  type ProfileEdits,
  type ProfileForm,
  type TextField,
} from "./profile-form";
import { SECTIONS } from "./sections";
import { SsnInput } from "./SsnInput";
import { US_STATES } from "./us-states";
import { VaultPage } from "./VaultPage";

const pair = "grid grid-cols-1 gap-4 sm:grid-cols-2";
const code = { input: "font-code tabular-nums" };

// The browser's own date field, quietened to sit beside the other inputs: its
// picker glyph matches the other in-field icons, and the empty mm/dd/yyyy
// pattern reads as a placeholder until the field is being typed in.
const dateInput = [
  "tabular-nums [&::-webkit-date-and-time-value]:text-left",
  "[&::-webkit-calendar-picker-indicator]:cursor-pointer",
  "[&::-webkit-calendar-picker-indicator]:opacity-50",
  "[&::-webkit-calendar-picker-indicator:hover]:opacity-100",
].join(" ");
const emptyDateInput = "[&:not(:focus)::-webkit-datetime-edit]:text-semantic-v2-text-helper";

const NOTES_PLACEHOLDER =
  "For example: I prefer morning appointments. Check with me before agreeing to anything " +
  "that costs money.";
const NOTES_LIMIT_LABEL = NOTES_MAX_LENGTH.toLocaleString("en-US");

const CLEAR_STATE = "__none__";
const STATE_ITEMS: readonly SearchableSelectItem[] = US_STATES.map((state) => ({
  value: state.code,
  label: state.name,
  keywords: [state.code],
}));

/** The list for the select: every state, a way to clear, and whatever unusual value is stored. */
function stateItems(current: string): readonly SearchableSelectItem[] {
  if (!current) return STATE_ITEMS;
  const known = STATE_ITEMS.some((item) => item.value === current);
  return [
    { value: CLEAR_STATE, label: "No state" },
    ...(known ? [] : [{ value: current, label: current }]),
    ...STATE_ITEMS,
  ];
}

export function ProfileEditor({ profile }: { profile: UserProfile }) {
  const queryClient = useQueryClient();
  const base = useMemo(() => formFromProfile(profile), [profile]);
  // Edits are kept apart from the loaded profile, so "changed" is always a
  // comparison against what the server holds and Discard is one reset.
  const [edits, setEdits] = useState<ProfileEdits>({});
  const form = useMemo<ProfileForm>(() => ({ ...base, ...edits }), [base, edits]);
  const errors = useMemo(() => validateForm(form), [form]);
  const dirty = useMemo(() => hasUnsavedChanges(profile, form), [profile, form]);

  const [touched, setTouched] = useState<ReadonlySet<FieldKey>>(() => new Set());
  const [showAllErrors, setShowAllErrors] = useState(false);
  const [ssnRevealed, setSsnRevealed] = useState(false);
  const controls = useRef(new Map<FieldKey, HTMLElement>());
  const notesCountId = useId();

  const save = useMutation({
    mutationFn: (patch: UserProfilePatch) => patchProfile(patch),
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKeys.profile, saved);
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    },
  });

  // Saving or discarding takes the save bar away, and with it the button that
  // held focus. Focus then moves to the page instead of falling to the document.
  const wasDirty = useRef(dirty);
  useEffect(() => {
    const focused = document.activeElement;
    const focusLost = wasDirty.current && !dirty && (!focused || focused === document.body);
    wasDirty.current = dirty;
    if (!focusLost) return;
    // Outside the app shell there is no main region, so the first field stands in.
    const page = document.getElementById("main") ?? controls.current.get("full_name");
    page?.focus({ preventScroll: true });
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const setField = <K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) => {
    setEdits((current) => ({ ...current, [key]: value }));
  };
  const touch = (key: FieldKey) => {
    setTouched((current) => (current.has(key) ? current : new Set(current).add(key)));
  };
  const errorFor = (key: FieldKey): string | null =>
    showAllErrors || touched.has(key) ? (errors[key] ?? null) : null;
  const register = (key: FieldKey) => (node: HTMLElement | null) => {
    if (node) controls.current.set(key, node);
    else controls.current.delete(key);
  };
  const bind = (field: TextField, format?: (raw: string) => string) => ({
    ref: register(field),
    value: form[field],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setField(field, format ? format(event.target.value) : event.target.value);
    },
    onBlur: () => touch(field),
  });

  const reset = () => {
    setEdits({});
    setTouched(new Set());
    setShowAllErrors(false);
    setSsnRevealed(false);
  };

  const handleSave = () => {
    const invalid = firstInvalidField(form, errors);
    if (invalid) {
      setShowAllErrors(true);
      const control = controls.current.get(invalid);
      control?.focus();
      control?.scrollIntoView({ block: "center" });
      return;
    }
    const patch = buildPatch(profile, form);
    if (isEmptyPatch(patch)) {
      reset();
      return;
    }
    save.mutate(patch, {
      onSuccess: () => {
        reset();
        notify.success("Profile saved");
      },
      onError: (error) => {
        notify.error(error, "Your changes were not saved. Check your connection and try again.");
      },
    });
  };

  const unreadableDob = Boolean(profile.dob?.trim()) && !toIsoDate(profile.dob ?? "");
  const notesError = errorFor("notes");

  return (
    <VaultPage
      footer={
        <SaveBar visible={dirty} saving={save.isPending} onSave={handleSave} onDiscard={reset} />
      }
    >
      <form
        noValidate
        className="flex flex-col gap-6 pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (dirty && !save.isPending) handleSave();
        }}
      >
        <Section {...SECTIONS.identity}>
          <div className={pair}>
            <Field label="Full legal name" error={errorFor("full_name")}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  autoComplete="name"
                  {...bind("full_name")}
                />
              )}
            </Field>
            <Field
              label="Preferred name"
              hint="What your agent calls you"
              error={errorFor("preferred_name")}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  autoComplete="nickname"
                  {...bind("preferred_name")}
                />
              )}
            </Field>
          </div>
          <div className={pair}>
            <Field
              label="Date of birth"
              hint={
                unreadableDob && !form.dob
                  ? `Saved as "${profile.dob}". Pick a date to replace it.`
                  : undefined
              }
              error={errorFor("dob")}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  type="date"
                  min="1900-01-01"
                  max={todayIsoDate()}
                  autoComplete="bday"
                  classNames={{ input: cn(dateInput, !form.dob && emptyDateInput) }}
                  {...bind("dob")}
                />
              )}
            </Field>
            <Field label="Last 4 of SSN" error={errorFor("ssn_last4")}>
              {({ id, describedBy, invalid }) => (
                <SsnInput
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  revealed={ssnRevealed}
                  onRevealedChange={setSsnRevealed}
                  {...bind("ssn_last4", formatSsnInput)}
                />
              )}
            </Field>
          </div>
        </Section>

        <Section {...SECTIONS.contact}>
          <div className={pair}>
            <Field label="Email" error={errorFor("email")}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="name@example.com"
                  {...bind("email")}
                />
              )}
            </Field>
            <Field
              label="Callback phone"
              hint="Given out when someone needs to call you back"
              error={errorFor("callback_phone")}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="(415) 555-0199"
                  classNames={code}
                  {...bind("callback_phone")}
                  onBlur={() => {
                    // A complete number is tidied for reading; an unfinished one is left as typed.
                    const readable = formatPhoneField(form.callback_phone);
                    if (readable !== form.callback_phone) setField("callback_phone", readable);
                    touch("callback_phone");
                  }}
                />
              )}
            </Field>
          </div>
        </Section>

        <Section {...SECTIONS.address}>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label="Street address" error={errorFor("address")} className="col-span-full">
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  autoComplete="street-address"
                  {...bind("address")}
                />
              )}
            </Field>
            <Field label="City" error={errorFor("city")} className="col-span-2">
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  autoComplete="address-level2"
                  {...bind("city")}
                />
              )}
            </Field>
            <Field label="State" error={errorFor("state")}>
              {({ id, describedBy, invalid }) => (
                <SearchableSelect
                  ref={register("state")}
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  value={form.state}
                  onValueChange={(value) => setField("state", value === CLEAR_STATE ? "" : value)}
                  items={stateItems(form.state)}
                  renderValue={(item) => item.value}
                  placeholder="Select"
                  searchPlaceholder="Search states"
                  emptyText="No state matches"
                  optionsLabel="States"
                  searchable
                />
              )}
            </Field>
            <Field label="ZIP code" error={errorFor("zip_code")}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  inputMode="numeric"
                  autoComplete="postal-code"
                  placeholder="94104"
                  classNames={code}
                  {...bind("zip_code", formatZipInput)}
                />
              )}
            </Field>
          </div>
        </Section>

        <Section {...SECTIONS.accounts}>
          <AccountsEditor
            rows={form.accounts}
            onChange={(rows) => setField("accounts", rows)}
            errorFor={errorFor}
            onTouch={touch}
            register={register}
          />
        </Section>

        {/* Shown only when the server stores notes; otherwise saving them would silently drop them. */}
        {supportsProfileNotes(profile) ? (
          <Section {...SECTIONS.notes}>
            <div className="flex flex-col gap-1">
              <Textarea
                aria-label="Notes"
                aria-describedby={notesCountId}
                invalid={Boolean(notesError)}
                rows={5}
                maxLength={NOTES_MAX_LENGTH}
                placeholder={NOTES_PLACEHOLDER}
                className="resize-y"
                {...bind("notes")}
              />
              {/* Set like the greeting note counter in Screening: mono, bottom left. */}
              <p
                id={notesCountId}
                className={cn(
                  "font-code text-xs leading-4 tabular-nums",
                  form.notes.length > NOTES_MAX_LENGTH
                    ? "text-semantic-v2-status-danger-foreground"
                    : "text-semantic-v2-text-description",
                )}
              >
                {form.notes.length.toLocaleString("en-US")} / {NOTES_LIMIT_LABEL}
                <span className="sr-only"> characters</span>
              </p>
              {notesError ? (
                <p
                  role="alert"
                  className="font-description text-xs leading-4 text-semantic-v2-status-danger-foreground"
                >
                  {notesError}
                </p>
              ) : null}
            </div>
          </Section>
        ) : null}

        <Section {...SECTIONS.defaults}>
          <Field label="Preferred language" hint="Used when a call does not specify one.">
            {({ id, describedBy }) => (
              <SegmentedControl
                id={id}
                aria-label="Preferred language"
                aria-describedby={describedBy}
                value={form.preferred_language}
                onValueChange={(value) => setField("preferred_language", value === "es" ? "es" : "en")}
              >
                <SegmentedControlItem value="en">English</SegmentedControlItem>
                <SegmentedControlItem value="es">Spanish</SegmentedControlItem>
              </SegmentedControl>
            )}
          </Field>
        </Section>
        {/* Lets Enter in a field save, as in any form. The visible buttons are in the save bar. */}
        <button type="submit" tabIndex={-1} aria-hidden="true" className="sr-only" />
      </form>
    </VaultPage>
  );
}

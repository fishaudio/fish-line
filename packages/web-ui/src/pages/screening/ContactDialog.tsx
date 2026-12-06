import { Alert, AlertDescription } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import { DialogDescription, StandardDialogTitle, StandardModal } from "@fishaudio/design/dialog";
import { Input } from "@fishaudio/design/input";
import { Label } from "@fishaudio/design/label";
import { Switch } from "@fishaudio/design/switch";
import { type FormEvent, useId, useState } from "react";

import { Field } from "../../components/field";
import type { VipContact } from "../../lib/api";
import { errorMessage, formatPhone } from "../../lib/format";
import { notify } from "../../lib/notify";
import { PHONE_FORMAT_HINT, parsePhone } from "./phone";
import type { SaveInbound } from "./use-inbound-save";

export type ContactDialogTarget = { mode: "add" } | { mode: "edit"; contact: VipContact };

interface FormErrors {
  name: string | null;
  phone: string | null;
}

const NO_ERRORS: FormErrors = { name: null, phone: null };

/** Adds a VIP contact or edits one. Pass `null` as the target to close. */
export function ContactDialog({
  target,
  contacts,
  ringThrough: ringThroughSupported,
  save,
  onClose,
  onClosed,
}: {
  target: ContactDialogTarget | null;
  contacts: VipContact[];
  /** Whether this server stores ring through; the switch is hidden when it does not. */
  ringThrough: boolean;
  save: SaveInbound;
  onClose: () => void;
  /** Runs once the dialog has closed, to put focus back where it came from. */
  onClosed?: () => void;
}) {
  const formId = useId();
  const ringId = useId();
  const open = target !== null;
  // The last target stays on screen while the dialog animates out.
  const [shown, setShown] = useState(target);
  const [wasOpen, setWasOpen] = useState(open);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [ringThrough, setRingThrough] = useState(true);
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (target && target !== shown) setShown(target);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (target) {
      const contact = target.mode === "edit" ? target.contact : null;
      setName(contact?.name ?? "");
      setPhone(contact ? formatPhone(contact.phone_e164) : "");
      setNote(contact?.notes ?? "");
      setRingThrough(contact ? contact.ring_through === true : true);
      setErrors(NO_ERRORS);
      setFailure(null);
    }
  }

  if (!shown) return null;

  const editing = shown.mode === "edit" ? shown.contact : null;

  const validate = (): { contact: VipContact } | { errors: FormErrors } => {
    const trimmedName = name.trim();
    const e164 = parsePhone(phone);
    const duplicate =
      e164 !== null &&
      contacts.some((item) => item.phone_e164 === e164 && item.phone_e164 !== editing?.phone_e164);
    const found: FormErrors = {
      name: trimmedName ? null : "Enter a name.",
      phone: !phone.trim()
        ? "Enter a phone number."
        : e164 === null
          ? PHONE_FORMAT_HINT
          : duplicate
            ? "This number is already a VIP contact."
            : null,
    };
    if (found.name || found.phone || e164 === null) return { errors: found };
    return {
      contact: {
        name: trimmedName,
        phone_e164: e164,
        notes: note.trim() || null,
        ...(ringThroughSupported ? { ring_through: ringThrough } : {}),
      },
    };
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const result = validate();
    if ("errors" in result) {
      setErrors(result.errors);
      return;
    }
    const { contact } = result;
    setErrors(NO_ERRORS);
    setFailure(null);
    setSaving(true);
    try {
      await save((context) => ({
        ...context,
        vip_contacts: editing
          ? context.vip_contacts.map((item) =>
              item.phone_e164 === editing.phone_e164 ? contact : item,
            )
          : [...context.vip_contacts, contact],
      }));
      notify.success(editing ? `Saved ${contact.name}` : `Added ${contact.name} to VIP contacts`);
      onClose();
    } catch (cause) {
      setFailure(errorMessage(cause, "This contact could not be saved. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <StandardModal
      isOpen={open}
      onClose={onClose}
      closeOnOverlayClick={!saving}
      describedByContent
      disableOpenAutoFocus
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        onClosed?.();
      }}
      headerContent={
        <>
          <StandardDialogTitle>{editing ? "Edit VIP contact" : "Add VIP contact"}</StandardDialogTitle>
          <DialogDescription className="text-pretty">
            Your agent recognises this person by their number and keeps your note in mind.
          </DialogDescription>
        </>
      }
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            {editing ? "Save" : "Add contact"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
        className="flex flex-col gap-4 p-4"
      >
        <Field label="Name" error={errors.name}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              invalid={invalid}
              autoFocus
              autoComplete="off"
              maxLength={60}
              placeholder="Maya Chen"
              value={name}
              disabled={saving}
              onChange={(event) => {
                setName(event.target.value);
                setErrors((current) => ({ ...current, name: null }));
              }}
            />
          )}
        </Field>
        <Field label="Phone number" error={errors.phone}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="tel"
              aria-describedby={describedBy}
              invalid={invalid}
              autoComplete="off"
              placeholder="(415) 555-0123"
              value={phone}
              disabled={saving}
              classNames={{ input: "font-code tabular-nums" }}
              onChange={(event) => {
                setPhone(event.target.value);
                setErrors((current) => ({ ...current, phone: null }));
              }}
            />
          )}
        </Field>
        <Field label="Note" optional hint="What your agent should know when this person calls.">
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              autoComplete="off"
              maxLength={140}
              placeholder="Sister. Always put her through."
              value={note}
              disabled={saving}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </Field>
        {ringThroughSupported ? (
          <div className="flex items-start justify-between gap-4 rounded-fish-lg bg-semantic-v2-fill-weak px-3 py-2.5">
            <div className="flex min-w-0 flex-col gap-0.5">
              <Label htmlFor={ringId}>Ring through</Label>
              <p
                id={`${ringId}-note`}
                className="font-description text-xs leading-4 text-semantic-v2-text-description"
              >
                Send their calls straight to you, even during Do Not Disturb.
              </p>
            </div>
            <Switch
              id={ringId}
              aria-describedby={`${ringId}-note`}
              checked={ringThrough}
              disabled={saving}
              onCheckedChange={setRingThrough}
            />
          </div>
        ) : null}
        {failure ? (
          <Alert variant="error" icon>
            <AlertDescription>{failure}</AlertDescription>
          </Alert>
        ) : null}
      </form>
    </StandardModal>
  );
}

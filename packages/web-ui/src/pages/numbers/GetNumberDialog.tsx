import { Alert, AlertDescription } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import { DialogDescription, StandardDialogTitle, StandardModal } from "@fishaudio/design/dialog";
import { Input } from "@fishaudio/design/input";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";

import { Field } from "../../components/field";
import { ApiError, purchaseNumber, type AvailablePhoneNumber } from "../../lib/api";
import { errorMessage, formatPhone } from "../../lib/format";
import { notify } from "../../lib/notify";
import { queryKeys } from "../../lib/queries";

/** Confirms adding one available number to the line, with an optional label. Pass `null` to close. */
export function GetNumberDialog({
  number,
  onClose,
  onAdded,
  onClosed,
}: {
  number: AvailablePhoneNumber | null;
  onClose: () => void;
  onAdded: (e164: string) => void;
  /** Runs once the dialog has closed, to put focus back where it came from. */
  onClosed?: () => void;
}) {
  const queryClient = useQueryClient();
  const formId = useId();
  const open = number !== null;
  // The last number stays on screen while the dialog animates out.
  const [shown, setShown] = useState(number);
  const [wasOpen, setWasOpen] = useState(open);
  const [label, setLabel] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (number && number !== shown) setShown(number);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setLabel("");
      setError(null);
    }
  }

  if (!shown) return null;

  const formatted = formatPhone(shown.e164);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (adding) return;
    setAdding(true);
    setError(null);
    try {
      await purchaseNumber(shown.e164, label);
      notify.success(`Added ${formatted} to your line`);
      onAdded(shown.e164);
      onClose();
    } catch (cause) {
      // Refresh owned numbers (`me.numbers`) in case the server completed the purchase before the response dropped.
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      const lostConnection =
        !(cause instanceof ApiError) || cause.status === 0 || cause.status >= 500;
      const fallback = lostConnection
        ? "Connection was lost before confirmation. Check your numbers list before trying another."
        : "This number could not be added. Try another one.";
      setError(errorMessage(cause, fallback));
    } finally {
      setAdding(false);
    }
  };

  return (
    <StandardModal
      isOpen={open}
      onClose={onClose}
      closeOnOverlayClick={!adding}
      describedByContent
      disableOpenAutoFocus
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        onClosed?.();
      }}
      headerContent={
        <>
          <StandardDialogTitle>
            Add <span className="font-code tabular-nums">{formatted}</span> to your line
          </StandardDialogTitle>
          <DialogDescription className="text-pretty">
            It is added to your Fish Audio account and starts answering right away.
          </DialogDescription>
        </>
      }
      footer={
        <>
          <Button variant="secondary" disabled={adding} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={adding}>
            Get number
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
        <Field label="Label" optional hint="A name only you see, to tell your numbers apart.">
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              autoFocus
              autoComplete="off"
              maxLength={40}
              placeholder="Main line"
              value={label}
              disabled={adding}
              onChange={(event) => setLabel(event.target.value)}
            />
          )}
        </Field>
        {error ? (
          <Alert variant="error" icon>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </form>
    </StandardModal>
  );
}

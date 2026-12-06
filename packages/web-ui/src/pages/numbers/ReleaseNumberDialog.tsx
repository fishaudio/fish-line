import { Alert, AlertDescription } from "@fishaudio/design/alert";
import { ConfirmModal } from "@fishaudio/design/dialog";
import { Input } from "@fishaudio/design/input";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";

import { Field } from "../../components/field";
import { releaseNumber, type PhoneNumber } from "../../lib/api";
import { errorMessage, formatPhone } from "../../lib/format";
import { notify } from "../../lib/notify";
import { queryKeys } from "../../lib/queries";

/**
 * Releasing a number cannot be undone, so the confirm action stays locked
 * until the last four digits are typed. Pass `null` to close.
 */
export function ReleaseNumberDialog({
  number,
  onClose,
  onClosed,
}: {
  number: PhoneNumber | null;
  onClose: () => void;
  /** Runs once the dialog has closed, to put focus back where it came from. */
  onClosed?: () => void;
}) {
  const queryClient = useQueryClient();
  const open = number !== null;
  // The last number stays on screen while the dialog animates out.
  const [shown, setShown] = useState(number);
  const [wasOpen, setWasOpen] = useState(open);
  const [typed, setTyped] = useState("");
  const [releasing, setReleasing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (number && number !== shown) setShown(number);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTyped("");
      setError(null);
    }
  }

  // Focus opens on Cancel: the safe choice for an action that cannot be undone.
  const focusCancel = useCallback((label: HTMLSpanElement | null) => {
    label?.closest("button")?.focus();
  }, []);

  if (!shown) return null;

  const formatted = formatPhone(shown.e164);
  const lastFour = shown.e164.slice(-4);
  const matches = typed === lastFour;

  const release = async () => {
    if (!matches || releasing) return;
    setReleasing(true);
    setError(null);
    try {
      await releaseNumber(shown.id);
      notify.success(`Released ${formatted}`);
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      onClose();
    } catch (cause) {
      setError(errorMessage(cause, "This number could not be released. Try again."));
    } finally {
      setReleasing(false);
    }
  };

  return (
    <ConfirmModal
      open={open}
      onClose={onClose}
      danger
      disableOpenAutoFocus
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        onClosed?.();
      }}
      title={
        <>
          Release <span className="font-code tabular-nums">{formatted}</span>?
        </>
      }
      description="People who call this number will no longer reach your line. A released number cannot be recovered."
      confirmText="Release number"
      cancelText={<span ref={focusCancel}>Cancel</span>}
      confirmDisabled={!matches}
      loading={releasing}
      onConfirm={() => void release()}
      footerLead={
        <Field
          className="pb-2"
          label={
            <>
              Type <span className="font-code tabular-nums">{lastFour}</span> to confirm
            </>
          }
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={typed}
              disabled={releasing}
              classNames={{ input: "font-code tabular-nums" }}
              onChange={(event) => setTyped(event.target.value.replace(/\D/g, ""))}
              onKeyDown={(event) => {
                if (event.key === "Enter") void release();
              }}
            />
          )}
        </Field>
      }
    >
      {error ? (
        <Alert variant="error" icon>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </ConfirmModal>
  );
}

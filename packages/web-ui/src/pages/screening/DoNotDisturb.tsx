import { Alert, AlertDescription } from "@fishaudio/design/alert";
import { Label } from "@fishaudio/design/label";
import { Switch } from "@fishaudio/design/switch";
import { useId } from "react";

import { notify } from "../../lib/notify";
import type { SaveInbound } from "./use-inbound-save";

export function DoNotDisturb({
  enabled,
  ringThrough,
  save,
}: {
  enabled: boolean;
  /** Whether VIP contacts can be set to ring through on this server. */
  ringThrough: boolean;
  save: SaveInbound;
}) {
  const id = useId();
  const noteId = `${id}-note`;

  const toggle = (next: boolean) => {
    save((context) => ({ ...context, dnd_enabled: next }), { optimistic: true }).catch(
      (error: unknown) => {
        notify.error(error, "Do Not Disturb could not be changed. Try again.");
      },
    );
  };

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Label htmlFor={id}>Hold my calls</Label>
          {enabled ? null : (
            <p
              id={noteId}
              className="font-description text-xs leading-4 text-semantic-v2-text-description"
            >
              Your agent screens unknown callers and transfers the important ones to you.
            </p>
          )}
        </div>
        <Switch id={id} checked={enabled} aria-describedby={noteId} onCheckedChange={toggle} />
      </div>
      {enabled ? (
        <Alert id={noteId} variant="warning" icon role="status">
          <AlertDescription>
            {ringThrough
              ? "Do Not Disturb is on. Your agent takes a message for everyone except contacts set to ring through."
              : "Do Not Disturb is on. Your agent takes a message for everyone who calls."}
          </AlertDescription>
        </Alert>
      ) : null}
    </>
  );
}

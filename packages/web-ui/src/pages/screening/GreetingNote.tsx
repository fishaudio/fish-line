import { Button } from "@fishaudio/design/button";
import { cn } from "@fishaudio/design/cn";
import { Textarea } from "@fishaudio/design/textarea";
import { type FormEvent, useId, useState } from "react";

import { notify } from "../../lib/notify";
import type { SaveInbound } from "./use-inbound-save";

export const GREETING_NOTE_MAX = 500;

/**
 * Context the agent keeps in mind when it answers. `labelledBy` is the id of
 * the section title, which names the field.
 */
export function GreetingNote({
  note,
  labelledBy,
  save,
}: {
  note: string | null;
  labelledBy: string;
  save: SaveInbound;
}) {
  const counterId = useId();
  const saved = note ?? "";
  const [value, setValue] = useState(saved);
  const [synced, setSynced] = useState(saved);
  const [saving, setSaving] = useState(false);

  // Follow the saved note when it changes underneath, unless an edit is in progress.
  if (saved !== synced) {
    if (value.trim() === synced) setValue(saved);
    setSynced(saved);
  }

  const tooLong = value.length > GREETING_NOTE_MAX;
  const changed = value.trim() !== saved;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!changed || tooLong || saving) return;
    const next = value.trim();
    setSaving(true);
    try {
      const context = await save((current) => ({
        ...current,
        custom_greeting_note: next || null,
      }));
      const stored = context.custom_greeting_note ?? "";
      setValue(stored);
      setSynced(stored);
      notify.success(stored ? "Greeting note saved" : "Greeting note cleared");
    } catch (cause) {
      notify.error(cause, "Your greeting note could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-2">
      <Textarea
        rows={4}
        aria-labelledby={labelledBy}
        aria-describedby={counterId}
        invalid={tooLong}
        maxLength={GREETING_NOTE_MAX}
        placeholder="In meetings until 3 PM. Take a message and text me a summary."
        value={value}
        disabled={saving}
        className="resize-none"
        onChange={(event) => setValue(event.target.value)}
      />
      <div className="flex items-center justify-between gap-3">
        <p
          id={counterId}
          className={cn(
            "font-code text-xs leading-4 tabular-nums",
            tooLong
              ? "text-semantic-v2-status-danger-foreground"
              : "text-semantic-v2-text-description",
          )}
        >
          {value.length} / {GREETING_NOTE_MAX}
          <span className="sr-only"> characters</span>
        </p>
        <Button
          type="submit"
          variant="secondary"
          size="32"
          loading={saving}
          disabled={!changed || tooLong}
        >
          Save note
        </Button>
      </div>
    </form>
  );
}

import { Button } from "@fishaudio/design/button";
import { Input } from "@fishaudio/design/input";
import { useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { type FormEvent, useState } from "react";

import { Field } from "../../components/field";
import { patchMe, type MeResponse } from "../../lib/api";
import { notify } from "../../lib/notify";
import { queryKeys } from "../../lib/queries";
import { PHONE_FORMAT_HINT, parsePhone, phoneFieldValue } from "./phone";

/** The owner's own mobile: where the agent sends a call that should reach them. */
export function TransferNumber({ phone }: { phone: string | null }) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(() => phoneFieldValue(phone));
  const [synced, setSynced] = useState(phone);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  // The saved number can change underneath (a refetch, another tab); follow
  // it unless something is being typed.
  if (phone !== synced) {
    if (value.trim() === phoneFieldValue(synced)) setValue(phoneFieldValue(phone));
    setSynced(phone);
  }

  const empty = value.trim() === "";
  const parsed = empty ? null : parsePhone(value);
  const valid = empty || parsed !== null;
  const changed = (parsed ?? "") !== (phone ?? "");
  const error = touched && !valid ? PHONE_FORMAT_HINT : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!valid || !changed || saving) return;
    setSaving(true);
    try {
      const user = await patchMe({ personal_phone_e164: parsed });
      queryClient.setQueryData<MeResponse>(queryKeys.me, (me) => (me ? { ...me, user } : me));
      setValue(phoneFieldValue(user.personal_phone_e164));
      setSynced(user.personal_phone_e164);
      setTouched(false);
      notify.success(user.personal_phone_e164 ? "Transfer number saved" : "Transfer number removed");
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    } catch (cause) {
      notify.error(cause, "Your transfer number could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)}>
      <Field
        label="Your mobile"
        error={error}
        hint={
          empty ? (
            // The icon carries the warning colour; text this small needs the body colour.
            <span className="flex items-start gap-1.5 text-semantic-v2-text-body">
              <TriangleAlert
                aria-hidden="true"
                className="mt-px size-3.5 shrink-0 text-semantic-v2-status-warning-foreground"
              />
              Transfers are off without a mobile number. Your agent takes a message instead.
            </span>
          ) : undefined
        }
      >
        {({ id, describedBy, invalid }) => (
          <div className="flex items-center gap-2">
            <Input
              id={id}
              type="tel"
              aria-describedby={describedBy}
              invalid={invalid}
              autoComplete="tel"
              placeholder="(415) 555-0123"
              value={value}
              disabled={saving}
              className="sm:max-w-[280px]"
              classNames={{ input: "font-code tabular-nums" }}
              onChange={(event) => setValue(event.target.value)}
              onBlur={() => setTouched(true)}
            />
            <Button type="submit" variant="secondary" loading={saving} disabled={!valid || !changed}>
              Save
            </Button>
          </div>
        )}
      </Field>
    </form>
  );
}

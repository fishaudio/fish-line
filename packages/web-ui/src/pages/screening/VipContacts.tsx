import { Button } from "@fishaudio/design/button";
import { ConfirmModal } from "@fishaudio/design/dialog";
import { EmptyState } from "@fishaudio/design/empty-state";
import { Switch } from "@fishaudio/design/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@fishaudio/design/tooltip";
import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { type FocusEvent, useId, useRef, useState } from "react";

import type { VipContact } from "../../lib/api";
import { formatPhone } from "../../lib/format";
import { notify } from "../../lib/notify";
import { ContactDialog, type ContactDialogTarget } from "./ContactDialog";
import type { SaveInbound } from "./use-inbound-save";

function ContactRow({
  contact,
  onRingThrough,
  onEdit,
  onRemove,
  removeButtonRef,
  onButtonFocus,
}: {
  contact: VipContact;
  /** Omitted when the server does not store ring through. */
  onRingThrough?: (next: boolean) => void;
  /** Both receive the pressed button, so focus can return to it when the dialog closes. */
  onEdit: (button: HTMLButtonElement) => void;
  onRemove: (button: HTMLButtonElement) => void;
  removeButtonRef: (button: HTMLButtonElement | null) => void;
  /** Sees focus arrive on either button before its tooltip does. */
  onButtonFocus: (event: FocusEvent) => void;
}) {
  const ringId = useId();
  const note = contact.notes?.trim();
  return (
    <li className="flex flex-col gap-x-4 gap-y-2 border-t border-semantic-v2-border-light px-4 py-3 first:border-t-0 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex min-w-0 items-baseline gap-2">
          <span className="truncate font-heading text-sm font-medium leading-5 text-semantic-v2-text-title">
            {contact.name}
          </span>
          <span className="shrink-0 font-code text-xs leading-4 tabular-nums text-semantic-v2-text-description">
            {formatPhone(contact.phone_e164)}
          </span>
        </p>
        {note ? (
          <p
            title={note}
            className="truncate font-description text-xs leading-4 text-semantic-v2-text-description"
          >
            {note}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1 max-sm:justify-between">
        {onRingThrough ? (
          <span className="mr-2 flex items-center gap-2">
            <label
              htmlFor={ringId}
              className="cursor-pointer font-description text-xs leading-4 text-semantic-v2-text-description"
            >
              Ring through
            </label>
            <Switch
              id={ringId}
              size="16"
              aria-label={`Ring through for ${contact.name}`}
              checked={contact.ring_through === true}
              onCheckedChange={onRingThrough}
            />
          </span>
        ) : null}
        <span className="flex items-center">
          <Tooltip>
            <TooltipTrigger asChild onFocus={onButtonFocus}>
              <Button
                variant="ghost"
                size="32"
                iconOnly
                aria-label={`Edit ${contact.name}`}
                onClick={(event) => onEdit(event.currentTarget)}
              >
                <Pencil />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Edit</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild onFocus={onButtonFocus}>
              <Button
                ref={removeButtonRef}
                variant="ghost"
                size="32"
                iconOnly
                aria-label={`Remove ${contact.name}`}
                onClick={(event) => onRemove(event.currentTarget)}
              >
                <Trash2 />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Remove</TooltipContent>
          </Tooltip>
        </span>
      </div>
    </li>
  );
}

export function VipContacts({
  contacts,
  ringThrough,
  save,
}: {
  contacts: VipContact[];
  /** Whether this server stores ring through; the switches are hidden when it does not. */
  ringThrough: boolean;
  save: SaveInbound;
}) {
  const [editing, setEditing] = useState<ContactDialogTarget | null>(null);
  const [removing, setRemoving] = useState<VipContact | null>(null);
  // The last contact stays in the confirmation while it animates out.
  const [removeShown, setRemoveShown] = useState<VipContact | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const returnFocusTo = useRef<HTMLElement | null>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  // The numbers of the rows around the one being removed: the next one, then the previous one.
  const neighbours = useRef<string[]>([]);
  const returningFocus = useRef(false);

  if (removing && removing !== removeShown) setRemoveShown(removing);

  // Both dialogs open from state, so nothing hands focus back when they close.
  const restoreFocus = () => {
    const opener = returnFocusTo.current;
    const nearby = neighbours.current;
    returnFocusTo.current = null;
    neighbours.current = [];
    // A removed row takes its buttons with it: focus then goes to a neighbouring row, and to
    // Add contact when there is none (or when the first contact has replaced the empty state).
    const target = opener?.isConnected
      ? opener
      : (nearby.map((phone) => removeButtons.current.get(phone)).find(Boolean) ??
        addButtonRef.current);
    // A row button shows its tooltip on focus. That suits someone tabbing to it, not focus
    // handed back by a closing dialog, where the label would hang over the row.
    returningFocus.current = true;
    target?.focus();
    returningFocus.current = false;
  };
  const keepTooltipShut = (event: FocusEvent) => {
    if (returningFocus.current) event.preventDefault();
  };

  const addButton = (
    <Button
      ref={addButtonRef}
      variant="outline"
      size="32"
      iconLeft={<Plus />}
      onClick={(event) => {
        returnFocusTo.current = event.currentTarget;
        setEditing({ mode: "add" });
      }}
    >
      Add contact
    </Button>
  );

  const setRingThrough = (contact: VipContact, next: boolean) => {
    save(
      (context) => ({
        ...context,
        vip_contacts: context.vip_contacts.map((item) =>
          item.phone_e164 === contact.phone_e164 ? { ...item, ring_through: next } : item,
        ),
      }),
      { optimistic: true },
    ).catch((error: unknown) => {
      notify.error(error, `Ring through could not be changed for ${contact.name}. Try again.`);
    });
  };

  const remove = async () => {
    if (!removing || removeBusy) return;
    const contact = removing;
    const index = contacts.findIndex((item) => item.phone_e164 === contact.phone_e164);
    neighbours.current =
      index < 0
        ? []
        : [
            ...contacts.slice(index + 1, index + 2),
            ...contacts.slice(Math.max(index - 1, 0), index),
          ].map((item) => item.phone_e164);
    setRemoveBusy(true);
    try {
      await save((context) => ({
        ...context,
        vip_contacts: context.vip_contacts.filter((item) => item.phone_e164 !== contact.phone_e164),
      }));
      notify.success(`Removed ${contact.name} from VIP contacts`);
      setRemoving(null);
    } catch (cause) {
      notify.error(cause, `${contact.name} could not be removed. Try again.`);
    } finally {
      setRemoveBusy(false);
    }
  };

  return (
    <>
      {contacts.length === 0 ? (
        <div className="rounded-fish-xl border border-semantic-v2-border-light">
          <EmptyState
            className="px-6 py-10"
            classNames={{ title: "text-head-5", copy: "max-w-[340px]" }}
            illustration={
              <span className="flex size-10 items-center justify-center rounded-full bg-semantic-v2-fill-weak">
                <Star aria-hidden="true" className="size-[18px]" />
              </span>
            }
            title="No VIP contacts yet"
            description="Add the people your agent should know by name when they call."
            action={addButton}
          />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="font-description text-xs leading-4 text-semantic-v2-text-description">
              <span className="font-code tabular-nums">{contacts.length}</span>{" "}
              {contacts.length === 1 ? "contact" : "contacts"}
            </p>
            {addButton}
          </div>
          <ul
            aria-label="VIP contacts"
            className="-mt-1 rounded-fish-xl border border-semantic-v2-border-light"
          >
            {contacts.map((contact) => (
              <ContactRow
                key={contact.phone_e164}
                contact={contact}
                onRingThrough={ringThrough ? (next) => setRingThrough(contact, next) : undefined}
                onEdit={(button) => {
                  returnFocusTo.current = button;
                  setEditing({ mode: "edit", contact });
                }}
                onRemove={(button) => {
                  returnFocusTo.current = button;
                  setRemoving(contact);
                }}
                removeButtonRef={(button) => {
                  if (button) removeButtons.current.set(contact.phone_e164, button);
                  else removeButtons.current.delete(contact.phone_e164);
                }}
                onButtonFocus={keepTooltipShut}
              />
            ))}
          </ul>
        </>
      )}

      <ContactDialog
        target={editing}
        contacts={contacts}
        ringThrough={ringThrough}
        save={save}
        onClose={() => setEditing(null)}
        onClosed={restoreFocus}
      />

      {removeShown ? (
        <ConfirmModal
          open={removing !== null}
          onClose={() => setRemoving(null)}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreFocus();
          }}
          danger
          title={`Remove ${removeShown.name} from VIP contacts?`}
          description={
            <>
              Your agent will screen calls from{" "}
              <span className="font-code tabular-nums">{formatPhone(removeShown.phone_e164)}</span>{" "}
              like any other caller.
            </>
          }
          confirmText="Remove contact"
          cancelText="Cancel"
          loading={removeBusy}
          onConfirm={() => void remove()}
        />
      ) : null}
    </>
  );
}

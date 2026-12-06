import { Button } from "@fishaudio/design/button";
import { CopyButton } from "@fishaudio/design/copy-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@fishaudio/design/dropdown-menu";
import { EmptyState } from "@fishaudio/design/empty-state";
import { EllipsisVertical, Hash, Trash2 } from "lucide-react";
import { type RefObject, useRef, useState } from "react";

import { SoftTag, StatusPill } from "../../components/status";
import type { PhoneNumber } from "../../lib/api";
import { formatDate, formatPhone } from "../../lib/format";
import { notify } from "../../lib/notify";
import { ReleaseNumberDialog } from "./ReleaseNumberDialog";

/** `active` reads "Active"; anything else the server reports is shown as it is, in sentence case. */
function statusLabel(status: string): string {
  const words = status.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Unknown";
}

function metaLine(number: PhoneNumber): string {
  const parts: string[] = [];
  if (number.area_code) parts.push(`Area ${number.area_code}`);
  const added = formatDate(number.created_at);
  if (added) parts.push(`Added ${added}`);
  return parts.join(" · ");
}

function NumberRow({
  number,
  isDefault,
  onRelease,
  menuButtonRef,
}: {
  number: PhoneNumber;
  isDefault: boolean;
  /** Receives the menu button, so focus can return to it if the release is cancelled. */
  onRelease: (menuButton: HTMLButtonElement | null) => void;
  menuButtonRef: (menuButton: HTMLButtonElement | null) => void;
}) {
  const menuButton = useRef<HTMLButtonElement>(null);
  const releaseChosen = useRef(false);
  const formatted = formatPhone(number.e164);
  const label = number.label?.trim();
  const meta = metaLine(number);

  return (
    <li className="flex items-start gap-2 border-t border-semantic-v2-border-light py-3.5 pl-4 pr-3 first:border-t-0">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="flex shrink-0 items-center gap-1">
            <span className="whitespace-nowrap font-code text-head-4 tabular-nums text-semantic-v2-text-title">
              {formatted}
            </span>
            <CopyButton
              value={number.e164}
              aria-label={`Copy ${number.e164}`}
              onCopy={() => notify.success(`Copied ${number.e164}`)}
              onCopyError={() =>
                notify.error("Your browser blocked the copy. Select the number instead.")
              }
            />
          </span>
          {/* Under the number on a phone; at the end of its line, status last, from `sm` up. */}
          <span className="flex items-center gap-1.5 sm:ml-auto sm:flex-row-reverse">
            <StatusPill tone={number.status === "active" ? "success" : "neutral"}>
              {statusLabel(number.status)}
            </StatusPill>
            {isDefault ? <SoftTag>Default caller ID</SoftTag> : null}
          </span>
        </div>
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          {label ? (
            <span className="truncate font-heading text-sm font-medium leading-5 text-semantic-v2-text-title">
              {label}
            </span>
          ) : null}
          {meta ? (
            <span className="font-description text-xs leading-4 text-semantic-v2-text-description">
              {meta}
            </span>
          ) : null}
        </p>
      </div>
      <div className="flex shrink-0 items-center">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              ref={(button) => {
                menuButton.current = button;
                menuButtonRef(button);
              }}
              variant="ghost"
              size="32"
              iconOnly
              aria-label={`Actions for ${formatted}`}
              className="data-[state=open]:bg-semantic-v2-fill-default"
            >
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            onCloseAutoFocus={(event) => {
              if (!releaseChosen.current) return;
              // An open menu holds on to focus, so the confirmation waits until
              // the menu has closed and then takes focus itself.
              releaseChosen.current = false;
              event.preventDefault();
              onRelease(menuButton.current);
            }}
          >
            <DropdownMenuItem
              destructive
              iconLeft={<Trash2 />}
              onSelect={() => {
                releaseChosen.current = true;
              }}
            >
              Release number
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </li>
  );
}

export function OwnedNumbers({
  numbers,
  focusWhenRowsEnd,
}: {
  numbers: PhoneNumber[];
  /** Where focus goes after a release when no row follows the released one. */
  focusWhenRowsEnd: RefObject<HTMLElement | null>;
}) {
  const [releasing, setReleasing] = useState<PhoneNumber | null>(null);
  const returnFocusTo = useRef<HTMLButtonElement | null>(null);
  const menuButtons = useRef(new Map<string, HTMLButtonElement>());
  const nextRowId = useRef<string | null>(null);

  const defaultNumberId =
    numbers.length === 0
      ? null
      : numbers.reduce((oldest, current) =>
          new Date(current.created_at).getTime() < new Date(oldest.created_at).getTime()
            ? current
            : oldest,
        ).id;

  return (
    <>
      {numbers.length === 0 ? (
        <div className="rounded-fish-xl border border-semantic-v2-border-light">
          <EmptyState
            className="px-6 py-10"
            classNames={{ title: "text-head-5", copy: "max-w-[320px]" }}
            illustration={
              <span className="flex size-10 items-center justify-center rounded-full bg-semantic-v2-fill-weak">
                <Hash aria-hidden="true" className="size-[18px]" />
              </span>
            }
            title="No numbers yet"
            description="Search below to give your line a US phone number."
          />
        </div>
      ) : (
        <ul
          aria-label="Your numbers"
          className="rounded-fish-xl border border-semantic-v2-border-light"
        >
          {numbers.map((number, index) => (
            <NumberRow
              key={number.id}
              number={number}
              isDefault={number.id === defaultNumberId}
              onRelease={(menuButton) => {
                returnFocusTo.current = menuButton;
                nextRowId.current = numbers.at(index + 1)?.id ?? null;
                setReleasing(number);
              }}
              menuButtonRef={(menuButton) => {
                if (menuButton) menuButtons.current.set(number.id, menuButton);
                else menuButtons.current.delete(number.id);
              }}
            />
          ))}
        </ul>
      )}
      <ReleaseNumberDialog
        number={releasing}
        onClose={() => setReleasing(null)}
        onClosed={() => {
          const opener = returnFocusTo.current;
          const nextId = nextRowId.current;
          returnFocusTo.current = null;
          nextRowId.current = null;
          if (opener?.isConnected) {
            opener.focus();
            return;
          }
          // After a release the row is gone: go on to the row that followed it, else past the list.
          const next = nextId ? menuButtons.current.get(nextId) : undefined;
          (next ?? focusWhenRowsEnd.current)?.focus();
        }}
      />
    </>
  );
}

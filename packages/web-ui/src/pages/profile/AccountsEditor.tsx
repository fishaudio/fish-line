import { Button } from "@fishaudio/design/button";
import { Input } from "@fishaudio/design/input";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import {
  accountKey,
  normalizeAccountName,
  type AccountPart,
  type AccountRow,
  type FieldKey,
} from "./profile-form";

type FocusTarget = { kind: "name"; id: string } | { kind: "remove"; index: number };

const columnLabel = "font-body text-body-xs text-semantic-v2-text-title";
const errorText = "font-description text-xs leading-4 text-semantic-v2-status-danger-foreground";
const valueCell =
  "contents sm:col-start-2 sm:row-start-1 sm:flex sm:min-w-0 sm:items-start sm:gap-2";

/**
 * An editable list of name and value pairs. Names are identifiers the agent
 * looks a number up by, so they are normalised while the user types.
 */
export function AccountsEditor({
  rows,
  onChange,
  errorFor,
  onTouch,
  register,
}: {
  rows: readonly AccountRow[];
  onChange: (rows: AccountRow[]) => void;
  errorFor: (key: FieldKey) => string | null;
  onTouch: (key: FieldKey) => void;
  /** Hands each input to the form, which focuses the first invalid field on save. */
  register: (key: FieldKey) => (node: HTMLElement | null) => void;
}) {
  const baseId = useId();
  const created = useRef(0);
  const nameInputs = useRef(new Map<string, HTMLInputElement>());
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const addButton = useRef<HTMLButtonElement>(null);
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);

  // Focus moves after the list has re-rendered: to a new row's name, or to a
  // neighbour of a removed row so keyboard users keep their place.
  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget.kind === "name") {
      nameInputs.current.get(focusTarget.id)?.focus();
    } else {
      const neighbour = rows[Math.min(focusTarget.index, rows.length - 1)];
      const button = neighbour ? removeButtons.current.get(neighbour.id) : null;
      (button ?? addButton.current)?.focus();
    }
    setFocusTarget(null);
  }, [focusTarget, rows]);

  const update = (id: string, part: AccountPart, value: string) => {
    onChange(rows.map((row) => (row.id === id ? { ...row, [part]: value } : row)));
  };

  const add = () => {
    const blank = rows.find((row) => !row.name && !row.value);
    if (blank) {
      setFocusTarget({ kind: "name", id: blank.id });
      return;
    }
    created.current += 1;
    const id = `new:${created.current}`;
    onChange([...rows, { id, name: "", value: "" }]);
    setFocusTarget({ kind: "name", id });
  };

  const remove = (index: number) => {
    onChange(rows.filter((_, position) => position !== index));
    setFocusTarget({ kind: "remove", index });
  };

  return (
    <>
      {rows.length > 0 ? (
        <div className="flex flex-col gap-1">
          <div aria-hidden="true" className="hidden grid-cols-2 gap-4 sm:grid">
            <span className={columnLabel}>Name</span>
            <span className={columnLabel}>Number or ID</span>
          </div>
          <ul className="flex flex-col gap-4 sm:gap-2">
            {rows.map((row, index) => {
              const nameKey = accountKey(row.id, "name");
              const valueKey = accountKey(row.id, "value");
              const nameError = errorFor(nameKey);
              const valueError = errorFor(valueKey);
              const nameErrorId = `${baseId}-${row.id}-name-error`;
              const valueErrorId = `${baseId}-${row.id}-value-error`;
              const registerName = register(nameKey);
              return (
                <li key={row.id}>
                  <div
                    role="group"
                    aria-label={row.name ? `Account ${row.name}` : "New account"}
                    // Narrow screens stack the pair with one remove button beside it;
                    // from `sm` the row follows the two-column grid of the other sections.
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-2 sm:gap-4"
                  >
                    <div className="col-start-1 row-start-1 flex min-w-0 flex-col gap-1">
                      <Input
                        ref={(node) => {
                          if (node) nameInputs.current.set(row.id, node);
                          else nameInputs.current.delete(row.id);
                          registerName(node);
                        }}
                        aria-label="Account name"
                        aria-describedby={nameError ? nameErrorId : undefined}
                        invalid={Boolean(nameError)}
                        value={row.name}
                        onChange={(event) =>
                          update(row.id, "name", normalizeAccountName(event.target.value))
                        }
                        onBlur={() => onTouch(nameKey)}
                        placeholder="account_name"
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        classNames={{ input: "font-code" }}
                      />
                      {nameError ? (
                        <p id={nameErrorId} role="alert" className={errorText}>
                          {nameError}
                        </p>
                      ) : null}
                    </div>
                    <div className={valueCell}>
                      <div className="col-start-1 row-start-2 flex min-w-0 flex-1 flex-col gap-1">
                        <Input
                          ref={register(valueKey)}
                          aria-label={row.name ? `Number or ID for ${row.name}` : "Number or ID"}
                          aria-describedby={valueError ? valueErrorId : undefined}
                          invalid={Boolean(valueError)}
                          value={row.value}
                          onChange={(event) => update(row.id, "value", event.target.value)}
                          onBlur={() => onTouch(valueKey)}
                          placeholder="Number or ID"
                          autoComplete="off"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          classNames={{ input: "font-code tabular-nums" }}
                        />
                        {valueError ? (
                          <p id={valueErrorId} role="alert" className={errorText}>
                            {valueError}
                          </p>
                        ) : null}
                      </div>
                      <Button
                        ref={(node) => {
                          if (node) removeButtons.current.set(row.id, node);
                          else removeButtons.current.delete(row.id);
                        }}
                        variant="ghost"
                        iconOnly
                        className="col-start-2 row-span-2 row-start-1 self-center sm:self-start"
                        aria-label={row.name ? `Remove ${row.name}` : "Remove account"}
                        onClick={() => remove(index)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="font-description text-sm leading-5 text-semantic-v2-text-description">
          No accounts saved yet.
        </p>
      )}
      <Button
        ref={addButton}
        variant="outline"
        iconLeft={<Plus />}
        className="self-start"
        onClick={add}
      >
        Add account
      </Button>
    </>
  );
}

import { Alert, AlertDescription } from "@fishaudio/design/alert";
import { Button } from "@fishaudio/design/button";
import { Chip } from "@fishaudio/design/chip";
import { Input } from "@fishaudio/design/input";
import { Skeleton } from "@fishaudio/design/skeleton";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { type FormEvent, type RefObject, useRef, useState } from "react";

import { Field } from "../../components/field";
import { searchAvailableNumbers, type AvailablePhoneNumber } from "../../lib/api";
import { errorMessage, formatPhone } from "../../lib/format";
import { queryKeys } from "../../lib/queries";
import { GetNumberDialog } from "./GetNumberDialog";

const QUICK_PICKS = [
  { code: "415", city: "San Francisco" },
  { code: "212", city: "New York" },
  { code: "305", city: "Miami" },
  { code: "512", city: "Austin" },
  { code: "206", city: "Seattle" },
] as const;

interface SearchTerms {
  areaCode: string;
  contains: string;
}

const searchKey = (terms: SearchTerms | null) =>
  ["numbers-available", terms?.areaCode ?? "", terms?.contains ?? ""] as const;

function placeOf(number: AvailablePhoneNumber): string {
  return [number.locality, number.region].filter(Boolean).join(", ");
}

const listClass = "rounded-fish-xl border border-semantic-v2-border-light";
const rowClass =
  "flex min-h-14 items-center gap-3 border-t border-semantic-v2-border-light px-4 py-2.5 first:border-t-0";
const quietLine = "font-description text-sm leading-5 text-semantic-v2-text-description";

function ResultSkeleton() {
  return (
    <ul aria-hidden="true" className={listClass}>
      {[148, 132, 148, 140].map((width, index) => (
        <li key={index} className={rowClass}>
          <Skeleton width={width} height={16} />
          <Skeleton width={96} height={12} rounded="4" className="max-sm:hidden" />
          <Skeleton width={96} height={32} rounded="full" className="ml-auto" />
        </li>
      ))}
    </ul>
  );
}

export function NumberSearch({
  areaCodeRef,
}: {
  /** The "Area code" field, where focus goes when the list has nothing left to hold it. */
  areaCodeRef: RefObject<HTMLInputElement | null>;
}) {
  const queryClient = useQueryClient();
  const [areaCode, setAreaCode] = useState("");
  const [contains, setContains] = useState("");
  const [areaError, setAreaError] = useState<string | null>(null);
  const [terms, setTerms] = useState<SearchTerms | null>(null);
  const [choosing, setChoosing] = useState<AvailablePhoneNumber | null>(null);
  const getButtons = useRef(new Map<string, HTMLButtonElement>());
  // The pressed "Get number" button and the rows around it: the next one, then the previous one.
  const returnFocus = useRef<{ opener: HTMLElement; neighbours: string[] } | null>(null);

  const search = useQuery({
    queryKey: searchKey(terms),
    queryFn: () => searchAvailableNumbers(terms?.areaCode, "US", terms?.contains || undefined),
    enabled: terms !== null,
    retry: false,
    staleTime: 30_000,
  });

  const run = (next: SearchTerms) => {
    const same = terms?.areaCode === next.areaCode && terms.contains === next.contains;
    setTerms(next);
    // Asking again for the same search should still check for fresh numbers.
    if (same) void search.refetch();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{3}$/.test(areaCode)) {
      setAreaError("Area codes have three digits.");
      return;
    }
    run({ areaCode, contains });
  };

  const pick = (code: string) => {
    setAreaCode(code);
    setAreaError(null);
    run({ areaCode: code, contains });
  };

  // Servers that do not know the "contains" parameter return the whole area code,
  // so the pattern is applied here as well.
  const pattern = terms?.contains ?? "";
  const results = (search.data ?? []).filter(
    (number) => !pattern || number.e164.replace(/^\+1/, "").includes(pattern),
  );
  const loading = terms !== null && search.isPending;
  const offered = search.data?.length ?? 0;

  // The dialog opens from state, so nothing hands focus back when it closes.
  const restoreFocus = () => {
    const target = returnFocus.current;
    returnFocus.current = null;
    if (!target) return;
    if (target.opener.isConnected) {
      target.opener.focus();
      return;
    }
    // The number was added and its row is gone: stay in the list, else go back to the search.
    const neighbour = target.neighbours.map((e164) => getButtons.current.get(e164)).find(Boolean);
    (neighbour ?? areaCodeRef.current)?.focus();
  };

  return (
    <>
      <div className="flex flex-col gap-3">
        <form
          noValidate
          onSubmit={handleSubmit}
          className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-x-3 gap-y-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto]"
        >
          <Field label="Area code" error={areaError} className="[&_[role=alert]]:whitespace-nowrap">
            {({ id, describedBy, invalid }) => (
              <Input
                ref={areaCodeRef}
                id={id}
                aria-describedby={describedBy}
                invalid={invalid}
                inputMode="numeric"
                autoComplete="off"
                maxLength={3}
                placeholder="415"
                value={areaCode}
                classNames={{ input: "font-code tabular-nums" }}
                onChange={(event) => {
                  setAreaCode(event.target.value.replace(/\D/g, "").slice(0, 3));
                  setAreaError(null);
                }}
              />
            )}
          </Field>
          <Field label="Contains" optional>
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                inputMode="numeric"
                autoComplete="off"
                maxLength={7}
                placeholder="2020"
                value={contains}
                classNames={{ input: "font-code tabular-nums" }}
                onChange={(event) => setContains(event.target.value.replace(/\D/g, "").slice(0, 7))}
              />
            )}
          </Field>
          <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
            {/* Stands in for a label so the button sits on the same line as the inputs. */}
            <span aria-hidden="true" className="h-5 max-sm:hidden" />
            <Button type="submit" iconLeft={<Search />} loading={terms !== null && search.isFetching}>
              Search
            </Button>
          </div>
        </form>
        <div role="group" aria-label="Popular area codes" className="flex flex-wrap gap-1.5">
          {QUICK_PICKS.map(({ code, city }) => {
            const current = terms?.areaCode === code;
            return (
              <Chip
                key={code}
                size="24"
                icon={null}
                selected={current}
                aria-current={current ? "true" : undefined}
                onClick={() => pick(code)}
              >
                <span className="font-code tabular-nums">{code}</span> {city}
              </Chip>
            );
          })}
        </div>
      </div>

      <div aria-live="polite" aria-busy={loading} className="flex flex-col gap-2">
        {terms === null ? (
          <p className={quietLine}>Pick an area code to see the numbers you can get right now.</p>
        ) : loading ? (
          <ResultSkeleton />
        ) : search.isError ? (
          <Alert variant="error" icon>
            <AlertDescription className="gap-1">
              <p>{errorMessage(search.error, "Numbers could not be loaded. Try again.")}</p>
              <Button variant="ghost" size="32" className="-ml-2" onClick={() => void search.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : results.length === 0 ? (
          <p className={quietLine}>
            {terms.contains && offered > 0 ? (
              // Only the numbers the server offered were checked, so the line claims no more.
              <>
                None of the numbers on offer in{" "}
                <span className="font-code tabular-nums">{terms.areaCode}</span> right now
                contain <span className="font-code tabular-nums">{terms.contains}</span>. Try a
                shorter pattern or a nearby area code.
              </>
            ) : terms.contains ? (
              <>
                No numbers in <span className="font-code tabular-nums">{terms.areaCode}</span>{" "}
                contain <span className="font-code tabular-nums">{terms.contains}</span>. Try a
                shorter pattern or a nearby area code.
              </>
            ) : (
              <>
                No numbers available in{" "}
                <span className="font-code tabular-nums">{terms.areaCode}</span>. Try a nearby area
                code.
              </>
            )}
          </p>
        ) : (
          <>
            <p className="font-description text-xs leading-4 text-semantic-v2-text-description">
              <span className="font-code tabular-nums">{results.length}</span>{" "}
              {results.length === 1 ? "number" : "numbers"} available in{" "}
              <span className="font-code tabular-nums">{terms.areaCode}</span>
              {terms.contains ? (
                <>
                  {" "}
                  containing <span className="font-code tabular-nums">{terms.contains}</span>
                </>
              ) : null}
            </p>
            <ul aria-label="Available numbers" className={listClass}>
              {results.map((number, index) => {
                const formatted = formatPhone(number.e164);
                const place = placeOf(number);
                return (
                  <li key={number.e164} className={rowClass}>
                    <div className="flex min-w-0 flex-1 flex-col gap-x-3 sm:flex-row sm:items-baseline">
                      <span className="font-code text-sm leading-5 tabular-nums text-semantic-v2-text-title">
                        {formatted}
                      </span>
                      {place ? (
                        <span className="truncate font-description text-xs leading-4 text-semantic-v2-text-description">
                          {place}
                        </span>
                      ) : null}
                    </div>
                    <Button
                      ref={(button) => {
                        if (button) getButtons.current.set(number.e164, button);
                        else getButtons.current.delete(number.e164);
                      }}
                      variant="outline"
                      size="32"
                      aria-label={`Get number ${formatted}`}
                      onClick={(event) => {
                        returnFocus.current = {
                          opener: event.currentTarget,
                          neighbours: [
                            ...results.slice(index + 1, index + 2),
                            ...results.slice(Math.max(index - 1, 0), index),
                          ].map((item) => item.e164),
                        };
                        setChoosing(number);
                      }}
                    >
                      Get number
                    </Button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      <GetNumberDialog
        number={choosing}
        onClose={() => setChoosing(null)}
        onClosed={restoreFocus}
        onAdded={(e164) => {
          queryClient.setQueryData<AvailablePhoneNumber[]>(searchKey(terms), (current) =>
            current?.filter((item) => item.e164 !== e164),
          );
          void queryClient.invalidateQueries({ queryKey: queryKeys.me });
        }}
      />
    </>
  );
}

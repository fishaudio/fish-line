import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Command as CommandPrimitive } from "cmdk";
import { Check, ChevronDown, Search } from "lucide-react";
import * as React from "react";

import { responsiveAttr, type SlotClasses } from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useForcedLightTheme,
  useSizeValue,
} from "../system/theme";
import {
  searchableSelectRecipe,
  type SearchableSelectShape,
  type SearchableSelectSize,
  type SearchableSelectSlot,
  type SearchableSelectVariant,
} from "./searchable-select.recipe";

export type {
  SearchableSelectShape,
  SearchableSelectSize,
  SearchableSelectSlot,
  SearchableSelectVariant,
};

export interface SearchableSelectItem {
  value: string;
  label: string;
  /** Extra search terms (ids, aliases, other-language names). */
  keywords?: readonly string[];
  /** A second line under the label; not searched. */
  description?: string;
  disabled?: boolean;
  /** Items sharing a group render under that heading, in first-seen order. */
  group?: string;
}

type TriggerPassthrough = Omit<
  React.ComponentPropsWithoutRef<"button">,
  | "value"
  | "defaultValue"
  | "onChange"
  | "children"
  | "type"
  | "disabled"
  | "className"
  | "name"
>;

export interface SearchableSelectProps extends TriggerPassthrough {
  /** `null`, `undefined` and `""` show the placeholder; `""` selects an
   *  item whose value is `""` when there is one. */
  value: string | null | undefined;
  onValueChange: (value: string) => void;
  items: readonly SearchableSelectItem[];
  /** Trigger text while nothing is selected. */
  placeholder?: React.ReactNode;
  /** Search box placeholder; the theme supplies the localized default ("Search"). */
  searchPlaceholder?: string;
  /** Empty-state copy; the theme supplies the localized default ("No matches"). */
  emptyText?: React.ReactNode;
  /** Listbox name when no label names the field; the theme supplies the localized default ("Options"). */
  optionsLabel?: string;
  disabled?: boolean;
  /** Named size or the design's trigger height in px, a breakpoint map or a theme size preset. */
  size?: FishSize<SearchableSelectSize>;
  /** Unified corner geometry: `pill` (`rounded-full`, default) or `rounded` (`8px` at 24/32, `12px` at 36/40/48). */
  shape?: SearchableSelectShape;
  /** Unified trigger surface: `default` (bordered) or `borderless`. */
  variant?: SearchableSelectVariant;
  /** Same as `aria-invalid`: the Select trigger's danger styling. */
  invalid?: boolean;
  /** Figma `Full radius` alias for `shape`: full radius (default) or the 8px / 12px field radius. */
  pill?: boolean;
  /** Figma `Borderless` alias for `variant="borderless"`: no border or surface at rest; `fill/weak` on hover, focus and open. */
  borderless?: boolean;
  /** Alias for `invalid`: the Select trigger's danger styling. */
  error?: boolean;
  /** Trigger layout classes. */
  className?: string;
  /** Per-slot layout classes; `content` takes the panel's layer or width. */
  classNames?: SlotClasses<SearchableSelectSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SearchableSelectSlot>;
  /** @deprecated Use `classNames={{ content }}`. */
  contentClassName?: string;
  /** `"auto"` (default) shows the search box from 8 items up. */
  searchable?: boolean | "auto";
  /** The closed trigger's rendering of the selected item. */
  renderValue?: (item: SearchableSelectItem) => React.ReactNode;
  /** Submits the value with a surrounding `<form>` (hidden input). */
  name?: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Binds the trigger to a mascot catalog entry; otherwise it is ignored. */
  "data-mascot-anchor"?: string;
}

export interface SearchableSelectThemeConfig {
  /** The copy defaults are where an app registers its locale strings. */
  defaultProps?: Pick<
    SearchableSelectProps,
    | "size"
    | "shape"
    | "variant"
    | "pill"
    | "borderless"
    | "searchable"
    | "searchPlaceholder"
    | "emptyText"
    | "optionsLabel"
  >;
  classNames?: SlotClasses<SearchableSelectSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    SearchableSelect?: SearchableSelectThemeConfig;
  }
}

const SIZES = Object.keys(searchableSelectRecipe.config.variants!.size);

type RecipeProps = Parameters<typeof searchableSelectRecipe>[0];

/** Theme classNames, caller classNames, then `className` on the part's own slot. */
function useSearchableSelectClasses(
  props: RecipeProps = {},
  classNames?: SlotClasses<SearchableSelectSlot>,
  override?: SlotClasses<SearchableSelectSlot>,
  own?: { slot: SearchableSelectSlot; className?: string },
) {
  const config = useComponentConfig("SearchableSelect");
  const merged: SlotClasses<SearchableSelectSlot> = { ...config.classNames };
  const layers: Array<[SearchableSelectSlot, string | undefined]> = [
    ...(Object.entries(classNames ?? {}) as Array<
      [SearchableSelectSlot, string | undefined]
    >),
  ];
  if (own) layers.push([own.slot, own.className]);
  for (const [slot, value] of layers) {
    if (value) merged[slot] = [merged[slot], value].filter(Boolean).join(" ");
  }
  return searchableSelectRecipe(props, { classNames: merged, override });
}

/** From this many items up, `searchable="auto"` shows the search box. */
export const SEARCHABLE_SELECT_SEARCH_THRESHOLD = 8;

// Radix Select opens on these too; tests drive it with keyDown Enter.
const OPEN_KEYS = new Set(["Enter", " ", "ArrowDown", "ArrowUp"]);

// Radix Select forgets typed-ahead text after a second without a key.
const TYPEAHEAD_RESET_MS = 1000;

/** A printable key with no command modifier (Shift is fine). */
function isTypeaheadKey(event: React.KeyboardEvent): boolean {
  return (
    event.key.length === 1 &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !event.nativeEvent.isComposing
  );
}

// Case-, width- and accent-insensitive (NFKC folds full-width Latin, the
// stripped range is Latin/Greek/Cyrillic combining accents only, so kana
// voicing marks and Hangul stay intact).
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .normalize("NFKC")
    .toLowerCase();
}

/** 0: a field starts with the query; 1: a field contains it; 2: every
 *  whitespace-separated term is in some field; null: no match. */
export function searchableSelectMatchRank(
  item: Pick<SearchableSelectItem, "value" | "label" | "keywords">,
  query: string,
): number | null {
  const needle = fold(query.trim());
  if (!needle) return 0;
  const fields = [item.label, ...(item.keywords ?? []), item.value].map(fold);
  if (fields.some((field) => field.startsWith(needle))) return 0;
  if (fields.some((field) => field.includes(needle))) return 1;
  const terms = needle.split(/\s+/).filter(Boolean);
  if (
    terms.length > 1 &&
    terms.every((term) => fields.some((field) => field.includes(term)))
  ) {
    return 2;
  }
  return null;
}

type Row = { item: SearchableSelectItem; index: number };
type Section = { group: string | undefined; rows: Row[] };

function sections(
  items: readonly SearchableSelectItem[],
  query: string,
): Section[] {
  const byGroup = new Map<string | undefined, (Row & { rank: number })[]>();
  items.forEach((item, index) => {
    const rank = searchableSelectMatchRank(item, query);
    if (rank === null) return;
    const rows = byGroup.get(item.group) ?? [];
    rows.push({ item, index, rank });
    byGroup.set(item.group, rows);
  });
  // Array#sort is stable: equal ranks keep the caller's order.
  return [...byGroup].map(([group, rows]) => ({
    group,
    rows: rows.sort((a, b) => a.rank - b.rank),
  }));
}

// cmdk keys items by a trimmed string and treats "" as "none"; an index key
// survives any caller value ("", spaces, ids that differ only by padding).
const OPTION_KEY_PREFIX = "option-";
const optionKey = (index: number) => `${OPTION_KEY_PREFIX}${index}`;
const indexOfOptionKey = (key: string | null | undefined) =>
  key?.startsWith(OPTION_KEY_PREFIX)
    ? Number(key.slice(OPTION_KEY_PREFIX.length))
    : -1;

const ACTIVE_ITEM = '[cmdk-item][aria-selected="true"]';

/** Radix Select's typeahead: a repeated letter steps through the options
 *  starting with it; longer text finds the first option, from the
 *  highlighted one on, whose label starts with it. */
function nextTypeaheadMatch(
  rows: readonly Row[],
  typed: string,
  currentIndex: number,
): Row | undefined {
  const needle = fold(typed);
  const chars = Array.from(needle);
  const search =
    chars.length > 1 && chars.every((char) => char === chars[0])
      ? chars[0]
      : needle;
  const start = Math.max(
    rows.findIndex((row) => row.index === currentIndex),
    0,
  );
  let ordered = [...rows.slice(start), ...rows.slice(0, start)];
  if (Array.from(search).length === 1) {
    ordered = ordered.filter((row) => row.index !== currentIndex);
  }
  return ordered.find((row) => fold(row.item.label).startsWith(search));
}

// Text of a labelling element, without the trigger itself (a wrapping
// <label> also contains the current value) or aria-hidden decoration.
function labelText(node: Node, trigger: Node, root = true): string {
  if (node === trigger) return "";
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (
    !root &&
    node instanceof HTMLElement &&
    (node.hidden || node.getAttribute("aria-hidden") === "true")
  ) {
    return "";
  }
  return Array.from(node.childNodes, (child) =>
    labelText(child, trigger, false),
  ).join("");
}

/** The field the trigger edits, for the open popup (the trigger itself is
 *  aria-hidden while the modal popover is open). */
function fieldNameOf(
  trigger: HTMLButtonElement | null,
  ariaLabel: string | undefined,
  ariaLabelledBy: string | undefined,
): string | undefined {
  if (ariaLabel?.trim()) return ariaLabel.trim();
  if (!trigger) return undefined;
  const labelledBy = (ariaLabelledBy ?? "")
    .split(/\s+/)
    .map((id) => (id ? trigger.ownerDocument.getElementById(id) : null))
    .filter((node): node is HTMLElement => node !== null);
  const labels =
    labelledBy.length > 0 ? labelledBy : Array.from(trigger.labels ?? []);
  const text = labels
    .map((label) => labelText(label, trigger))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return text || trigger.title.trim() || undefined;
}

/** The key that opened the panel from the trigger, and when. */
type OpenedWith = { key: string; at: number };

// --- cmdk parts --------------------------------------------------------------

interface PartProps {
  /** Per-slot layout classes. `className` targets the part's own slot. */
  classNames?: SlotClasses<SearchableSelectSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SearchableSelectSlot>;
}

/** The cmdk root: a transparent column; the Popover or SearchableSelectContent around it paints the shell. */
const Command = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive> & PartProps
>(function Command({ className, classNames, override, ...props }, ref) {
  const classes = useSearchableSelectClasses({}, classNames, override, {
    slot: "command",
    className,
  });
  return (
    <CommandPrimitive
      ref={ref}
      data-slot="command"
      className={classes.command}
      {...props}
    />
  );
});

/** The Figma `Show Search` row: search icon and input over a 1px divider. `className` targets the input. */
const CommandInput = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive.Input>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Input> & PartProps
>(function CommandInput({ className, classNames, override, ...props }, ref) {
  const classes = useSearchableSelectClasses({}, classNames, override, {
    slot: "searchInput",
    className,
  });
  return (
    <div data-slot="search" cmdk-input-wrapper="" className={classes.search}>
      <Search
        aria-hidden
        data-slot="search-icon"
        className={classes.searchIcon}
      />
      <CommandPrimitive.Input
        ref={ref}
        data-slot="search-input"
        className={classes.searchInput}
        {...props}
      />
    </div>
  );
});

/** The Figma `menu item` slot: a scrolling, 4px-padded viewport whose `list` column spaces children 2px apart. */
const CommandList = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.List> & PartProps
>(function CommandList(
  { className, classNames, override, children, ...props },
  ref,
) {
  const classes = useSearchableSelectClasses({}, classNames, override, {
    slot: "viewport",
    className,
  });
  return (
    <CommandPrimitive.List
      ref={ref}
      data-slot="viewport"
      className={classes.viewport}
      {...props}
    >
      <div data-slot="list" className={classes.list}>
        {children}
      </div>
    </CommandPrimitive.List>
  );
});

const CommandEmpty = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive.Empty>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Empty> & PartProps
>(function CommandEmpty({ className, classNames, override, ...props }, ref) {
  const classes = useSearchableSelectClasses({}, classNames, override, {
    slot: "empty",
    className,
  });
  return (
    <CommandPrimitive.Empty
      ref={ref}
      data-slot="empty"
      className={classes.empty}
      {...props}
    />
  );
});

/** A group whose `heading` renders as the Figma GroupTitle (`groupLabel` slot). */
const CommandGroup = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive.Group>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Group> & PartProps
>(function CommandGroup(
  { className, classNames, override, heading, ...props },
  ref,
) {
  const classes = useSearchableSelectClasses({}, classNames, override, {
    slot: "group",
    className,
  });
  return (
    <CommandPrimitive.Group
      ref={ref}
      data-slot="group"
      className={classes.group}
      heading={
        heading == null ? undefined : (
          <span data-slot="group-label" className={classes.groupLabel}>
            {heading}
          </span>
        )
      }
      {...props}
    />
  );
});

export interface CommandItemProps
  extends
    React.ComponentPropsWithoutRef<typeof CommandPrimitive.Item>,
    PartProps {
  /** Figma `Selected`: the row holds the current value. A boolean renders the 20px indicator slot (`slotWrap Right`) with the check when true. */
  checked?: boolean;
}

/** A `.Select Menu / Item` row: cmdk `data-selected` is the active row, `data-checked` the value. */
const CommandItem = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive.Item>,
  CommandItemProps
>(function CommandItem(
  { className, classNames, override, checked, children, ...props },
  ref,
) {
  const classes = useSearchableSelectClasses({}, classNames, override, {
    slot: "item",
    className,
  });
  return (
    <CommandPrimitive.Item
      ref={ref}
      data-slot="item"
      data-checked={checked}
      aria-checked={checked}
      className={classes.item}
      {...props}
    >
      {children}
      {checked !== undefined ? (
        <span data-slot="indicator" className={classes.indicator}>
          {checked ? (
            <Check aria-hidden data-slot="check" className={classes.check} />
          ) : null}
        </span>
      ) : null}
    </CommandPrimitive.Item>
  );
});

/** The Figma Divider: a 1px `border/border-light` line with 8px inset and 2px margins. */
const CommandSeparator = React.forwardRef<
  React.ComponentRef<typeof CommandPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Separator> & PartProps
>(function CommandSeparator(
  { className, classNames, override, ...props },
  ref,
) {
  const classes = useSearchableSelectClasses({}, classNames, override, {
    slot: "separator",
    className,
  });
  return (
    <CommandPrimitive.Separator
      ref={ref}
      data-slot="separator"
      className={classes.separator}
      {...props}
    />
  );
});

// --- panel shell -------------------------------------------------------------

export interface SearchableSelectContentProps
  extends
    React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>,
    PartProps {
  container?: React.ComponentProps<typeof PopoverPrimitive.Portal>["container"];
}

/**
 * The `Dropdown Select` shell inside a Radix Popover: surface, inside
 * stroke, radius, elevation, layer, width clamps and motion. SearchableSelect
 * renders it; a composition with its own value model (a language picker)
 * composes it with the cmdk parts.
 */
const SearchableSelectContent = React.forwardRef<
  React.ComponentRef<typeof PopoverPrimitive.Content>,
  SearchableSelectContentProps
>(function SearchableSelectContent(props, ref) {
  const {
    className,
    classNames,
    override,
    container,
    align = "start",
    sideOffset = 4,
    collisionPadding = 8,
    onWheel,
    onTouchMove,
    ...rest
  } = props;
  const classes = useSearchableSelectClasses({}, classNames, override, {
    slot: "content",
    className,
  });
  return (
    <PopoverPrimitive.Portal container={container}>
      <PopoverPrimitive.Content
        ref={ref}
        data-semantic-v2-force-light={useForcedLightTheme()}
        data-fish-component="SearchableSelect"
        data-slot="content"
        align={align}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        // A modal Dialog cancels wheel and touch scrolling outside itself at
        // the document; the portaled panel is outside it. Keeping the events
        // here lets the list scroll.
        onWheel={(event) => {
          onWheel?.(event);
          event.stopPropagation();
        }}
        onTouchMove={(event) => {
          onTouchMove?.(event);
          event.stopPropagation();
        }}
        className={classes.content}
        {...rest}
      />
    </PopoverPrimitive.Portal>
  );
});

// --- SearchableSelect --------------------------------------------------------

const SearchableSelect = React.forwardRef<
  HTMLButtonElement,
  SearchableSelectProps
>(function SearchableSelect(props, ref) {
  const config = useComponentConfig("SearchableSelect");
  const {
    value,
    onValueChange,
    items,
    placeholder,
    searchPlaceholder = config.defaultProps?.searchPlaceholder ?? "Search",
    emptyText = config.defaultProps?.emptyText ?? "No matches",
    optionsLabel = config.defaultProps?.optionsLabel ?? "Options",
    disabled = false,
    size: sizeProp,
    shape: shapeProp,
    variant: variantProp,
    pill: pillProp,
    borderless: borderlessProp,
    invalid: invalidProp,
    error,
    className,
    classNames,
    override,
    contentClassName,
    searchable = config.defaultProps?.searchable ?? "auto",
    renderValue,
    name,
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    "data-mascot-anchor": mascotAnchor,
    onClick,
    onKeyDown,
    ...triggerProps
  } = props;
  const size = useSizeValue(sizeProp, config.defaultProps?.size, "40", SIZES);
  const pill = shapeProp
    ? shapeProp === "pill"
    : pillProp !== undefined
      ? pillProp
      : config.defaultProps?.shape
        ? config.defaultProps.shape === "pill"
        : (config.defaultProps?.pill ?? true);
  const borderless = variantProp
    ? variantProp === "borderless"
    : borderlessProp !== undefined
      ? borderlessProp
      : config.defaultProps?.variant
        ? config.defaultProps.variant === "borderless"
        : (config.defaultProps?.borderless ?? false);
  const resolvedShape: SearchableSelectShape = pill ? "pill" : "rounded";
  const resolvedVariant: SearchableSelectVariant = borderless
    ? "borderless"
    : "default";
  const classes = useSearchableSelectClasses(
    { size, pill, borderless },
    classNames,
    override,
    { slot: "root", className },
  );

  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const requestedOpen = openProp ?? uncontrolledOpen;
  const open = requestedOpen && !disabled;
  const setOpen = (next: boolean) => {
    if (next === open) return;
    if (openProp === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const [openedWith, setOpenedWith] = React.useState<OpenedWith | null>(null);

  // Disabling closes the panel for good: without this the stale open
  // state would reopen it (and steal focus) once the field is enabled.
  const onOpenChangeRef = React.useRef(onOpenChange);
  React.useLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  });
  React.useEffect(() => {
    if (!disabled || !requestedOpen) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to the caller's disabled prop
    if (openProp === undefined) setUncontrolledOpen(false);
    onOpenChangeRef.current?.(false);
  }, [disabled, requestedOpen, openProp]);

  const inputRef = React.useRef<HTMLInputElement>(null);
  const commandRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const setTriggerRef = React.useCallback(
    (node: HTMLButtonElement | null) => {
      triggerRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  // The popup is named after the field: aria-label, aria-labelledby, or
  // the <label for> / wrapping <label> that names the trigger.
  const ariaLabel = triggerProps["aria-label"];
  const ariaLabelledBy = triggerProps["aria-labelledby"];
  const [fieldName, setFieldName] = React.useState<string>();
  React.useLayoutEffect(() => {
    if (!open) return;

    setFieldName(fieldNameOf(triggerRef.current, ariaLabel, ariaLabelledBy));
  }, [open, ariaLabel, ariaLabelledBy]);

  // "" means nothing chosen, unless "" is one of the items (a native
  // <select> shows that option, e.g. "Any" or a clause's blank choice).
  const hasValue =
    value !== null &&
    value !== undefined &&
    (value !== "" || items.some((item) => item.value === ""));
  const selected = hasValue
    ? items.find((item) => item.value === value)
    : undefined;
  const showSearch =
    searchable === "auto"
      ? items.length >= SEARCHABLE_SELECT_SEARCH_THRESHOLD
      : searchable;
  const invalid = invalidProp || error || triggerProps["aria-invalid"];

  return (
    <>
      <PopoverPrimitive.Root open={open} onOpenChange={setOpen} modal>
        <PopoverPrimitive.Trigger
          ref={setTriggerRef}
          role="combobox"
          aria-haspopup="listbox"
          data-fish-component="SearchableSelect"
          data-size={responsiveAttr(size)}
          data-shape={resolvedShape}
          data-variant={resolvedVariant}
          data-pill={pill || undefined}
          data-borderless={borderless || undefined}
          data-placeholder={hasValue ? undefined : ""}
          data-mascot-anchor={mascotAnchor}
          data-mascot={mascotAnchor ? undefined : "ignore"}
          {...triggerProps}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={classes.root}
          onClick={(event) => {
            onClick?.(event);
            // Opening is idempotent: the trigger never toggles the panel
            // shut (outside press / Escape / a choice close it).
            event.preventDefault();
            setOpenedWith(null);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if (event.defaultPrevented) return;
            if (OPEN_KEYS.has(event.key)) {
              event.preventDefault();
              setOpenedWith(null);
              setOpen(true);
            } else if (isTypeaheadKey(event)) {
              // A letter opens the panel and goes on to the search box, or
              // highlights the first option that starts with it.
              event.preventDefault();
              setOpenedWith({ key: event.key, at: Date.now() });
              setOpen(true);
            }
          }}
        >
          {/* Pointer events stay on the <button>: TipTap node views only
              leave a mousedown alone when its target is the button. */}
          <span data-slot="value" className={classes.value}>
            {selected
              ? (renderValue?.(selected) ?? selected.label)
              : hasValue
                ? value
                : placeholder}
          </span>
          <ChevronDown
            data-slot="chevron"
            aria-hidden
            className={classes.chevron}
          />
        </PopoverPrimitive.Trigger>
        <SearchableSelectContent
          // The listbox inside is the popup; no extra dialog landmark.
          role={undefined}
          className={contentClassName}
          classNames={classNames}
          override={override}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            const input = inputRef.current;
            if (input) {
              input.focus({ preventScroll: true });
              // A letter typed on the trigger seeds the search; type on.
              input.setSelectionRange(input.value.length, input.value.length);
              return;
            }
            // Without a search box the listbox takes focus: it is named,
            // points at the highlighted option and owns the arrow keys.
            (
              commandRef.current?.querySelector<HTMLElement>("[cmdk-list]") ??
              commandRef.current
            )?.focus({ preventScroll: true });
          }}
        >
          <SearchableSelectPanel
            items={items}
            value={selected?.value}
            showSearch={showSearch}
            searchPlaceholder={searchPlaceholder}
            emptyText={emptyText}
            optionsLabel={optionsLabel}
            fieldName={fieldName}
            listLabelledBy={ariaLabelledBy}
            openedWith={openedWith}
            inputRef={inputRef}
            commandRef={commandRef}
            classNames={classNames}
            override={override}
            onSelect={(next) => {
              setOpen(false);
              if (next !== value) onValueChange(next);
            }}
          />
        </SearchableSelectContent>
      </PopoverPrimitive.Root>
      {name ? (
        <input type="hidden" name={name} value={hasValue ? value : ""} />
      ) : null}
    </>
  );
});

// The search box lives with the panel: it keeps what was typed while the
// panel animates out and starts empty on the next open.
function SearchableSelectPanel({
  items,
  value,
  showSearch,
  searchPlaceholder,
  emptyText,
  optionsLabel,
  fieldName,
  listLabelledBy,
  openedWith,
  inputRef,
  commandRef,
  classNames,
  override,
  onSelect,
}: {
  items: readonly SearchableSelectItem[];
  value: string | undefined;
  showSearch: boolean;
  searchPlaceholder: string;
  emptyText: React.ReactNode;
  optionsLabel: string;
  fieldName: string | undefined;
  listLabelledBy: string | undefined;
  openedWith: OpenedWith | null;
  inputRef: React.RefObject<HTMLInputElement | null>;
  commandRef: React.RefObject<HTMLDivElement | null>;
  classNames: SlotClasses<SearchableSelectSlot> | undefined;
  override: SlotClasses<SearchableSelectSlot> | undefined;
  onSelect: (value: string) => void;
}) {
  const classes = useSearchableSelectClasses({}, classNames, override);
  const descriptionId = React.useId();
  const selectedIndex = items.findIndex((item) => item.value === value);
  const selectedEnabled = selectedIndex >= 0 && !items[selectedIndex].disabled;
  const [search, setSearch] = React.useState(() =>
    showSearch && openedWith ? openedWith.key : "",
  );
  const query = showSearch ? search : "";
  const visible = React.useMemo(() => sections(items, query), [items, query]);

  // Without a search box, letters jump to an option (typeahead).
  const typeahead = React.useRef(
    openedWith && !showSearch
      ? { typed: openedWith.key, at: openedWith.at }
      : { typed: "", at: 0 },
  );
  const [initialHighlight] = React.useState(() => {
    if (openedWith && !showSearch) {
      const match = nextTypeaheadMatch(
        enabledRows(visible),
        openedWith.key,
        selectedIndex,
      );
      if (match) return optionKey(match.index);
    }
    return selectedIndex >= 0 ? optionKey(selectedIndex) : undefined;
  });

  // cmdk applies a `value` only when it changes, so a highlight we set is
  // passed for one commit and then handed back to cmdk's own state.
  const [pushed, setPushed] = React.useState<string>();
  React.useLayoutEffect(() => {
    if (pushed === undefined) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- releases the one-commit value above
    setPushed(undefined);
  }, [pushed]);

  // cmdk highlights the first row on every query change (in an effect after
  // the input's), so going back to the current value also runs as an effect.
  const hadQuery = React.useRef(search.trim() !== "");
  React.useEffect(() => {
    const hasQuery = search.trim() !== "";
    if (!hasQuery && hadQuery.current && selectedEnabled) {
      setPushed(optionKey(selectedIndex));
    }
    hadQuery.current = hasQuery;
  }, [search, selectedEnabled, selectedIndex]);

  // cmdk works out aria-activedescendant before the options re-render (and
  // not at all for the first highlight), so it can name a stale option.
  // Mirror the highlighted option's id onto the search box and listbox.
  React.useLayoutEffect(() => {
    const root = commandRef.current;
    if (!root) return;
    let lastActive: Element | null = null;
    const sync = () => {
      const active = root.querySelector(ACTIVE_ITEM);
      root.querySelectorAll("[cmdk-input], [cmdk-list]").forEach((node) => {
        if (active?.id) {
          if (node.getAttribute("aria-activedescendant") !== active.id) {
            node.setAttribute("aria-activedescendant", active.id);
          }
        } else if (node.hasAttribute("aria-activedescendant")) {
          node.removeAttribute("aria-activedescendant");
        }
      });
      // Keeps the current value in view on open and after a highlight we set.
      if (active && active !== lastActive) {
        active.scrollIntoView?.({ block: "nearest" });
      }
      lastActive = active;
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-selected", "aria-activedescendant"],
    });
    return () => observer.disconnect();
  }, [commandRef]);

  const activeIndex = () =>
    indexOfOptionKey(
      commandRef.current
        ?.querySelector(ACTIVE_ITEM)
        ?.getAttribute("data-value"),
    );

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // With a search box, typed text goes to the search.
    if (showSearch || event.defaultPrevented || !isTypeaheadKey(event)) return;
    const now = Date.now();
    const state = typeahead.current;
    const typing = state.typed !== "" && now - state.at < TYPEAHEAD_RESET_MS;
    event.preventDefault();
    if (event.key === " " && !typing) {
      // Space picks the highlighted option, as Enter does.
      const index = activeIndex();
      const item = items[index];
      if (item && !item.disabled) onSelect(item.value);
      return;
    }
    state.typed = typing ? state.typed + event.key : event.key;
    state.at = now;
    const match = nextTypeaheadMatch(
      enabledRows(visible),
      state.typed,
      activeIndex(),
    );
    if (match) setPushed(optionKey(match.index));
  };

  const renderRow = ({ item, index }: Row) => (
    <CommandItem
      key={index}
      value={optionKey(index)}
      disabled={item.disabled}
      checked={index === selectedIndex}
      data-option-value={item.value}
      aria-describedby={
        item.description ? `${descriptionId}-${index}` : undefined
      }
      onSelect={() => onSelect(item.value)}
      classNames={classNames}
      override={override}
    >
      <span data-slot="text" className={classes.text}>
        <span data-slot="label" className={classes.label} title={item.label}>
          {item.label}
        </span>
        {item.description ? (
          // Wraps: disabled rows take no pointer events, so a cut-off
          // reason (e.g. a missing permission) could not be revealed.
          <span
            id={`${descriptionId}-${index}`}
            aria-hidden
            data-slot="description"
            className={classes.description}
          >
            {item.description}
          </span>
        ) : null}
      </span>
    </CommandItem>
  );

  return (
    <Command
      ref={commandRef}
      shouldFilter={false}
      // Names the search box (cmdk's hidden <label>): the field, else "Search".
      label={fieldName ?? searchPlaceholder}
      defaultValue={initialHighlight}
      value={pushed}
      onKeyDown={onKeyDown}
      classNames={classNames}
      override={override}
    >
      {showSearch ? (
        <CommandInput
          ref={inputRef}
          value={search}
          onValueChange={setSearch}
          placeholder={searchPlaceholder}
          data-mascot="ignore"
          classNames={classNames}
          override={override}
        />
      ) : null}
      <CommandList
        label={listLabelledBy ? undefined : (fieldName ?? optionsLabel)}
        aria-labelledby={listLabelledBy}
        classNames={classNames}
        override={override}
      >
        {visible.length === 0 ? (
          <div role="presentation" data-slot="empty" className={classes.empty}>
            {emptyText}
          </div>
        ) : (
          visible.map(({ group, rows }) =>
            group === undefined ? (
              <React.Fragment key="ungrouped">
                {rows.map(renderRow)}
              </React.Fragment>
            ) : (
              <CommandGroup
                key={`group:${group}`}
                heading={group}
                classNames={classNames}
                override={override}
              >
                {rows.map(renderRow)}
              </CommandGroup>
            ),
          )
        )}
      </CommandList>
    </Command>
  );
}

/** Enabled rows in display order: what typeahead walks. */
function enabledRows(visible: readonly Section[]): Row[] {
  return visible
    .flatMap(({ rows }) => rows)
    .filter((row) => !row.item.disabled);
}

export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  SearchableSelect,
  SearchableSelectContent,
  searchableSelectRecipe,
};

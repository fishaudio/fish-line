import { Minus, Plus } from "lucide-react";
import * as React from "react";

import {
  responsiveAttr,
  type SlotClasses,
  type SlotValue,
} from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  inputNumberRecipe,
  type InputNumberRecipeVariant,
  type InputNumberShape,
  type InputNumberSize,
  type InputNumberSlot,
} from "./input-number.recipe";

/**
 * Augment this interface to register app-level InputNumber variants:
 *
 * ```ts
 * declare module "@fishaudio/design/input-number" {
 *   interface InputNumberVariantOverrides { toolbar: true }
 * }
 * ```
 */
export interface InputNumberVariantOverrides {}

export type InputNumberVariant =
  | InputNumberRecipeVariant
  | keyof InputNumberVariantOverrides;

export type { InputNumberShape, InputNumberSize, InputNumberSlot };

export interface InputNumberProps extends Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "defaultValue" | "onChange" | "size" | "type"
> {
  /** Controlled numeric value (`null` clears the field). */
  value?: number | null;
  /** Initial value when uncontrolled (`null` starts empty). */
  defaultValue?: number | null;
  /** Called whenever a valid number is committed or stepped, or `null` when cleared. */
  onValueChange?: (value: number | null) => void;
  /** Minimum allowed value; disables decrement at or below this bound and clamps committed edits. */
  min?: number;
  /** Maximum allowed value; disables increment at or above this bound and clamps committed edits. */
  max?: number;
  /** Step increment for stepper buttons and ArrowUp / ArrowDown keys. @default 1 */
  step?: number;
  /** Fixed decimal places applied when stepping and committing values. */
  precision?: number;
  /** Named control size (`"xs".."xl"`) or the design's pixel size (`"24".."48"`), a breakpoint map or a theme preset. @default "40" */
  size?: FishSize<InputNumberSize>;
  /** Corner geometry: `rounded` (the design master's default: 6px at 24px, 8px at 32/36/40px, 12px at 48px) or `pill` (`rounded-full` outer ends). @default "rounded" */
  shape?: InputNumberShape;
  /** Surface variant: `default` (bordered) or `borderless`. @default "default" */
  variant?: InputNumberVariant;
  /** Validation error state; merges into `aria-invalid` and applies danger styling. */
  invalid?: boolean;
  /** Accessible name of the decrement button. @default "Decrease value" */
  decrementLabel?: string;
  /** Accessible name of the increment button. @default "Increase value" */
  incrementLabel?: string;
  /** Per-slot layout class overrides. `className` targets the root frame. */
  classNames?: SlotClasses<InputNumberSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<InputNumberSlot>;
}

export interface InputNumberThemeConfig {
  defaultProps?: Pick<
    InputNumberProps,
    "size" | "shape" | "variant" | "decrementLabel" | "incrementLabel"
  >;
  classNames?: SlotClasses<InputNumberSlot>;
  variants?: Partial<
    Record<keyof InputNumberVariantOverrides, SlotValue<InputNumberSlot>>
  >;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    InputNumber?: InputNumberThemeConfig;
  }
}

const INPUT_NUMBER_SIZES = Object.keys(inputNumberRecipe.config.variants!.size);

function countDecimals(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const text = String(value);
  const expIndex = text.indexOf("e-");
  if (expIndex !== -1) {
    return Number(text.slice(expIndex + 2));
  }
  const dotIndex = text.indexOf(".");
  return dotIndex === -1 ? 0 : text.length - dotIndex - 1;
}

function roundToPrecision(value: number, precision?: number): number {
  if (precision === undefined) return value;
  const clampedPrecision = Math.max(0, Math.min(20, Math.trunc(precision)));
  const factor = 10 ** clampedPrecision;
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function clampNumber(value: number, min?: number, max?: number): number {
  let result = value;
  if (min !== undefined && result < min) result = min;
  if (max !== undefined && result > max) result = max;
  return Object.is(result, -0) ? 0 : result;
}

function formatNumber(value: number | null, precision?: number): string {
  if (value === null || !Number.isFinite(value)) return "";
  if (precision !== undefined) {
    return value.toFixed(Math.max(0, Math.min(20, Math.trunc(precision))));
  }
  return String(value);
}

function parseDraft(raw: string): number | null {
  const trimmed = raw.trim();
  if (
    trimmed === "" ||
    trimmed === "-" ||
    trimmed === "+" ||
    trimmed === "." ||
    trimmed === "-." ||
    trimmed === "+."
  ) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Numeric stepper input with leading decrement and trailing increment controls,
 * keyboard ArrowUp / ArrowDown stepping, min/max clamping, and fixed precision.
 */
const InputNumber = React.forwardRef<HTMLInputElement, InputNumberProps>(
  function InputNumber(props, ref) {
    const config = useComponentConfig("InputNumber");
    const {
      value: valueProp,
      defaultValue = null,
      onValueChange,
      min,
      max,
      step = 1,
      precision,
      size: sizeProp,
      shape = config.defaultProps?.shape ?? "rounded",
      variant = config.defaultProps?.variant ?? "default",
      invalid,
      disabled = false,
      readOnly = false,
      decrementLabel = config.defaultProps?.decrementLabel ?? "Decrease value",
      incrementLabel = config.defaultProps?.incrementLabel ?? "Increase value",
      className,
      classNames,
      override,
      placeholder = "0",
      onFocus,
      onBlur,
      onKeyDown,
      "aria-invalid": ariaInvalid,
      ...rest
    } = props;

    const inputRef = React.useRef<HTMLInputElement>(null);
    React.useImperativeHandle(ref, () => inputRef.current!);

    const isControlled = valueProp !== undefined;
    const [uncontrolledValue, setUncontrolledValue] = React.useState<
      number | null
    >(defaultValue);
    const committedValue = isControlled ? valueProp : uncontrolledValue;

    const [focused, setFocused] = React.useState(false);
    const [draft, setDraft] = React.useState(() =>
      formatNumber(committedValue, precision),
    );

    const emitValue = (next: number | null) => {
      if (!isControlled) setUncontrolledValue(next);
      if (next !== committedValue) {
        onValueChange?.(next);
      }
    };

    const commitText = (raw: string) => {
      const trimmed = raw.trim();
      if (trimmed === "") {
        emitValue(null);
        setDraft("");
        return;
      }
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed)) {
        setDraft(formatNumber(committedValue, precision));
        return;
      }
      const next = roundToPrecision(clampNumber(parsed, min, max), precision);
      emitValue(next);
      setDraft(formatNumber(next, precision));
    };

    const stepBy = (direction: 1 | -1) => {
      if (disabled || readOnly) return;
      const liveValue = focused ? parseDraft(draft) : null;
      const current = liveValue ?? committedValue;
      const safeStep = step > 0 && Number.isFinite(step) ? step : 1;
      let next: number;
      if (current === null) {
        const origin = clampNumber(0, min, max);
        next =
          origin === 0 ? clampNumber(direction * safeStep, min, max) : origin;
      } else {
        const decimals =
          precision ??
          Math.max(countDecimals(current), countDecimals(safeStep));
        const raw = Number((current + direction * safeStep).toFixed(decimals));
        next = clampNumber(raw, min, max);
      }
      const resolved = roundToPrecision(next, precision);
      emitValue(resolved);
      setDraft(formatNumber(resolved, precision));
    };

    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "40",
      INPUT_NUMBER_SIZES,
    );

    const classes = inputNumberRecipe(
      {
        size,
        shape,
        variant: variant as InputNumberRecipeVariant,
      },
      {
        extend: config.variants
          ? {
              variant: config.variants as Record<
                string,
                SlotValue<InputNumberSlot>
              >,
            }
          : undefined,
        classNames: {
          ...config.classNames,
          ...classNames,
          root: [config.classNames?.root, classNames?.root, className]
            .filter(Boolean)
            .join(" "),
        },
        override,
      },
    );

    const resolvedInvalid =
      invalid || ariaInvalid === true || ariaInvalid === "true";
    const atMin =
      min !== undefined && committedValue !== null && committedValue <= min;
    const atMax =
      max !== undefined && committedValue !== null && committedValue >= max;
    const displayValue = focused
      ? draft
      : formatNumber(committedValue, precision);

    return (
      <div
        data-fish-component="InputNumber"
        data-variant={variant}
        data-size={responsiveAttr(size)}
        data-shape={shape}
        data-invalid={resolvedInvalid || undefined}
        data-disabled={disabled || undefined}
        className={classes.root}
      >
        <button
          type="button"
          tabIndex={-1}
          data-slot="decrement"
          aria-label={decrementLabel}
          disabled={disabled || readOnly || atMin}
          className={classes.decrement}
          onPointerDown={(event) => {
            if (event.button === 0) event.preventDefault();
          }}
          onClick={() => stepBy(-1)}
        >
          <Minus
            aria-hidden="true"
            data-slot="decrement-icon"
            className={classes.decrementIcon}
          />
        </button>
        <div data-slot="field" className={classes.field}>
          <input
            {...rest}
            ref={inputRef}
            type="text"
            inputMode="decimal"
            role="spinbutton"
            aria-valuenow={committedValue ?? undefined}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-invalid={invalid || ariaInvalid}
            disabled={disabled}
            readOnly={readOnly}
            placeholder={placeholder}
            value={displayValue}
            data-slot="input"
            className={classes.input}
            onFocus={(event) => {
              setFocused(true);
              setDraft(formatNumber(committedValue, precision));
              onFocus?.(event);
            }}
            onChange={(event) => {
              const nextRaw = event.target.value;
              setDraft(nextRaw);
              if (nextRaw.trim() === "") {
                emitValue(null);
                return;
              }
              const parsed = parseDraft(nextRaw);
              if (parsed === null) return;
              const inBounds =
                (min === undefined || parsed >= min) &&
                (max === undefined || parsed <= max);
              if (inBounds) {
                emitValue(roundToPrecision(parsed, precision));
              }
            }}
            onKeyDown={(event) => {
              onKeyDown?.(event);
              if (event.defaultPrevented) return;
              if (event.key === "ArrowUp") {
                event.preventDefault();
                stepBy(1);
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                stepBy(-1);
              } else if (event.key === "Enter") {
                commitText(draft);
              }
            }}
            onBlur={(event) => {
              setFocused(false);
              commitText(draft);
              onBlur?.(event);
            }}
          />
        </div>
        <button
          type="button"
          tabIndex={-1}
          data-slot="increment"
          aria-label={incrementLabel}
          disabled={disabled || readOnly || atMax}
          className={classes.increment}
          onPointerDown={(event) => {
            if (event.button === 0) event.preventDefault();
          }}
          onClick={() => stepBy(1)}
        >
          <Plus
            aria-hidden="true"
            data-slot="increment-icon"
            className={classes.incrementIcon}
          />
        </button>
      </div>
    );
  },
);

export { InputNumber, inputNumberRecipe };

import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import * as React from "react";
import {
  type DateRange,
  DayPicker,
  type DayPickerProps,
  type Matcher,
} from "react-day-picker";

import { Input } from "../input/input";
import { Popover, PopoverContent, PopoverTrigger } from "../popover/popover";
import {
  SelectButton,
  type SelectButtonProps,
  type SelectShape,
  type SelectVariant,
} from "../select/select";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import { datePickerRecipe, type DatePickerSlot } from "./date-picker.recipe";

export type DatePickerShape = SelectShape;
export type DatePickerVariant = SelectVariant;
export type { DatePickerSlot, DateRange };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

type Overridable = {
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<DatePickerSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<DatePickerSlot>;
};

/** react-day-picker's props (`mode`, `selected`, `onSelect`, `disabled`, `locale`, `numberOfMonths`), with the library's slot classes. */
export type CalendarProps = DistributiveOmit<
  DayPickerProps,
  "className" | "classNames"
> &
  Overridable & { className?: string };

export interface DatePickerThemeConfig {
  defaultProps?: Pick<
    DatePickerProps,
    | "size"
    | "shape"
    | "variant"
    | "pill"
    | "borderless"
    | "placeholder"
    | "locale"
    | "timeLabel"
  >;
  classNames?: SlotClasses<DatePickerSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    DatePicker?: DatePickerThemeConfig;
  }
}

function useDatePickerClasses(
  classNames?: SlotClasses<DatePickerSlot>,
  override?: SlotClasses<DatePickerSlot>,
) {
  const config = useComponentConfig("DatePicker");
  return datePickerRecipe(
    {},
    { classNames: { ...config.classNames, ...classNames }, override },
  );
}

function Calendar(props: CalendarProps) {
  const {
    className,
    classNames,
    override,
    showOutsideDays = true,
    ...rest
  } = props;
  const classes = useDatePickerClasses(classNames, override);
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      {...(rest as DayPickerProps)}
      data-fish-component="Calendar"
      className={[classes.root, className].filter(Boolean).join(" ")}
      classNames={{
        months: classes.months,
        month: classes.month,
        month_caption: classes.caption,
        caption_label: classes.captionLabel,
        nav: classes.nav,
        button_previous: classes.navButton,
        button_next: classes.navButton,
        month_grid: classes.grid,
        weekdays: classes.weekdays,
        weekday: classes.weekday,
        week: classes.week,
        day: classes.day,
        day_button: classes.dayButton,
        range_start: classes.rangeStart,
        range_middle: classes.rangeMiddle,
        range_end: classes.rangeEnd,
        hidden: classes.hidden,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? (
            <ChevronLeft className={classes.chevron} />
          ) : (
            <ChevronRight className={classes.chevron} />
          ),
        ...rest.components,
      }}
    />
  );
}

type PickerTriggerProps = Omit<
  SelectButtonProps,
  | "value"
  | "defaultValue"
  | "onChange"
  | "children"
  | "classNames"
  | "override"
  | "variant"
> &
  Overridable & {
    /** Unified trigger surface: `default` (bordered) or `borderless`. */
    variant?: DatePickerVariant;
    /** Shown while there is no value; defaults to the theme's, then "Pick a date". */
    placeholder?: string;
    /** Calendar language and week start, a react-day-picker locale. Also the default format's language. */
    locale?: DayPickerProps["locale"];
    /** Days that cannot be picked: a date, a range, `{ before }`, `{ after }` or a function. */
    disabledDates?: Matcher | Matcher[];
    /** Where the calendar sits against the trigger. */
    align?: React.ComponentProps<typeof PopoverContent>["align"];
  };

function PickerShell({
  label,
  placeholder,
  open,
  onOpenChange,
  align = "start",
  classes,
  children,
  ...trigger
}: Omit<SelectButtonProps, "children"> & {
  label: string | undefined;
  placeholder: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  align?: React.ComponentProps<typeof PopoverContent>["align"];
  classes: Record<DatePickerSlot, string>;
  children: React.ReactNode;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <SelectButton aria-haspopup="dialog" {...trigger}>
          <CalendarIcon
            aria-hidden="true"
            data-slot="icon"
            className={classes.icon}
          />
          <span className={label ? undefined : classes.placeholder}>
            {label ?? placeholder}
          </span>
        </SelectButton>
      </PopoverTrigger>
      <PopoverContent align={align} className={classes.popover}>
        {children}
      </PopoverContent>
    </Popover>
  );
}

const formatWith =
  (locale: DayPickerProps["locale"], options: Intl.DateTimeFormatOptions) =>
  (date: Date) =>
    new Intl.DateTimeFormat(locale?.code, options).format(date);

export interface DatePickerProps extends PickerTriggerProps {
  value?: Date;
  onValueChange?: (value: Date | undefined) => void;
  /** Add a time field under the calendar; the value then carries hours and minutes and the calendar stays open. */
  withTime?: boolean;
  /** Accessible name of the time field; defaults to the theme's, then "Time". */
  timeLabel?: string;
  /** The trigger's text for a value; defaults to the locale's medium date (and short time). */
  formatValue?: (value: Date) => string;
}

function DatePicker(props: DatePickerProps) {
  const config = useComponentConfig("DatePicker");
  const {
    value,
    onValueChange,
    withTime = false,
    timeLabel = config.defaultProps?.timeLabel ?? "Time",
    placeholder = config.defaultProps?.placeholder ?? "Pick a date",
    locale = config.defaultProps?.locale,
    formatValue = formatWith(
      locale,
      withTime
        ? { dateStyle: "medium", timeStyle: "short" }
        : { dateStyle: "medium" },
    ),
    disabledDates,
    size = config.defaultProps?.size,
    shape = config.defaultProps?.shape,
    variant = config.defaultProps?.variant,
    pill = config.defaultProps?.pill,
    borderless = config.defaultProps?.borderless,
    classNames,
    override,
    ...trigger
  } = props;
  const [open, setOpen] = React.useState(false);
  const classes = useDatePickerClasses(classNames, override);

  const selectDay = (day: Date | undefined) => {
    if (!day) return;
    if (!withTime) {
      onValueChange?.(day);
      setOpen(false);
      return;
    }
    const next = new Date(day);
    next.setHours(value?.getHours() ?? 0, value?.getMinutes() ?? 0, 0, 0);
    onValueChange?.(next);
  };
  const selectTime = (time: string) => {
    const [hours, minutes] = time.split(":").map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return;
    const next = new Date(value ?? new Date());
    next.setHours(hours, minutes, 0, 0);
    onValueChange?.(next);
  };
  const pad = (part: number) => String(part).padStart(2, "0");

  return (
    <PickerShell
      {...trigger}
      size={size}
      shape={shape}
      variant={variant}
      pill={pill}
      borderless={borderless}
      label={value ? formatValue(value) : undefined}
      placeholder={placeholder}
      open={open}
      onOpenChange={setOpen}
      classes={classes}
    >
      <Calendar
        mode="single"
        selected={value}
        onSelect={selectDay}
        defaultMonth={value}
        locale={locale}
        disabled={disabledDates}
        classNames={classNames}
        override={override}
        autoFocus
      />
      {withTime ? (
        <div data-slot="time" className={classes.time}>
          <Input
            type="time"
            size="sm"
            aria-label={timeLabel}
            value={
              value ? `${pad(value.getHours())}:${pad(value.getMinutes())}` : ""
            }
            onChange={(event) => selectTime(event.target.value)}
          />
        </div>
      ) : null}
    </PickerShell>
  );
}

export interface DateRangePickerProps extends PickerTriggerProps {
  value?: DateRange;
  onValueChange?: (value: DateRange | undefined) => void;
  /** Months shown side by side from 640px (stacked below); default 2. */
  numberOfMonths?: number;
  /** The trigger's text for a range; defaults to the locale's medium dates joined by an en dash. */
  formatValue?: (value: DateRange) => string;
}

function DateRangePicker(props: DateRangePickerProps) {
  const config = useComponentConfig("DatePicker");
  const {
    value,
    onValueChange,
    numberOfMonths = 2,
    placeholder = config.defaultProps?.placeholder ?? "Pick a date",
    locale = config.defaultProps?.locale,
    formatValue,
    disabledDates,
    size = config.defaultProps?.size,
    shape = config.defaultProps?.shape,
    variant = config.defaultProps?.variant,
    pill = config.defaultProps?.pill,
    borderless = config.defaultProps?.borderless,
    classNames,
    override,
    ...trigger
  } = props;
  const [open, setOpen] = React.useState(false);
  const classes = useDatePickerClasses(classNames, override);
  const day = formatWith(locale, { dateStyle: "medium" });
  const label = !value?.from
    ? undefined
    : formatValue
      ? formatValue(value)
      : value.to
        ? `${day(value.from)} – ${day(value.to)}`
        : day(value.from);

  return (
    <PickerShell
      {...trigger}
      size={size}
      shape={shape}
      variant={variant}
      pill={pill}
      borderless={borderless}
      label={label}
      placeholder={placeholder}
      open={open}
      onOpenChange={setOpen}
      classes={classes}
    >
      <Calendar
        mode="range"
        selected={value}
        onSelect={onValueChange}
        defaultMonth={value?.from}
        numberOfMonths={numberOfMonths}
        locale={locale}
        disabled={disabledDates}
        classNames={classNames}
        override={override}
        autoFocus
      />
    </PickerShell>
  );
}

export { Calendar, DatePicker, datePickerRecipe, DateRangePicker };

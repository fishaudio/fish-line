import * as SliderPrimitive from "@radix-ui/react-slider";
import * as React from "react";
import { createPortal } from "react-dom";

import { Input } from "../input/input";
import { splitRootAttributes } from "../system/attributes";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig, useForcedLightTheme } from "../system/theme";
import {
  sliderRecipe,
  type SliderSlot,
  type SliderText,
  type SliderVariant,
} from "./slider.recipe";

export type { SliderSlot, SliderText, SliderVariant };

export interface SliderProps extends React.ComponentPropsWithoutRef<
  typeof SliderPrimitive.Root
> {
  /** Visual appearance: `"default"` (standard 4px bar + 16px circular handle) or `"capsule"` (the design's 40px scrub/fader pill). */
  variant?: SliderVariant;
  /** Inline leading label rendered inside `variant="capsule"` (e.g. `"Config"` or `"Speed"`). */
  label?: React.ReactNode;
  /** Inline trailing value text rendered inside `variant="capsule"` (e.g. `"1.0x"`). Defaults to `formatValue(value[0])` in `capsule` mode; pass `null` to hide. */
  valueLabel?: React.ReactNode;
  /** Figma `Text=text`: the start and end labels 4px under the bar. */
  labels?: [React.ReactNode, React.ReactNode];
  /** Figma `Text=input`: a 32px Input beside the bar that shows and edits the first thumb's value. */
  input?: boolean;
  /** Show the first thumb's value above the handle while dragging. */
  showValueTooltip?: boolean;
  /** Formats the tooltip value (and the default trailing `valueLabel` in `variant="capsule"`). @default String */
  formatValue?: (value: number) => string;
  /** Accessible names for each thumb of a range slider. */
  thumbLabels?: string[];
  /** Per-slot class overrides. `className` targets the root frame. */
  classNames?: SlotClasses<SliderSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<SliderSlot>;
}

export interface SliderThemeConfig {
  defaultProps?: Pick<
    SliderProps,
    "variant" | "showValueTooltip" | "formatValue"
  >;
  classNames?: SlotClasses<SliderSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Slider?: SliderThemeConfig;
  }
}

const Slider = React.forwardRef<HTMLDivElement, SliderProps>(
  function Slider(props, ref) {
    const config = useComponentConfig("Slider");
    const {
      variant = config.defaultProps?.variant ?? "default",
      label,
      valueLabel,
      labels,
      input = false,
      showValueTooltip = config.defaultProps?.showValueTooltip ?? false,
      formatValue = config.defaultProps?.formatValue ?? String,
      thumbLabels,
      className,
      classNames,
      override,
      value: valueProp,
      defaultValue,
      onValueChange,
      onValueCommit,
      min = 0,
      max = 100,
      orientation = "horizontal",
      inverted = false,
      disabled,
      ...rest
    } = props;
    const { root: rootAttributes, control } = splitRootAttributes(rest);
    const forcedLight = useForcedLightTheme();
    const capsuleLabelId = React.useId();
    const isCapsule = variant === "capsule";
    const resolvedOrientation = isCapsule ? "horizontal" : orientation;

    const [internal, setInternal] = React.useState<number[]>(
      () => defaultValue ?? [min],
    );
    const current = valueProp ?? internal;
    const first = current[0] ?? min;
    const change = (next: number[]) => {
      if (valueProp === undefined) setInternal(next);
      onValueChange?.(next);
    };

    const text: SliderText = isCapsule
      ? "basic"
      : input
        ? "input"
        : labels
          ? "text"
          : "basic";
    const classes = sliderRecipe(
      { variant, text },
      {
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

    const controlRef = React.useRef<HTMLSpanElement>(null);
    const pointerDownRef = React.useRef(false);
    const [pointerFocused, setPointerFocused] = React.useState(false);
    const [dragging, setDragging] = React.useState(false);
    const [tooltipPoint, setTooltipPoint] = React.useState<{
      left: number;
      top: number;
    } | null>(null);
    const toRatio = (val: number) =>
      max > min ? Math.min(1, Math.max(0, (val - min) / (max - min))) : 0;
    const ratios = (current.length > 0 ? current : [min]).map(toRatio);
    const ratio = ratios[0] ?? 0;
    const startRatio = ratios.length > 1 ? Math.min(...ratios) : 0;
    const endRatio = Math.max(...ratios);
    const percent = ratio * 100;
    React.useLayoutEffect(() => {
      if (!showValueTooltip || !dragging || !controlRef.current) return;
      const thumbEl =
        controlRef.current.querySelector<HTMLElement>("[data-slot=thumb]");
      const thumbRect = thumbEl?.getBoundingClientRect();
      if (thumbRect && (thumbRect.width > 0 || thumbRect.height > 0)) {
        setTooltipPoint({
          left: thumbRect.left + thumbRect.width / 2,
          top: thumbRect.top + thumbRect.height / 2,
        });
        return;
      }
      const rect = controlRef.current.getBoundingClientRect();
      setTooltipPoint({
        left: rect.left + (percent / 100) * rect.width,
        top: rect.top + rect.height / 2,
      });
    }, [showValueTooltip, dragging, percent]);

    const roundRatio = (n: number) => Number(n.toFixed(6));
    const startOffset =
      ratios.length > 1
        ? `calc(${roundRatio(startRatio)} * (100% - 1rem))`
        : "0px";
    const endOffset = `calc(${roundRatio(1 - endRatio)} * (100% - 1rem))`;
    const rangeStyle: React.CSSProperties = isCapsule
      ? {
          width: `calc(var(--fish-control-lg) + (100% - var(--fish-control-lg)) * ${ratio})`,
        }
      : resolvedOrientation === "vertical"
        ? inverted
          ? { top: startOffset, bottom: endOffset }
          : { bottom: startOffset, top: endOffset }
        : inverted
          ? { insetInlineEnd: startOffset, insetInlineStart: endOffset }
          : { insetInlineStart: startOffset, insetInlineEnd: endOffset };

    const [draft, setDraft] = React.useState<string | null>(null);
    const commitDraft = () => {
      if (draft === null) return;
      setDraft(null);
      const parsed = Number(draft);
      if (draft.trim() === "" || !Number.isFinite(parsed)) return;
      const clamped = Math.min(max, Math.max(min, parsed));
      if (clamped === first) return;
      const next = [clamped, ...current.slice(1)];
      change(next);
      onValueCommit?.(next);
    };

    const resolvedValueLabel = isCapsule
      ? valueLabel !== undefined
        ? valueLabel
        : formatValue(first)
      : undefined;

    return (
      <div
        {...rootAttributes}
        ref={ref}
        className={classes.root}
        data-fish-component="Slider"
        data-variant={variant}
        data-text={text}
        data-orientation={orientation}
        data-disabled={disabled || undefined}
      >
        {isCapsule && label != null ? (
          <span
            id={capsuleLabelId}
            data-slot="capsule-label"
            className={classes.capsuleLabel}
          >
            {label}
          </span>
        ) : null}
        {isCapsule && resolvedValueLabel != null ? (
          <span data-slot="capsule-value" className={classes.capsuleValue}>
            {resolvedValueLabel}
          </span>
        ) : null}
        <SliderPrimitive.Root
          {...control}
          ref={controlRef}
          data-slot="control"
          className={classes.control}
          value={valueProp}
          defaultValue={defaultValue}
          min={min}
          max={max}
          orientation={resolvedOrientation}
          inverted={inverted}
          disabled={disabled}
          onValueChange={change}
          onValueCommit={(next) => {
            pointerDownRef.current = false;
            setDragging(false);
            onValueCommit?.(next);
          }}
          onPointerDownCapture={(event) => {
            control.onPointerDownCapture?.(event);
            pointerDownRef.current = true;
            setPointerFocused(true);
          }}
          onPointerDown={(event) => {
            control.onPointerDown?.(event);
            if (showValueTooltip) setDragging(true);
          }}
          onPointerUp={(event) => {
            control.onPointerUp?.(event);
            pointerDownRef.current = false;
            setDragging(false);
          }}
          onPointerCancel={(event) => {
            control.onPointerCancel?.(event);
            pointerDownRef.current = false;
            setDragging(false);
          }}
          onKeyDownCapture={(event) => {
            control.onKeyDownCapture?.(event);
            setPointerFocused(false);
          }}
          onBlurCapture={(event) => {
            control.onBlurCapture?.(event);
            if (!pointerDownRef.current) setPointerFocused(false);
          }}
        >
          <SliderPrimitive.Track data-slot="track" className={classes.track} />
          <span data-slot="clip" className={classes.clip}>
            <span
              data-slot="range"
              data-orientation={resolvedOrientation}
              data-disabled={disabled ? "" : undefined}
              className={classes.range}
              style={rangeStyle}
            />
          </span>
          {Array.from(
            { length: isCapsule ? 1 : Math.max(current.length, 1) },
            (_, index) => {
              const explicitLabel =
                thumbLabels?.[index] ?? control["aria-label"];
              const fallbackLabelledBy =
                !explicitLabel &&
                !control["aria-labelledby"] &&
                isCapsule &&
                label != null
                  ? capsuleLabelId
                  : control["aria-labelledby"];
              return (
                <SliderPrimitive.Thumb
                  key={index}
                  data-slot="thumb"
                  data-pointer-focus={pointerFocused ? "" : undefined}
                  className={classes.thumb}
                  aria-label={explicitLabel}
                  aria-labelledby={fallbackLabelledBy}
                >
                  {isCapsule ? (
                    <svg
                      data-slot="thumb-grip"
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      className={classes.thumbGrip}
                    >
                      <line x1="4" y1="2" x2="4" y2="14" />
                      <line x1="8" y1="2" x2="8" y2="14" />
                      <line x1="12" y1="2" x2="12" y2="14" />
                    </svg>
                  ) : null}
                </SliderPrimitive.Thumb>
              );
            },
          )}
        </SliderPrimitive.Root>
        {!isCapsule && labels ? (
          <span data-slot="labels" className={classes.labels}>
            <span data-slot="label" className={classes.label}>
              {labels[0]}
            </span>
            <span data-slot="label" className={classes.label}>
              {labels[1]}
            </span>
          </span>
        ) : null}
        {!isCapsule && input ? (
          <Input
            data-slot="input"
            height={32}
            shape="rounded"
            className={classes.input}
            inputMode="decimal"
            value={draft ?? String(first)}
            disabled={disabled}
            aria-label={thumbLabels?.[0] ?? control["aria-label"]}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitDraft}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commitDraft();
              }
            }}
          />
        ) : null}
        {showValueTooltip && dragging && tooltipPoint
          ? createPortal(
              <div
                data-slot="tooltip"
                data-semantic-v2-force-light={forcedLight || undefined}
                className={classes.tooltip}
                style={{ left: tooltipPoint.left, top: tooltipPoint.top }}
              >
                {formatValue(first)}
              </div>,
              document.body,
            )
          : null}
      </div>
    );
  },
);

export { Slider, sliderRecipe };

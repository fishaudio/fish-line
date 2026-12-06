import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import * as React from "react";

import { cn } from "../system/cn";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  tooltipRecipe,
  type TooltipSize,
  type TooltipSlot,
} from "./tooltip.recipe";

export type { TooltipSize, TooltipSlot };

export type TooltipProviderProps = React.ComponentProps<
  typeof TooltipPrimitive.Provider
>;
export type TooltipProps = React.ComponentProps<typeof TooltipPrimitive.Root>;
export type TooltipTriggerProps = React.ComponentPropsWithoutRef<
  typeof TooltipPrimitive.Trigger
>;

export interface TooltipContentProps extends React.ComponentPropsWithoutRef<
  typeof TooltipPrimitive.Content
> {
  /** Figma `size`. */
  size?: TooltipSize;
  /** Figma `Show Tag`: a display-only keyboard shortcut after the label. Callers own the key binding. */
  shortcut?: string;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<TooltipSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<TooltipSlot>;
}

export interface TooltipThemeConfig {
  defaultProps?: Pick<TooltipContentProps, "size" | "sideOffset">;
  classNames?: SlotClasses<TooltipSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Tooltip?: TooltipThemeConfig;
  }
}

const TooltipProvider = TooltipPrimitive.Provider;

const TooltipGroupContext = React.createContext(false);

/** Share Radix's skip-delay window across a related group of controls. */
function TooltipGroup({
  delayDuration = 200,
  skipDelayDuration = 300,
  ...props
}: TooltipProviderProps) {
  return (
    <TooltipGroupContext.Provider value>
      <TooltipProvider
        delayDuration={delayDuration}
        skipDelayDuration={skipDelayDuration}
        {...props}
      />
    </TooltipGroupContext.Provider>
  );
}

// The content renders in a portal, so the forced-light scope is read from
// the trigger's DOM ancestry instead of the document position.
const TooltipTriggerContext =
  React.createContext<React.RefObject<HTMLElement | null> | null>(null);
const FORCED_LIGHT = '[data-semantic-v2-force-light="true"]';

function Tooltip({ children, ...props }: TooltipProps) {
  const triggerRef = React.useRef<HTMLElement | null>(null);
  return (
    <TooltipTriggerContext.Provider value={triggerRef}>
      <TooltipPrimitive.Root {...props}>{children}</TooltipPrimitive.Root>
    </TooltipTriggerContext.Provider>
  );
}

const TooltipTrigger = React.forwardRef<HTMLButtonElement, TooltipTriggerProps>(
  function TooltipTrigger(props, ref) {
    const triggerRef = React.useContext(TooltipTriggerContext);
    const setRef = React.useCallback(
      (node: HTMLButtonElement | null) => {
        if (triggerRef) triggerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref, triggerRef],
    );
    return <TooltipPrimitive.Trigger ref={setRef} {...props} />;
  },
);

const TooltipContent = React.forwardRef<
  React.ComponentRef<typeof TooltipPrimitive.Content>,
  TooltipContentProps
>(function TooltipContent(props, ref) {
  const config = useComponentConfig("Tooltip");
  const {
    size = config.defaultProps?.size ?? "xs",
    shortcut,
    sideOffset = config.defaultProps?.sideOffset ?? 4,
    className,
    classNames,
    override,
    style,
    children,
    ...rest
  } = props;
  const grouped = React.useContext(TooltipGroupContext);
  const triggerRef = React.useContext(TooltipTriggerContext);
  const [forcedLight, setForcedLight] = React.useState(false);
  React.useLayoutEffect(() => {
    setForcedLight(Boolean(triggerRef?.current?.closest(FORCED_LIGHT)));
  }, [triggerRef]);

  const classes = tooltipRecipe(
    { size, shortcut: Boolean(shortcut), grouped },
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

  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-semantic-v2-force-light={forcedLight || undefined}
        {...rest}
        ref={ref}
        sideOffset={sideOffset}
        style={grouped ? { animationDuration: "125ms", ...style } : style}
        className={classes.root}
        data-fish-component="Tooltip"
        data-size={size}
        data-shortcut={shortcut ? "true" : undefined}
      >
        <div data-slot="label" className={classes.label}>
          {children}
        </div>
        {shortcut ? (
          <>
            {" "}
            <kbd data-slot="kbd" className={classes.kbd}>
              {shortcut}
            </kbd>
          </>
        ) : null}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
});

/**
 * Keyboard key pill for keys embedded in tooltip copy; the trailing tag is
 * `TooltipContent shortcut`.
 * @example
 * <TooltipContent>
 *   <TooltipKbd>Space</TooltipKbd> to play/pause
 * </TooltipContent>
 */
function TooltipKbd({
  size,
  className,
  ...props
}: React.HTMLAttributes<HTMLElement> & { size?: TooltipSize }) {
  const config = useComponentConfig("Tooltip");
  const classes = tooltipRecipe(
    { size: size ?? config.defaultProps?.size ?? "xs" },
    { classNames: { kbd: cn(config.classNames?.kbd, className) } },
  );
  return <kbd data-slot="kbd" className={classes.kbd} {...props} />;
}

/**
 * Bold text for tooltips - use for action words.
 * @example
 * <TooltipContent>
 *   <TooltipStrong>Click</TooltipStrong> to expand
 * </TooltipContent>
 */
function TooltipStrong({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  const config = useComponentConfig("Tooltip");
  const classes = tooltipRecipe(
    {},
    { classNames: { strong: cn(config.classNames?.strong, className) } },
  );
  return <span data-slot="strong" className={classes.strong} {...props} />;
}

const noop = () => {};

function useMediaQuery(query: string) {
  return React.useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined") return noop;
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Opens on hover on desktop and toggles on tap, Enter or Space on touch-like devices. */
function TapToggleTooltip({
  trigger,
  children,
  triggerClassName,
  contentClassName,
  desktopCursorClassName = "cursor-help",
  delayDuration = 200,
  size,
  triggerIsControl = false,
}: {
  trigger: React.ReactNode;
  children: React.ReactNode;
  triggerClassName?: string;
  contentClassName?: string;
  desktopCursorClassName?: string;
  delayDuration?: number;
  size?: TooltipSize;
  /**
   * The trigger is already a focusable control (a button): the wrapper span
   * then stays inert on touch devices so there is no nested control. The
   * control's taps and its Enter/Space clicks bubble to the span's toggle.
   */
  triggerIsControl?: boolean;
}) {
  const isTouchLikeDevice = useMediaQuery("(hover: none), (pointer: coarse)");
  const [open, setOpen] = React.useState(false);
  const effectiveOpen = isTouchLikeDevice ? open : false;
  const triggerRef = React.useRef<HTMLSpanElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!effectiveOpen) return;

    const handlePointerDownOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (contentRef.current?.contains(target)) return;
      setOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDownOutside);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDownOutside);
    };
  }, [effectiveOpen]);

  const handlePointerDown = (event: React.PointerEvent<HTMLSpanElement>) => {
    if (!isTouchLikeDevice) return;
    event.preventDefault();
  };

  const handleClick = (event: React.MouseEvent<HTMLSpanElement>) => {
    if (!isTouchLikeDevice) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen((prev) => !prev);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLSpanElement>) => {
    if (!isTouchLikeDevice) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    setOpen((prev) => !prev);
  };

  const spanIsControl = isTouchLikeDevice && !triggerIsControl;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!isTouchLikeDevice || !nextOpen) {
      setOpen(false);
    }
  };

  return (
    <TooltipProvider delayDuration={isTouchLikeDevice ? 0 : delayDuration}>
      <Tooltip
        open={isTouchLikeDevice ? effectiveOpen : undefined}
        onOpenChange={handleOpenChange}
      >
        <TooltipTrigger asChild>
          <span
            ref={triggerRef}
            role={spanIsControl ? "button" : undefined}
            tabIndex={spanIsControl ? 0 : undefined}
            aria-expanded={spanIsControl ? effectiveOpen : undefined}
            onPointerDown={handlePointerDown}
            onClick={handleClick}
            onKeyDown={spanIsControl ? handleKeyDown : undefined}
            className={cn(
              triggerClassName,
              isTouchLikeDevice ? "cursor-pointer" : desktopCursorClassName,
            )}
          >
            {trigger}
          </span>
        </TooltipTrigger>
        <TooltipContent
          ref={contentRef}
          size={size}
          className={contentClassName}
        >
          {children}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/** Dotted-underline label + shared help tooltip (delay 200ms, same surface as TooltipContent). */
function DottedHelpTooltip({
  label,
  children,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <TapToggleTooltip
      trigger={label}
      triggerClassName="cursor-help underline decoration-dotted decoration-1 underline-offset-[3px]"
      delayDuration={200}
    >
      {children}
    </TapToggleTooltip>
  );
}

/** @deprecated Use `TooltipStrong`. */
const B = TooltipStrong;
/** @deprecated Use `TooltipKbd`, or `TooltipContent shortcut` for the trailing tag. */
const Kbd = TooltipKbd;

export {
  B,
  DottedHelpTooltip,
  Kbd,
  TapToggleTooltip,
  Tooltip,
  TooltipContent,
  TooltipGroup,
  TooltipKbd,
  TooltipProvider,
  tooltipRecipe,
  TooltipStrong,
  TooltipTrigger,
};

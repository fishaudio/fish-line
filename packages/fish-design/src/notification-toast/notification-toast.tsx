import { X } from "lucide-react";
import * as React from "react";
import { Toaster as Sonner, toast, type ToasterProps, useSonner } from "sonner";

import { Button, buttonVariants } from "../button/button";
import { cn } from "../system/cn";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  notificationToastRecipe,
  type NotificationToastRecipeVariant,
  type NotificationToastSlot,
  type NotificationToastSlotPlacement,
} from "./notification-toast.recipe";

export type NotificationToastVariant = NotificationToastRecipeVariant;
export type { NotificationToastSlot, NotificationToastSlotPlacement };

/** @deprecated `warn` is the design's tone `warning`; it is still mapped. */
type LegacyVariant = "warn";

export type NotificationToastAction = {
  label: string;
  onClick: () => void;
};

type SlotOrActions =
  | { actions?: NotificationToastAction[]; slot?: never }
  | { slot: React.ReactNode; actions?: never };

interface NotificationToastBaseProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "slot"
> {
  /** Figma `.notification-indicator` variant (default `success`). */
  variant?: NotificationToastVariant | LegacyVariant;
  /** The message (Figma `text`). */
  children: React.ReactNode;
  /** Where the one content slot renders: inside the column below the message, or beside it. */
  slotPlacement?: NotificationToastSlotPlacement;
  /** Figma `Show close` (default `true`). */
  closable?: boolean;
  onClose?: () => void;
  /** Accessible name of the close button; defaults to the host's `closeButtonAriaLabel`. */
  closeLabel?: string;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<NotificationToastSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<NotificationToastSlot>;
}

export type NotificationToastProps = NotificationToastBaseProps & SlotOrActions;

export interface NotificationToastThemeConfig {
  defaultProps?: Pick<
    NotificationToastBaseProps,
    "variant" | "slotPlacement" | "closable"
  >;
  classNames?: SlotClasses<NotificationToastSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    NotificationToast?: NotificationToastThemeConfig;
  }
}

/** Figma `Icon / Fish / filled / check | warning | info | close`, 24px viewBox. */
const GLYPHS: Record<NotificationToastVariant, string> = {
  success:
    "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM16.5762 8.30859C16.1943 7.99039 15.6268 8.04198 15.3086 8.42383L10.9385 13.666L8.63672 11.3633C8.28525 11.0118 7.71475 11.0118 7.36328 11.3633C7.01181 11.7148 7.01181 12.2852 7.36328 12.6367L9.97656 15.249C10.5587 15.8311 11.515 15.7877 12.042 15.1553L16.6914 9.57617C17.0096 9.19432 16.958 8.6268 16.5762 8.30859Z",
  warning:
    "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM12 16.0996C11.5029 16.0996 11.0996 16.5029 11.0996 17C11.0996 17.4971 11.5029 17.9004 12 17.9004C12.4971 17.9004 12.9004 17.4971 12.9004 17C12.9004 16.5029 12.4971 16.0996 12 16.0996ZM12 6.59961C11.5029 6.59961 11.0996 7.00294 11.0996 7.5V13C11.0996 13.4971 11.5029 13.9004 12 13.9004C12.4971 13.9004 12.9004 13.4971 12.9004 13V7.5C12.9004 7.00294 12.4971 6.59961 12 6.59961Z",
  info: "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM12 10.0996C11.5029 10.0996 11.0996 10.5029 11.0996 11V16.5C11.0996 16.9971 11.5029 17.4004 12 17.4004C12.4971 17.4004 12.9004 16.9971 12.9004 16.5V11C12.9004 10.5029 12.4971 10.0996 12 10.0996ZM12 6.09961C11.5029 6.09961 11.0996 6.50294 11.0996 7C11.0996 7.49706 11.5029 7.90039 12 7.90039C12.4971 7.90039 12.9004 7.49706 12.9004 7C12.9004 6.50294 12.4971 6.09961 12 6.09961Z",
  error:
    "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM15.6367 8.36328C15.2852 8.01181 14.7148 8.01181 14.3633 8.36328L12 10.7266L9.63672 8.36328C9.28525 8.01181 8.71475 8.01181 8.36328 8.36328C8.01181 8.71475 8.01181 9.28525 8.36328 9.63672L10.7266 12L8.36328 14.3633C8.01181 14.7148 8.01181 15.2852 8.36328 15.6367C8.71475 15.9882 9.28525 15.9882 9.63672 15.6367L12 13.2734L14.3633 15.6367C14.7148 15.9882 15.2852 15.9882 15.6367 15.6367C15.9882 15.2852 15.9882 14.7148 15.6367 14.3633L13.2734 12L15.6367 9.63672C15.9882 9.28525 15.9882 8.71475 15.6367 8.36328Z",
};

const DEFAULT_CLOSE_LABEL = "Dismiss notification";
const DEFAULT_DURATION = 3000;

// The host shares its localized close label with the custom cards it renders.
const ToasterContext = React.createContext(DEFAULT_CLOSE_LABEL);

function resolveVariant(
  variant: NotificationToastVariant | LegacyVariant | undefined,
): NotificationToastVariant {
  if (variant === "warn") return "warning";
  return variant ?? "success";
}

function useToastClasses(
  props: Pick<
    NotificationToastBaseProps,
    | "variant"
    | "slotPlacement"
    | "closable"
    | "className"
    | "classNames"
    | "override"
  > & { hasBottomSlot?: boolean },
  layout: "nested" | "flat" = "nested",
) {
  const config = useComponentConfig("NotificationToast");
  const variant = resolveVariant(props.variant ?? config.defaultProps?.variant);
  const slotPlacement =
    props.slotPlacement ?? config.defaultProps?.slotPlacement ?? "bottom";
  const closable = props.closable ?? config.defaultProps?.closable ?? true;
  const classes = notificationToastRecipe(
    {
      variant,
      slotPlacement,
      hasBottomSlot: Boolean(props.hasBottomSlot),
      layout,
    },
    {
      classNames: {
        ...config.classNames,
        ...props.classNames,
        root: cn(
          config.classNames?.root,
          props.classNames?.root,
          props.className,
        ),
      },
      override: props.override,
    },
  );
  return { variant, slotPlacement, closable, classes };
}

export interface NotificationToastIndicatorProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: NotificationToastVariant | LegacyVariant;
  classNames?: SlotClasses<NotificationToastSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<NotificationToastSlot>;
}

/** The 32px status indicator: a tone-coloured circle behind the tone's Fish glyph. */
const NotificationToastIndicator = React.forwardRef<
  HTMLSpanElement,
  NotificationToastIndicatorProps
>(function NotificationToastIndicator(props, ref) {
  const {
    variant: variantProp,
    className,
    classNames,
    override,
    ...rest
  } = props;
  const config = useComponentConfig("NotificationToast");
  const variant = resolveVariant(variantProp ?? config.defaultProps?.variant);
  const classes = notificationToastRecipe(
    { variant },
    {
      classNames: {
        ...config.classNames,
        ...classNames,
        indicator: cn(
          config.classNames?.indicator,
          classNames?.indicator,
          className,
        ),
      },
      override,
    },
  );
  return (
    <span
      {...rest}
      ref={ref}
      aria-hidden="true"
      data-slot="indicator"
      data-variant={variant}
      className={classes.indicator}
    >
      <span
        data-slot="indicator-background"
        className={classes.indicatorBackground}
      />
      <svg
        data-slot="indicator-icon"
        className={classes.indicatorIcon}
        viewBox="0 0 24 24"
        fill="currentColor"
        focusable="false"
      >
        <path d={GLYPHS[variant]} />
      </svg>
    </span>
  );
});

type BodyProps = Omit<NotificationToastProps, "className"> & {
  /** Runs after an `actions` button's own handler. */
  onAction?: () => void;
};

// The `message` row: everything inside the card surface. Standalone cards
// wrap it in their own root; inside Sonner the toast element is the root.
function NotificationToastBody(props: BodyProps) {
  const {
    variant: variantProp,
    slotPlacement: slotPlacementProp,
    closable: closableProp,
    slot,
    actions,
    onClose,
    onAction,
    closeLabel,
    classNames,
    override,
    children,
    ...rest
  } = props;
  const hostCloseLabel = React.useContext(ToasterContext);
  const config = useComponentConfig("NotificationToast");
  const resolvedPlacement =
    slotPlacementProp ?? config.defaultProps?.slotPlacement ?? "bottom";
  const hasSlotContent =
    slot !== undefined
      ? slot !== null && slot !== false
      : Boolean(actions?.length);
  const { variant, slotPlacement, closable, classes } = useToastClasses({
    variant: variantProp,
    slotPlacement: slotPlacementProp,
    closable: closableProp,
    hasBottomSlot: resolvedPlacement === "bottom" && hasSlotContent,
    classNames,
    override,
  });

  const content =
    slot ??
    (actions?.length ? (
      <div data-slot="actions" className={classes.actions}>
        {actions.map((action) => (
          <Button
            key={action.label}
            type="button"
            size="32"
            variant="secondary"
            data-slot="action"
            className={classes.action}
            onClick={() => {
              action.onClick();
              onAction?.();
            }}
          >
            {action.label}
          </Button>
        ))}
      </div>
    ) : null);
  const slotNode =
    content != null && content !== false ? (
      <div
        data-slot="slot"
        data-slot-placement={slotPlacement}
        className={classes.slot}
      >
        {content}
      </div>
    ) : null;

  return (
    <div {...rest} data-slot="row" className={classes.row}>
      <NotificationToastIndicator
        variant={variant}
        classNames={classNames}
        override={override}
      />
      <div data-slot="content" className={classes.content}>
        <p data-slot="message" className={classes.message}>
          {children}
        </p>
        {slotPlacement === "bottom" ? slotNode : null}
      </div>
      {slotPlacement === "right" ? slotNode : null}
      {closable ? (
        <Button
          type="button"
          size="32"
          iconOnly
          variant="ghost"
          data-slot="close"
          className={classes.close}
          aria-label={closeLabel ?? hostCloseLabel}
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

/** The card rendered in place (docs, the parity harness, banners). Toasts use `showNotificationToast`. */
const NotificationToast = React.forwardRef<
  HTMLDivElement,
  NotificationToastProps
>(function NotificationToast(props, ref) {
  const {
    variant: variantProp,
    slotPlacement: slotPlacementProp,
    closable: closableProp,
    slot,
    actions,
    onClose,
    closeLabel,
    className,
    classNames,
    override,
    children,
    ...rest
  } = props;
  const { variant, slotPlacement, closable, classes } = useToastClasses({
    variant: variantProp,
    slotPlacement: slotPlacementProp,
    closable: closableProp,
    className,
    classNames,
    override,
  });
  const body = {
    variant,
    slotPlacement,
    closable,
    onClose,
    closeLabel,
    classNames,
    override,
    children,
  };
  return (
    <div
      {...rest}
      ref={ref}
      data-fish-component="NotificationToast"
      data-variant={variant}
      data-slot-placement={slotPlacement}
      className={classes.root}
    >
      {slot !== undefined ? (
        <NotificationToastBody {...body} slot={slot} />
      ) : (
        <NotificationToastBody {...body} actions={actions} />
      )}
    </div>
  );
});

export type NotificationToastOptions = {
  id?: string;
  message: React.ReactNode;
  variant?: NotificationToastVariant | LegacyVariant;
  slotPlacement?: NotificationToastSlotPlacement;
  closable?: boolean;
  /** Manual close or swipe; not expiry, an action or programmatic dismissal. */
  onDismiss?: () => void;
  /** Default 3000ms; `actions` make the toast persistent. */
  duration?: number;
  /** @deprecated The stack is shared; every toast uses the host position. */
  position?: "top-center";
  /** @deprecated Semantic V2 is unconditional. */
  semanticV2?: boolean;
} & SlotOrActions;

/** Shows a Notification Toast through the mounted `NotificationToaster`; returns the toast id. */
export function showNotificationToast(options: NotificationToastOptions) {
  const { id, message, variant, slotPlacement, closable, onDismiss, duration } =
    options;
  const body = { variant, slotPlacement, closable, children: message };
  return toast.custom(
    (toastId) => {
      const close = () => {
        onDismiss?.();
        toast.dismiss(toastId);
      };
      return options.slot !== undefined ? (
        <NotificationToastBody {...body} slot={options.slot} onClose={close} />
      ) : (
        <NotificationToastBody
          {...body}
          actions={options.actions}
          onClose={close}
          onAction={() => toast.dismiss(toastId)}
        />
      );
    },
    {
      // Sonner would take an explicit undefined id over its generated one.
      ...(id !== undefined && { id }),
      duration: options.actions?.length
        ? Infinity
        : (duration ?? DEFAULT_DURATION),
      onDismiss,
    },
  );
}

export function dismissNotificationToast(id: string) {
  toast.dismiss(id);
}

// A bottom drawer on a phone raises the stack to the top so toasts do not
// cover its controls.
let raisedLayers = 0;
const raisedListeners = new Set<() => void>();
const subscribeRaised = (listener: () => void) => {
  raisedListeners.add(listener);
  return () => raisedListeners.delete(listener);
};

export function useRaiseToasts(active: boolean) {
  React.useEffect(() => {
    if (!active) return;
    raisedLayers += 1;
    raisedListeners.forEach((listener) => listener());
    return () => {
      raisedLayers -= 1;
      raisedListeners.forEach((listener) => listener());
    };
  }, [active]);
}

export interface NotificationToasterProps extends ToasterProps {
  /** Accessible name of every close button. Sonner 1.7's Toaster does not forward one, so the host labels native close buttons itself. */
  closeButtonAriaLabel?: string;
}

/**
 * The single Sonner host. Native toasts (`toast.success(...)`) are classed
 * from the recipe in its flat layout; custom cards from
 * `showNotificationToast` render their row inside the same surface. Pass
 * `closeButtonAriaLabel` and `containerAriaLabel` with localized copy.
 */
function NotificationToaster({
  className,
  toastOptions,
  icons,
  style,
  closeButtonAriaLabel = DEFAULT_CLOSE_LABEL,
  ...props
}: NotificationToasterProps) {
  const { toasts } = useSonner();
  const hostRef = React.useRef<HTMLElement>(null);
  const [touchExpanded, setTouchExpanded] = React.useState(false);
  const raised = React.useSyncExternalStore(
    subscribeRaised,
    () => raisedLayers > 0,
    () => false,
  );
  const { classes } = useToastClasses({ className }, "flat");

  // Sonner remeasures when text changes, but not when the viewport or custom
  // content changes size. Keep its stack metrics in sync with the cards, and
  // label every native close button (Sonner's Toaster has no prop for it).
  React.useEffect(() => {
    const root = hostRef.current;
    if (!root) return;
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => syncLayout());
    const observed = new Set<HTMLElement>();
    const onPointerDown = (event: PointerEvent) => {
      const inside =
        event.target instanceof Node && root.contains(event.target);
      if (event.pointerType === "touch" || !inside) setTouchExpanded(inside);
    };
    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    const syncLayout = () => {
      for (const button of root.querySelectorAll("[data-close-button]")) {
        button.setAttribute("aria-label", closeButtonAriaLabel);
      }
      if (!observer) return;
      const targets = new Set<HTMLElement>();
      for (const host of root.querySelectorAll<HTMLElement>(
        "[data-sonner-toaster]",
      )) {
        targets.add(host);
        const cards = Array.from(
          host.querySelectorAll<HTMLElement>(
            '[data-sonner-toast]:not([data-removed="true"])',
          ),
        );
        const sizes = cards.map((card) => {
          // Collapsed cards borrow the front card's dimensions. Measure their
          // intrinsic layout without the stack scale or a stale fixed height.
          const { width, height } = card.style;
          card.style.width = "max-content";
          card.style.height = "auto";
          const size = { width: card.offsetWidth, height: card.offsetHeight };
          card.style.width = width;
          card.style.height = height;
          targets.add(
            card.querySelector<HTMLElement>(
              "[data-slot=row], [data-content]",
            ) ?? card,
          );
          return size;
        });
        if (!sizes.length) continue;
        host.style.setProperty(
          "--fish-toast-front-width",
          `${sizes[0].width}px`,
        );
        host.style.setProperty("--front-toast-height", `${sizes[0].height}px`);
        const gap = parseFloat(
          getComputedStyle(host).getPropertyValue("--gap"),
        );
        let offset = 0;
        cards.forEach((card, index) => {
          card.style.setProperty(
            "--initial-height",
            `${sizes[index].height}px`,
          );
          card.style.setProperty("--offset", `${offset}px`);
          offset += sizes[index].height + gap;
        });
      }
      for (const node of observed) {
        if (!targets.has(node)) observer.unobserve(node);
      }
      for (const node of targets) {
        if (!observed.has(node)) observer.observe(node);
      }
      observed.clear();
      targets.forEach((node) => observed.add(node));
    };
    const mutations = new MutationObserver(syncLayout);
    mutations.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["data-expanded", "data-front", "data-removed"],
    });
    syncLayout();
    return () => {
      observer?.disconnect();
      mutations.disconnect();
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [closeButtonAriaLabel]);

  // Sonner has no per-toast default-duration callback. Apply the control-button
  // rule once, keeping the same id/type and any explicit caller duration.
  React.useEffect(() => {
    for (const item of toasts) {
      if (
        !item.jsx &&
        !item.delete &&
        (item.action || item.cancel) &&
        item.duration === undefined
      ) {
        toast(item.title, { ...item, duration: Infinity });
      }
    }
  }, [toasts]);

  const button = buttonVariants({ variant: "secondary", size: "32" });
  const native: Record<string, string> = {
    toast: classes.root,
    icon: classes.indicator,
    content: classes.content,
    title: classes.message,
    description: classes.slot,
    closeButton: cn(
      buttonVariants({ variant: "ghost", size: "32", iconOnly: true }),
      classes.close,
    ),
    actionButton: cn(button, classes.action),
    cancelButton: cn(button, classes.action),
  };
  const classNames: Record<string, string | undefined> = {
    ...toastOptions?.classNames,
  };
  for (const [part, value] of Object.entries(native)) {
    classNames[part] = cn(value, classNames[part]);
  }
  return (
    <ToasterContext.Provider value={closeButtonAriaLabel}>
      <Sonner
        ref={hostRef}
        // Native and custom toasts share one bottom stack, including on phones.
        position={raised ? "top-center" : "bottom-center"}
        offset={raised ? { top: 16 } : { bottom: 48 }}
        mobileOffset={raised ? { top: 16 } : { bottom: 48 }}
        expand={touchExpanded}
        duration={DEFAULT_DURATION}
        closeButton
        richColors={false}
        {...props}
        className={cn(classes.toaster, className)}
        style={
          {
            // Default host footprint; each card hugs its content within the viewport.
            "--width": "min(412px, calc(100vw - 32px))",
            ...style,
          } as React.CSSProperties
        }
        icons={{
          success: <NotificationToastIndicator variant="success" />,
          warning: <NotificationToastIndicator variant="warning" />,
          error: <NotificationToastIndicator variant="error" />,
          info: <NotificationToastIndicator variant="info" />,
          close: <X aria-hidden="true" className="size-4" />,
          ...icons,
        }}
        toastOptions={{
          // Every part is classed from the recipe; no Sonner colour applies.
          unstyled: true,
          ...toastOptions,
          classNames,
        }}
      />
    </ToasterContext.Provider>
  );
}

export {
  NotificationToast,
  NotificationToaster,
  NotificationToastIndicator,
  notificationToastRecipe,
};

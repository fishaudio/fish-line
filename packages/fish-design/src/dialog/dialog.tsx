import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Loader2, X } from "lucide-react";
import * as React from "react";
import { useMediaQuery } from "usehooks-ts";
import { Drawer as DrawerPrimitive } from "vaul";

import { Button } from "../button/button";
import { cn } from "../system/cn";
import { responsiveAttr, type SlotClasses } from "../system/recipe";
import {
  type FishSize,
  ForcedLightThemeProvider,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  confirmModalRecipe,
  type ConfirmModalSlot,
  dialogRecipe,
  type DialogSlot,
  modalClasses,
  type StandardModalAppearance,
  type StandardModalCornerRadius,
  type StandardModalHeaderAlignment,
  standardModalRecipe,
  type StandardModalScrollbar,
  type StandardModalSize,
  type StandardModalSlot,
} from "./dialog.recipe";
import {
  lockAuthPageScroll,
  useAuthViewportGeometry,
} from "./standard-modal-auth";
import "./standard-modal-auth.css";

export type {
  ConfirmModalSlot,
  DialogSlot,
  StandardModalAppearance,
  StandardModalCornerRadius,
  StandardModalHeaderAlignment,
  StandardModalScrollbar,
  StandardModalSize,
  StandardModalSlot,
};

// --- theme ------------------------------------------------------------------

export interface DialogThemeConfig {
  /** `closeLabel` is the family-wide accessible name of the close action. */
  defaultProps?: Pick<DialogContentProps, "withClose" | "closeLabel">;
  classNames?: SlotClasses<DialogSlot>;
}

export interface StandardModalThemeConfig {
  defaultProps?: Pick<
    StandardModalProps,
    "size" | "scrollbar" | "cornerRadius" | "closeLabel"
  >;
  classNames?: SlotClasses<StandardModalSlot>;
}

export interface ConfirmModalThemeConfig {
  defaultProps?: Pick<
    ConfirmModalProps,
    "size" | "scrollbar" | "showCloseButton"
  >;
  classNames?: SlotClasses<StandardModalSlot | ConfirmModalSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Dialog?: DialogThemeConfig;
    StandardModal?: StandardModalThemeConfig;
    ConfirmModal?: ConfirmModalThemeConfig;
  }
}

function mergeSlotClasses<Slot extends string>(
  ...layers: Array<SlotClasses<Slot> | undefined>
): SlotClasses<Slot> {
  const merged: SlotClasses<Slot> = {};
  for (const layer of layers) {
    for (const [slot, value] of Object.entries(layer ?? {}) as Array<
      [Slot, string | undefined]
    >) {
      if (value) merged[slot] = cn(merged[slot], value);
    }
  }
  return merged;
}

function useCloseLabel(label: string | undefined) {
  const config = useComponentConfig("Dialog");
  return label ?? config.defaultProps?.closeLabel ?? "Close";
}

// --- step-up scope ----------------------------------------------------------

/**
 * While a security step-up is pending, every StandardModal except the
 * step-up prompt itself turns invisible without unmounting. The app provides
 * the flag from its step-up store beside the step-up host.
 */
const StepUpPendingContext = React.createContext(false);

export function StepUpPendingProvider({
  pending,
  children,
}: {
  pending: boolean;
  children: React.ReactNode;
}) {
  return (
    <StepUpPendingContext.Provider value={pending}>
      {children}
    </StepUpPendingContext.Provider>
  );
}

export function useStepUpPending() {
  return React.useContext(StepUpPendingContext);
}

// --- Dialog (Radix family) --------------------------------------------------

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

function useDialogClasses(
  props: Parameters<typeof dialogRecipe>[0],
  classNames?: SlotClasses<DialogSlot>,
  override?: SlotClasses<DialogSlot>,
) {
  const config = useComponentConfig("Dialog");
  return dialogRecipe(props, {
    classNames: mergeSlotClasses(config.classNames, classNames),
    override,
  });
}

/** A standalone backdrop for surfaces that compose their own layering. */
const DialogBackdrop = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(function DialogBackdrop({ className, ...props }, ref) {
  const classes = useDialogClasses({});
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-slot="overlay"
      className={cn(classes.overlay, className)}
      {...props}
    />
  );
});

const DialogOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(function DialogOverlay({ className, ...props }, ref) {
  const classes = useDialogClasses({});
  return (
    <DialogPrimitive.Overlay
      ref={ref}
      data-slot="overlay"
      className={cn(classes.overlay, className)}
      {...props}
    />
  );
});

export interface DialogContentProps extends React.ComponentPropsWithoutRef<
  typeof DialogPrimitive.Content
> {
  container?: React.ComponentProps<typeof DialogPortal>["container"];
  /** Render the 32px Ghost close action (default `true`). */
  withClose?: boolean;
  /** Accessible name of the close action; defaults to the theme's `components.Dialog.defaultProps.closeLabel`, then "Close". */
  closeLabel?: string;
  /** Per-slot class overrides (`content`, `overlay`, `close`). `className` targets `content`. */
  classNames?: SlotClasses<DialogSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<DialogSlot>;
  overlayStyle?: React.CSSProperties;
  /** @deprecated Use `classNames={{ overlay }}`. */
  overlayClassName?: string;
  /** @deprecated Use `classNames={{ close }}`. */
  closeClassName?: string;
}

const DialogContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(function DialogContent(props, ref) {
  const config = useComponentConfig("Dialog");
  const {
    className,
    classNames,
    override,
    withClose = config.defaultProps?.withClose ?? true,
    closeLabel: closeLabelProp,
    container,
    overlayClassName,
    overlayStyle,
    closeClassName,
    children,
    ...rest
  } = props;
  const closeLabel = useCloseLabel(closeLabelProp);
  const classes = useDialogClasses(
    {},
    mergeSlotClasses(classNames, {
      content: className,
      overlay: overlayClassName,
      close: closeClassName,
    }),
    override,
  );
  return (
    <DialogPortal container={container}>
      <DialogPrimitive.Overlay
        data-slot="overlay"
        className={classes.overlay}
        style={overlayStyle}
      />
      <DialogPrimitive.Content
        ref={ref}
        className={classes.content}
        {...rest}
        data-fish-component="Dialog"
        data-slot="content"
      >
        {children}
        {withClose && (
          <DialogPrimitive.Close asChild>
            <Button
              variant="ghost"
              size="32"
              iconOnly
              aria-label={closeLabel}
              data-slot="close"
              className={classes.close}
            >
              <X size={16} />
            </Button>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
});

function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const classes = useDialogClasses({});
  return (
    <div
      data-slot="header"
      className={cn(classes.header, className)}
      {...props}
    />
  );
}

function DialogFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const classes = useDialogClasses({});
  return (
    <div
      data-slot="footer"
      className={cn(classes.footer, className)}
      {...props}
    />
  );
}

const DialogTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(function DialogTitle({ className, ...props }, ref) {
  const classes = useDialogClasses({});
  return (
    <DialogPrimitive.Title
      ref={ref}
      data-slot="title"
      className={cn(classes.title, className)}
      {...props}
    />
  );
});

const DialogDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(function DialogDescription({ className, ...props }, ref) {
  const classes = useDialogClasses({});
  return (
    <DialogPrimitive.Description
      ref={ref}
      data-slot="description"
      className={cn(classes.description, className)}
      {...props}
    />
  );
});

// --- StandardModal ----------------------------------------------------------

type DataAttributes = Record<
  `data-${string}`,
  string | number | boolean | undefined
>;

export interface StandardModalProps extends DataAttributes {
  isOpen: boolean;
  onClose: () => void;
  onCloseAutoFocus?: React.ComponentProps<
    typeof DialogPrimitive.Content
  >["onCloseAutoFocus"];
  children: React.ReactNode;
  /** Figma `Title Context`: the visible title, through `StandardDialogTitle`. */
  headerContent?: React.ReactNode;
  /** Auth-only mobile artwork and brand; the shared shell retains the Header and close action. */
  headerMedia?: React.ReactNode;
  headerBrand?: React.ReactNode;
  headerAlignment?: StandardModalHeaderAlignment;
  /** @deprecated Use `classNames={{ header }}`. */
  headerClassName?: string;
  /** Figma `Footer Context`: size-40 Buttons, kept outside the body scroller. */
  footer?: React.ReactNode;
  /** @deprecated Use `classNames={{ footer }}`. */
  footerClassName?: string;
  scrollbar?: StandardModalScrollbar;
  background?: string | React.ReactNode;
  backgroundComponent?: React.ReactNode;
  closeOnOverlayClick?: boolean;
  // Esc closes even while overlay clicks are blocked, so a guarded form can
  // ask before discarding. Defaults to closeOnOverlayClick; desktop only.
  closeOnEscape?: boolean;
  /** Screen-reader description (`aria-describedby`), rendered sr-only. */
  description?: React.ReactNode;
  container?: HTMLElement | null;
  /** Figma `Size`: the desktop width in px, a breakpoint map or a theme size preset. */
  size?: FishSize<StandardModalSize>;
  /** An exact CSS width for the widths the set does not name; prefer `size`. */
  width?: string;
  height?: string;
  /** Mobile drawer maximum height. */
  drawerHeight?: string;
  showCloseButton?: boolean;
  closeLabel?: string;
  /** Hide the mobile drawer's grabber (default `true`). */
  hideIndicator?: boolean;
  /** Force the Light theme inside the surface and its owned portals. */
  forceLight?: boolean;
  // Auto-opened modals: Radix focuses the first focusable element (the close
  // action), which shows a focus ring without a click.
  disableOpenAutoFocus?: boolean;
  // Focus the dialog itself on open: focus enters and stays inside (the
  // title and description are announced) with no ring on the close action.
  focusDialogOnOpen?: boolean;
  // Campaign artwork uses the larger radius and an external close control;
  // auth is the sign-in composition exception.
  appearance?: StandardModalAppearance;
  cornerRadius?: StandardModalCornerRadius;
  // On when `children` renders a visible StandardDialogDescription, so the
  // sr-only description is not read twice.
  describedByContent?: boolean;
  // Only the step-up verification modal: other open modals hide (but stay
  // mounted) while it is pending.
  stepUp?: boolean;
  // Desktop only: width and height follow content and size changes animate
  // (multi-step flows whose steps differ in size). Height is measured, since
  // CSS cannot transition auto to auto.
  animateSize?: boolean;
  /** Root layout classes. */
  className?: string;
  /** Per-slot layout classes. */
  classNames?: SlotClasses<StandardModalSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<StandardModalSlot>;
}

type Presentation = "dialog" | "drawer";

const STANDARD_MODAL_SIZES = Object.keys(
  standardModalRecipe.config.variants!.size,
);

function openAutoFocusHandler({
  focusDialogOnOpen,
  disableOpenAutoFocus,
}: Pick<StandardModalProps, "focusDialogOnOpen" | "disableOpenAutoFocus">) {
  if (focusDialogOnOpen) {
    return (event: Event) => {
      event.preventDefault();
      (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    };
  }
  return disableOpenAutoFocus
    ? (event: Event) => event.preventDefault()
    : undefined;
}

/** Resolves the shell's variants, theme defaults, classes and root attributes for one presentation. */
function useStandardModalShell(
  props: StandardModalProps,
  presentation: Presentation,
) {
  const config = useComponentConfig("StandardModal");
  const {
    headerAlignment = "start",
    headerClassName,
    footerClassName,
    scrollbar = config.defaultProps?.scrollbar ?? "default",
    appearance = "standard",
    cornerRadius = config.defaultProps?.cornerRadius ?? "standard",
    focusDialogOnOpen = false,
    stepUp = false,
    forceLight = false,
    animateSize = false,
    container,
    headerContent,
    className,
    classNames,
    override,
  } = props;
  const size = useSizeValue(
    props.size,
    config.defaultProps?.size,
    "480",
    STANDARD_MODAL_SIZES,
  );
  const closeLabel = useCloseLabel(
    props.closeLabel ?? config.defaultProps?.closeLabel,
  );
  const hidden = useStepUpPending() && !stepUp;
  const classes = standardModalRecipe(
    {
      presentation,
      size,
      appearance,
      cornerRadius,
      scrollbar,
      headerAlignment,
      titled: Boolean(headerContent),
      contained: Boolean(container),
      hidden,
      focusable: focusDialogOnOpen,
      animated: presentation === "dialog" && animateSize,
    },
    {
      classNames: mergeSlotClasses(config.classNames, classNames, {
        root: className,
        header: headerClassName,
        footer: footerClassName,
      }),
      override,
    },
  );
  const dataAttributes = {
    "data-fish-component": "StandardModal",
    "data-presentation": presentation,
    "data-size": responsiveAttr(size),
    "data-appearance": appearance,
    "data-corner-radius": cornerRadius,
    "data-header-alignment": headerAlignment,
    "data-step-up": stepUp || undefined,
    "data-hidden": hidden || undefined,
    "data-semantic-v2-force-light": forceLight || undefined,
  };
  // Caller data attributes (`data-testid`, ConfirmModal's component name) win.
  const rest: DataAttributes = {};
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("data-")) rest[key as `data-${string}`] = value;
  }
  return { classes, dataAttributes, rest, closeLabel, hidden, appearance };
}

function StandardModalHeader({
  classes,
  headerContent,
  showCloseButton,
  closeLabel,
  onClose,
  auth,
  headerRef,
}: {
  classes: Record<StandardModalSlot, string>;
  headerContent: React.ReactNode;
  showCloseButton: boolean;
  closeLabel: string;
  onClose: () => void;
  auth: boolean;
  headerRef?: React.Ref<HTMLDivElement>;
}) {
  if (!headerContent && !showCloseButton) return null;
  return (
    <div ref={headerRef} data-slot="header" className={classes.header}>
      {headerContent && (
        <div data-slot="header-content" className={classes.headerContent}>
          {headerContent}
        </div>
      )}
      {showCloseButton && (
        <Button
          type="button"
          variant="ghost"
          size={auth ? "48" : "32"}
          iconOnly
          aria-label={closeLabel}
          data-slot="close"
          className={classes.close}
          onClick={onClose}
        >
          <X size={auth ? 22 : 16} />
        </Button>
      )}
    </div>
  );
}

function StandardModalBackground({
  classes,
  background,
  bleed,
}: {
  classes: Record<StandardModalSlot, string>;
  background: StandardModalProps["background"];
  bleed: boolean;
}) {
  if (!background) return null;
  return (
    <div data-slot="background" className={classes.background}>
      {typeof background === "string" ? (
        <img
          src={background}
          alt=""
          loading="lazy"
          decoding="async"
          data-slot="background-image"
          className={classes.backgroundImage}
          // A centred dialog's edge can sit on a half pixel; the image
          // overshoots it so the surface does not show as a hairline.
          style={
            bleed ? { transform: "scale(1.01)", margin: "-0.5px" } : undefined
          }
        />
      ) : (
        background
      )}
    </div>
  );
}

/** The dialog's natural height (header + content + footer), kept current while it is open. */
function useMeasuredHeight(enabled: boolean, maxHeight: () => number) {
  const [height, setHeight] = React.useState<number>();
  // Callback refs: Radix mounts the content after the dialog opens, and the
  // footer can come and go between steps, so each part is observed from the
  // moment its element exists.
  const tracker = React.useMemo(() => {
    const parts = new Map<string, HTMLElement>();
    const live: { observer: ResizeObserver | null; maxHeight: () => number } = {
      observer: null,
      maxHeight: () => Infinity,
    };
    // Clamped to the dialog's max height: content rewrapping while the width
    // animates changes the natural height every frame, and each change above
    // the cap would restart the transition.
    const measure = () =>
      setHeight(
        Math.min(
          [...parts.values()].reduce((sum, part) => sum + part.offsetHeight, 0),
          live.maxHeight(),
        ),
      );
    const slot = (key: string) => (element: HTMLElement | null) => {
      const previous = parts.get(key);
      if (previous) {
        live.observer?.unobserve(previous);
        parts.delete(key);
      }
      if (element) {
        parts.set(key, element);
        live.observer?.observe(element);
      }
      if (live.observer) measure();
    };
    return {
      setMaxHeight(next: () => number) {
        live.maxHeight = next;
      },
      header: slot("header"),
      body: slot("body"),
      footer: slot("footer"),
      start() {
        // Without ResizeObserver the dialog keeps its automatic height, unanimated.
        if (typeof ResizeObserver === "undefined") return () => {};
        const observer = new ResizeObserver(measure);
        live.observer = observer;
        parts.forEach((part) => observer.observe(part));
        return () => {
          observer.disconnect();
          live.observer = null;
        };
      },
    };
  }, []);

  React.useEffect(() => {
    tracker.setMaxHeight(maxHeight);
  });
  React.useEffect(
    () => (enabled ? tracker.start() : undefined),
    [enabled, tracker],
  );

  return {
    headerRef: tracker.header,
    bodyRef: tracker.body,
    footerRef: tracker.footer,
    height: enabled ? height : undefined,
  };
}

// PC
export function FloatingStandardModal(props: StandardModalProps) {
  const {
    isOpen,
    onClose,
    onCloseAutoFocus,
    children,
    headerContent,
    footer,
    background,
    backgroundComponent,
    width,
    height,
    container,
    closeOnOverlayClick = true,
    closeOnEscape = closeOnOverlayClick,
    animateSize = false,
    description = "Modal content",
    showCloseButton = true,
    forceLight = false,
    disableOpenAutoFocus = false,
    focusDialogOnOpen = false,
    describedByContent = false,
  } = props;
  const { classes, dataAttributes, rest, closeLabel, appearance } =
    useStandardModalShell(props, "dialog");
  const auth = appearance === "auth";
  const [authHeader, setAuthHeader] = React.useState<HTMLDivElement | null>(
    null,
  );

  React.useLayoutEffect(() => {
    if (!isOpen || !auth) return;
    const header = authHeader;
    const dialog = header?.parentElement;
    if (!header || !dialog) return;

    // The auth Header overlays the form column. Reserve its real height when
    // translations, long addresses or font loading add lines to the subtitle.
    const updateHeight = () => {
      dialog.style.setProperty(
        "--standard-auth-header-height",
        `${header.offsetHeight}px`,
      );
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(header);
    return () => {
      observer.disconnect();
      dialog.style.removeProperty("--standard-auth-header-height");
    };
  }, [isOpen, auth, authHeader]);

  const {
    headerRef,
    bodyRef,
    footerRef,
    height: measuredHeight,
  } = useMeasuredHeight(animateSize && isOpen, () =>
    // The recipe's clamp: 90% of the container, else of the viewport.
    container ? container.clientHeight * 0.9 : window.innerHeight * 0.9,
  );
  // The header is measured for the size animation and, on auth dialogs, for
  // the overlay height, so one callback ref feeds both.
  const setHeaderElement = React.useCallback(
    (element: HTMLDivElement | null) => {
      headerRef(element);
      setAuthHeader(auth ? element : null);
    },
    [headerRef, auth],
  );

  return (
    <ForcedLightThemeProvider value={forceLight || undefined}>
      <DialogPrimitive.Root
        open={isOpen}
        onOpenChange={(open) => {
          if (!open && (closeOnOverlayClick || closeOnEscape)) onClose();
        }}
      >
        <DialogPrimitive.Portal container={container}>
          <DialogPrimitive.Overlay
            data-slot="overlay"
            className={classes.overlay}
            onClick={(event) => {
              if (!closeOnOverlayClick) event.preventDefault();
            }}
          />
          <DialogPrimitive.Content
            {...dataAttributes}
            {...rest}
            className={classes.root}
            onClick={(event) => event.stopPropagation()}
            style={{ width, height: height ?? measuredHeight }}
            onPointerDownOutside={(event) => {
              // Popper content (popover, select, calendar) is portaled outside
              // the surface; a click on it is not outside.
              const target = event.target as Element | null;
              if (
                !closeOnOverlayClick ||
                target?.closest("[data-radix-popper-content-wrapper]")
              ) {
                event.preventDefault();
              }
            }}
            onEscapeKeyDown={(event) => {
              if (!closeOnEscape) event.preventDefault();
            }}
            onCloseAutoFocus={onCloseAutoFocus}
            onOpenAutoFocus={openAutoFocusHandler({
              focusDialogOnOpen,
              disableOpenAutoFocus,
            })}
          >
            {backgroundComponent}
            <StandardModalHeader
              classes={classes}
              headerContent={headerContent}
              showCloseButton={showCloseButton}
              closeLabel={closeLabel}
              onClose={onClose}
              auth={auth}
              headerRef={setHeaderElement}
            />
            {!describedByContent && (
              <StandardDialogDescription
                data-slot="description"
                className={classes.description}
              >
                {description}
              </StandardDialogDescription>
            )}
            <StandardModalBackground
              classes={classes}
              background={background}
              bleed
            />
            <div data-slot="body" className={classes.body}>
              {animateSize ? <div ref={bodyRef}>{children}</div> : children}
            </div>
            {footer && (
              <div
                ref={footerRef}
                data-slot="footer"
                className={classes.footer}
              >
                {footer}
              </div>
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </ForcedLightThemeProvider>
  );
}

// Mobile
export function FullScreenStandardModal(props: StandardModalProps) {
  const {
    isOpen,
    onClose,
    onCloseAutoFocus,
    children,
    headerContent,
    headerMedia,
    headerBrand,
    footer,
    background,
    backgroundComponent,
    closeOnOverlayClick = true,
    description = "",
    container,
    drawerHeight = "85vh",
    showCloseButton = true,
    hideIndicator = true,
    forceLight = false,
    disableOpenAutoFocus = false,
    focusDialogOnOpen = false,
    describedByContent = false,
  } = props;
  const { classes, dataAttributes, rest, closeLabel, appearance } =
    useStandardModalShell(props, "drawer");
  const auth = appearance === "auth";
  const viewport = useAuthViewportGeometry(isOpen && auth);
  const authScrollRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    if (!isOpen || !auth) return;
    return lockAuthPageScroll();
  }, [isOpen, auth]);
  React.useEffect(() => {
    if (!isOpen || !auth) return;
    let frame = 0;
    const revealActiveField = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const scroller = authScrollRef.current;
        const active = document.activeElement;
        if (!(active instanceof HTMLElement) || !scroller?.contains(active))
          return;
        if (!active.matches("input, textarea")) return;
        const visible = scroller.getBoundingClientRect();
        const field = active.getBoundingClientRect();
        const offset =
          field.bottom > visible.bottom - 20
            ? field.bottom - visible.bottom + 20
            : field.top < visible.top + 56
              ? field.top - visible.top - 56
              : 0;
        scroller.scrollTop += offset;
      });
    };
    revealActiveField();
    document.addEventListener("focusin", revealActiveField);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", revealActiveField);
    };
  }, [isOpen, auth, viewport?.viewportHeight, viewport?.bottom]);

  const openAutoFocus = openAutoFocusHandler({
    focusDialogOnOpen,
    disableOpenAutoFocus,
  });
  const srDescription = !describedByContent && (
    <StandardDialogDescription
      data-slot="description"
      className={classes.description}
    >
      {description}
    </StandardDialogDescription>
  );

  if (auth) {
    return (
      <ForcedLightThemeProvider value={forceLight || undefined}>
        <DrawerPrimitive.Root
          open={isOpen}
          onOpenChange={(open) => {
            if (!open && closeOnOverlayClick) onClose();
          }}
          container={container}
          shouldScaleBackground={false}
          noBodyStyles
          repositionInputs={false}
          dismissible={closeOnOverlayClick}
          autoFocus
        >
          <DrawerPrimitive.Portal container={container}>
            <DrawerPrimitive.Overlay
              data-slot="overlay"
              className={classes.overlay}
            />
            <DrawerPrimitive.Content
              {...dataAttributes}
              {...rest}
              data-auth-compact={
                viewport ? viewport.viewportHeight < 560 : undefined
              }
              className={classes.root}
              style={
                viewport
                  ? ({
                      "--auth-viewport-height": `${viewport.viewportHeight}px`,
                      // iOS can pan the visual viewport independently while an
                      // input is focused. Keep an opaque sheet all the way to
                      // the layout bottom; reserve the keyboard inset inside it.
                      "--auth-bottom-inset": `${viewport.bottom}px`,
                    } as React.CSSProperties)
                  : undefined
              }
              onCloseAutoFocus={onCloseAutoFocus}
              onOpenAutoFocus={openAutoFocus}
            >
              {backgroundComponent}
              <div
                ref={authScrollRef}
                data-slot="auth-scroll"
                className={classes.authScroll}
                data-testid="auth-mobile-scroll"
                onPointerDownCapture={(event) => {
                  // Use Vaul's input exclusion without blocking native events
                  // or Radix's outside-tap bookkeeping (needed for backdrop close).
                  (event.target as Element)
                    .closest("input, textarea")
                    ?.setAttribute("data-vaul-no-drag", "");
                }}
              >
                {showCloseButton && (
                  <Button
                    data-mascot="ignore"
                    type="button"
                    variant="ghost"
                    size="48"
                    iconOnly
                    aria-label={closeLabel}
                    data-slot="auth-close"
                    className={classes.authClose}
                    onClick={onClose}
                  >
                    <X size={22} />
                  </Button>
                )}
                <div
                  data-slot="auth-brand"
                  className={classes.authBrand}
                  aria-hidden
                >
                  {headerBrand}
                </div>
                <div data-slot="auth-media" className={classes.authMedia}>
                  {headerMedia}
                </div>
                <div data-slot="auth-heading" className={classes.authHeading}>
                  {headerContent}
                </div>
                <div data-slot="auth-body" className={classes.authBody}>
                  {children}
                </div>
                {srDescription}
              </div>
            </DrawerPrimitive.Content>
          </DrawerPrimitive.Portal>
        </DrawerPrimitive.Root>
      </ForcedLightThemeProvider>
    );
  }

  return (
    <ForcedLightThemeProvider value={forceLight || undefined}>
      <DrawerPrimitive.Root
        open={isOpen}
        onOpenChange={(open) => {
          if (!open && closeOnOverlayClick) onClose();
        }}
        container={container}
        shouldScaleBackground
      >
        <DrawerPrimitive.Portal container={container}>
          <DrawerPrimitive.Overlay
            data-slot="overlay"
            className={classes.overlay}
          />
          <DrawerPrimitive.Content
            {...dataAttributes}
            {...rest}
            className={classes.root}
            style={{ maxHeight: drawerHeight }}
            onCloseAutoFocus={onCloseAutoFocus}
            onOpenAutoFocus={openAutoFocus}
          >
            {!hideIndicator && (
              <div data-slot="indicator" className={classes.indicator} />
            )}
            {backgroundComponent}
            <StandardModalHeader
              classes={classes}
              headerContent={headerContent}
              showCloseButton={showCloseButton}
              closeLabel={closeLabel}
              onClose={onClose}
              auth={false}
            />
            {srDescription}
            <StandardModalBackground
              classes={classes}
              background={background}
              bleed={false}
            />
            <div data-slot="body" className={classes.body}>
              {children}
            </div>
            {footer && (
              <div data-slot="footer" className={classes.footer}>
                {footer}
              </div>
            )}
          </DrawerPrimitive.Content>
        </DrawerPrimitive.Portal>
      </DrawerPrimitive.Root>
    </ForcedLightThemeProvider>
  );
}

export function StandardModal(props: StandardModalProps) {
  const isMobileDevice = useMediaQuery("(max-width: 768px)");
  const isCompactAuth = useMediaQuery("(max-width: 1023px)", {
    defaultValue: false,
    initializeWithValue: false,
  });

  if (props.appearance === "auth" ? isCompactAuth : isMobileDevice) {
    return <FullScreenStandardModal {...props} />;
  }
  return <FloatingStandardModal {...props} />;
}

const StandardDialogClose = DialogPrimitive.Close;
const StandardDialogTitle = DialogTitle;
/** The unstyled Radix description: StandardModal's sr-only text, or a caller's visible copy with explicit typography. */
const StandardDialogDescription = DialogPrimitive.Description;

// --- ConfirmModal -----------------------------------------------------------

export interface ConfirmModalProps extends DataAttributes {
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  /** Fixed above the actions, outside the body scroller (a typed confirmation field). */
  footerLead?: React.ReactNode;
  confirmText: React.ReactNode;
  /** Omit for a single-action notice. */
  cancelText?: React.ReactNode;
  onConfirm: () => void;
  danger?: boolean;
  loading?: boolean;
  confirmDisabled?: boolean;
  size?: FishSize<StandardModalSize>;
  width?: string;
  /** Render the top-right 32px Ghost close action (default `false`, matching the design's `Dialog / Confirm Modal`). */
  showCloseButton?: boolean;
  container?: StandardModalProps["container"];
  scrollbar?: StandardModalProps["scrollbar"];
  // On when the body has an input that focuses itself; otherwise Radix
  // focuses the close action.
  disableOpenAutoFocus?: boolean;
  // Controlled: open + onClose (the caller closes after loading).
  open?: boolean;
  onClose?: () => void;
  onCloseAutoFocus?: StandardModalProps["onCloseAutoFocus"];
  // Uncontrolled: the trigger opens, confirming closes.
  trigger?: React.ReactElement<{ onClick?: () => void }>;
  className?: string;
  classNames?: SlotClasses<StandardModalSlot | ConfirmModalSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<StandardModalSlot | ConfirmModalSlot>;
}

export function ConfirmModal(props: ConfirmModalProps) {
  const config = useComponentConfig("ConfirmModal");
  const {
    title,
    description,
    children,
    footerLead,
    confirmText,
    cancelText,
    onConfirm,
    danger = false,
    loading = false,
    confirmDisabled = false,
    size = config.defaultProps?.size,
    width,
    showCloseButton = config.defaultProps?.showCloseButton ?? false,
    container,
    scrollbar = config.defaultProps?.scrollbar,
    disableOpenAutoFocus,
    open,
    onClose,
    onCloseAutoFocus,
    trigger,
    className,
    classNames,
    override,
    ...rest
  } = props;
  const [internalOpen, setInternalOpen] = React.useState(false);
  const isOpen = trigger ? internalOpen : !!open;
  const merged = mergeSlotClasses<StandardModalSlot | ConfirmModalSlot>(
    config.classNames,
    classNames,
  );
  const classes = confirmModalRecipe(
    { loading },
    { classNames: merged, override },
  );

  const close = () => {
    if (loading) return;
    if (trigger) setInternalOpen(false);
    onClose?.();
  };

  const handleConfirm = () => {
    onConfirm();
    if (trigger) setInternalOpen(false);
  };

  return (
    <>
      {trigger &&
        React.cloneElement(trigger, { onClick: () => setInternalOpen(true) })}
      <StandardModal
        data-fish-component="ConfirmModal"
        {...rest}
        container={container}
        scrollbar={scrollbar}
        isOpen={isOpen}
        onClose={close}
        onCloseAutoFocus={onCloseAutoFocus}
        size={size}
        width={width ?? (size === undefined ? "400px" : undefined)}
        showCloseButton={showCloseButton}
        closeOnOverlayClick={!loading}
        disableOpenAutoFocus={disableOpenAutoFocus}
        description={description}
        className={className}
        classNames={{
          ...merged,
          header: cn("gap-2", merged.header),
          footer: cn("pt-4", merged.footer),
        }}
        override={override}
        headerContent={<StandardDialogTitle>{title}</StandardDialogTitle>}
        footer={
          <>
            {footerLead ? (
              <div data-slot="footer-lead" className={classes.footerLead}>
                {footerLead}
              </div>
            ) : null}
            {cancelText && (
              <Button
                data-mascot="ignore"
                type="button"
                variant="secondary"
                size="40"
                disabled={loading}
                onClick={close}
              >
                {cancelText}
              </Button>
            )}
            <Button
              data-mascot="ignore"
              type="button"
              variant="primary"
              destructive={danger}
              size="40"
              disabled={loading || confirmDisabled}
              aria-busy={loading || undefined}
              onClick={handleConfirm}
            >
              <span data-slot="confirm-label" className={classes.confirmLabel}>
                <span
                  data-slot="confirm-label-text"
                  className={classes.confirmLabelText}
                >
                  {confirmText}
                </span>
                {loading && (
                  <Loader2
                    aria-hidden="true"
                    data-slot="spinner"
                    className={classes.spinner}
                  />
                )}
              </span>
            </Button>
          </>
        }
      >
        <div data-slot="confirm-content" className={classes.confirmContent}>
          {(description || children) && (
            <div data-slot="confirm-section" className={classes.confirmSection}>
              {description && (
                <div
                  data-slot="confirm-description"
                  className={classes.confirmDescription}
                >
                  {description}
                </div>
              )}
              {children}
            </div>
          )}
        </div>
      </StandardModal>
    </>
  );
}

/** @deprecated The shell classes are `modalClasses`; the recipes compose them. */
const modalAppearance = modalClasses;

export {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogPrimitive,
  dialogRecipe,
  DialogTitle,
  DialogTrigger,
  modalAppearance,
  modalClasses,
  StandardDialogClose,
  StandardDialogDescription,
  StandardDialogTitle,
  standardModalRecipe,
};

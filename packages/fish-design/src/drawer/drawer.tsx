import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import * as React from "react";
import { Drawer as VaulPrimitive } from "vaul";

import { Button } from "../button/button";
import { cn } from "../system/cn";
import { responsiveAttr, type SlotClasses } from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  type DrawerPresentation,
  drawerRecipe,
  type DrawerSide,
  type DrawerSize,
  type DrawerSlot,
} from "./drawer.recipe";

export type { DrawerPresentation, DrawerSide, DrawerSize, DrawerSlot };

// --- theme ------------------------------------------------------------------

export interface DrawerThemeConfig {
  /** `closeLabel` is the accessible name of the close action; the app sets the localized one. */
  defaultProps?: Pick<DrawerProps, "presentation"> &
    Pick<
      DrawerContentProps,
      "side" | "size" | "withClose" | "closeLabel" | "hideIndicator"
    >;
  classNames?: SlotClasses<DrawerSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Drawer?: DrawerThemeConfig;
  }
}

function mergeSlotClasses(
  ...layers: Array<SlotClasses<DrawerSlot> | undefined>
): SlotClasses<DrawerSlot> {
  const merged: SlotClasses<DrawerSlot> = {};
  for (const layer of layers) {
    for (const [slot, value] of Object.entries(layer ?? {}) as Array<
      [DrawerSlot, string | undefined]
    >) {
      if (value) merged[slot] = cn(merged[slot], value);
    }
  }
  return merged;
}

// --- root -------------------------------------------------------------------

/**
 * The root chooses the primitive: Radix Dialog for the edge panel, Vaul for
 * the bottom sheet. A root that turns Vaul's input repositioning off hands
 * the keyboard geometry to the shell, so the two never both move the sheet.
 */
const DrawerRootContext = React.createContext<{
  presentation: DrawerPresentation;
  managedViewport: boolean;
}>({ presentation: "standard", managedViewport: false });

type VaulRootProps = React.ComponentProps<typeof VaulPrimitive.Root>;

export type DrawerProps = VaulRootProps & {
  /** Figma `Drawer / Standard` (Radix side panel, default) or `Drawer / Mobile` (Vaul bottom sheet). */
  presentation?: DrawerPresentation;
};

function Drawer(props: DrawerProps) {
  const config = useComponentConfig("Drawer");
  const {
    presentation = config.defaultProps?.presentation ?? "standard",
    shouldScaleBackground = true,
    children,
    ...rest
  } = props;
  const managedViewport = rest.repositionInputs === false;
  const value = React.useMemo(
    () => ({ presentation, managedViewport }),
    [presentation, managedViewport],
  );
  if (presentation === "standard") {
    const { open, defaultOpen, onOpenChange, modal } = rest;
    return (
      <DrawerRootContext.Provider value={value}>
        <DialogPrimitive.Root
          open={open}
          defaultOpen={defaultOpen}
          onOpenChange={onOpenChange}
          modal={modal}
        >
          {children}
        </DialogPrimitive.Root>
      </DrawerRootContext.Provider>
    );
  }
  return (
    <DrawerRootContext.Provider value={value}>
      <VaulPrimitive.Root
        shouldScaleBackground={shouldScaleBackground}
        {...(rest as VaulRootProps)}
      >
        {children}
      </VaulPrimitive.Root>
    </DrawerRootContext.Provider>
  );
}

const DrawerTrigger = DialogPrimitive.Trigger;
const DrawerClose = DialogPrimitive.Close;

function DrawerPortal(
  props: React.ComponentProps<typeof DialogPrimitive.Portal>,
) {
  const { presentation } = React.useContext(DrawerRootContext);
  return presentation === "mobile" ? (
    <VaulPrimitive.Portal {...props} />
  ) : (
    <DialogPrimitive.Portal {...props} />
  );
}

// --- classes ----------------------------------------------------------------

const SIZES = Object.keys(drawerRecipe.config.variants!.size);

const DrawerClassesContext = React.createContext<Record<
  DrawerSlot,
  string
> | null>(null);

/** The enclosing DrawerContent's resolved slot classes, or the presentation's defaults for a part rendered on its own. */
function useDrawerClasses() {
  const classes = React.useContext(DrawerClassesContext);
  const { presentation } = React.useContext(DrawerRootContext);
  const config = useComponentConfig("Drawer");
  return (
    classes ?? drawerRecipe({ presentation }, { classNames: config.classNames })
  );
}

// --- viewport geometry ------------------------------------------------------

function assignRef<T>(ref: React.ForwardedRef<T>, value: T | null) {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref) {
    ref.current = value;
  }
}

/**
 * The visible viewport under the software keyboard: the sheet's height cap
 * (80% of the visible height), the offset between the layout and visual
 * bottom edges, and whether a keyboard is open.
 */
function useVisualViewportGeometry(enabled = true) {
  const [geometry, setGeometry] = React.useState<{
    maxHeight: number;
    bottom: number;
    viewportHeight: number;
    keyboardVisible: boolean;
  }>();

  React.useEffect(() => {
    if (!enabled) return;
    const viewport = window.visualViewport;
    let restingHeight = viewport?.height || window.innerHeight;
    let viewportWidth = window.innerWidth;
    let focusFrame = 0;
    const updateMaxHeight = () => {
      const viewportHeight = viewport?.height || window.innerHeight;
      // A focused field alone is not evidence of a keyboard (hardware keyboards
      // and iOS dismissal can leave focus in place). Compare against the resting
      // viewport, including Android browsers that resize the layout viewport.
      if (window.innerWidth !== viewportWidth) {
        viewportWidth = window.innerWidth;
        restingHeight = viewportHeight;
      }
      const active = document.activeElement;
      const editing =
        active instanceof HTMLElement &&
        (active.matches("input, textarea") || active.isContentEditable);
      if (!editing) restingHeight = Math.max(restingHeight, viewportHeight);
      const keyboardVisible = Boolean(
        editing &&
        (viewport?.scale ?? 1) === 1 &&
        restingHeight - viewportHeight > Math.max(100, restingHeight * 0.15),
      );
      // offsetTop belongs to the visual viewport's origin; subtracting it
      // from its height would count iOS keyboard panning twice.
      const visualBottom = (viewport?.offsetTop ?? 0) + viewportHeight;
      const maxHeight = Math.floor(viewportHeight * 0.8);
      const bottom = Math.max(0, Math.round(window.innerHeight - visualBottom));
      setGeometry((previous) =>
        previous?.maxHeight === maxHeight &&
        previous.bottom === bottom &&
        previous.viewportHeight === viewportHeight &&
        previous.keyboardVisible === keyboardVisible
          ? previous
          : { maxHeight, bottom, viewportHeight, keyboardVisible },
      );
    };

    const updateFocus = () => {
      cancelAnimationFrame(focusFrame);
      focusFrame = requestAnimationFrame(updateMaxHeight);
    };
    updateMaxHeight();
    document.addEventListener("focusin", updateFocus);
    document.addEventListener("focusout", updateFocus);
    window.addEventListener("resize", updateMaxHeight);
    viewport?.addEventListener("resize", updateMaxHeight);
    viewport?.addEventListener("scroll", updateMaxHeight);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("focusin", updateFocus);
      document.removeEventListener("focusout", updateFocus);
      window.removeEventListener("resize", updateMaxHeight);
      viewport?.removeEventListener("resize", updateMaxHeight);
      viewport?.removeEventListener("scroll", updateMaxHeight);
    };
  }, [enabled]);

  return geometry;
}

// --- content ----------------------------------------------------------------

export interface DrawerContentProps extends Omit<
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>,
  "title"
> {
  /** The edge the standard panel is attached to; the design's is `right`. The mobile sheet is always the bottom edge. */
  side?: DrawerSide;
  /** Figma `Size`: the panel width in px, a breakpoint map or a theme size preset (standard, left / right). */
  size?: FishSize<DrawerSize>;
  /** An exact CSS width for the custom widths the set allows (320–1200px); prefer `size`. */
  width?: string;
  /** Render the 32px Ghost close action (default `true`). On the mobile presentation it belongs to the shell Header. */
  withClose?: boolean;
  /** Accessible name of the close action; defaults to the theme's `components.Drawer.defaultProps.closeLabel`, then "Close". */
  closeLabel?: string;
  /** Hide the mobile grabber (default `true`; the design renders none). */
  hideIndicator?: boolean;
  /** Figma `Title Context`: with a title the shell renders Header, body scroller and Footer. */
  title?: React.ReactNode;
  /** A visible (or, with `headerContent`, sr-only) description under the title. */
  description?: React.ReactNode;
  /** Replaces the visible title stack with one caller-owned control; `title` stays the accessible name. */
  headerContent?: React.ReactNode;
  /** Figma `Footer Context`: size-40 Buttons, kept outside the body scroller. */
  footer?: React.ReactNode;
  titleTestId?: string;
  closeTestId?: string;
  /** Mobile shell: take the whole visible viewport instead of the 80% cap. */
  fullScreen?: boolean;
  /** Mobile shell under a `repositionInputs={false}` root: keep the opaque shell at the layout bottom while the content avoids the keyboard. */
  extendBackgroundToBottom?: boolean;
  container?: React.ComponentProps<typeof DialogPrimitive.Portal>["container"];
  overlayStyle?: React.CSSProperties;
  /** Per-slot layout classes. `className` targets `content`. */
  classNames?: SlotClasses<DrawerSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<DrawerSlot>;
  /** @deprecated Use `classNames={{ overlay }}`. */
  overlayClassName?: string;
}

const DrawerContent = React.forwardRef<HTMLDivElement, DrawerContentProps>(
  function DrawerContent(props, ref) {
    const config = useComponentConfig("Drawer");
    const { presentation, managedViewport } =
      React.useContext(DrawerRootContext);
    const {
      side = config.defaultProps?.side ?? "right",
      size: sizeProp,
      width,
      withClose = config.defaultProps?.withClose ?? true,
      closeLabel = config.defaultProps?.closeLabel ?? "Close",
      hideIndicator = config.defaultProps?.hideIndicator ?? true,
      title,
      description,
      headerContent,
      footer,
      titleTestId,
      closeTestId,
      fullScreen = false,
      extendBackgroundToBottom = false,
      container,
      overlayStyle,
      overlayClassName,
      className,
      classNames,
      override,
      style,
      children,
      tabIndex,
      onOpenAutoFocus,
      onCloseAutoFocus,
      "aria-describedby": ariaDescribedBy,
      ...rest
    } = props;
    const mobile = presentation === "mobile";
    const shell = title != null;
    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "480",
      SIZES,
    );
    const classes = drawerRecipe(
      {
        presentation,
        side: mobile ? "bottom" : side,
        size,
        shell,
        fullScreen: mobile && fullScreen,
      },
      {
        classNames: mergeSlotClasses(config.classNames, classNames, {
          content: className,
          overlay: overlayClassName,
        }),
        override,
      },
    );

    // The mobile shell: keyboard geometry and the focus fallback for sheets
    // opened without a trigger.
    const geometry = useVisualViewportGeometry(mobile && shell);
    const descriptionId = React.useId();
    const contentRef = React.useRef<HTMLDivElement>(null);
    const restoreFocusRef = React.useRef<HTMLElement | null>(null);
    const setContentRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        contentRef.current = node;
        assignRef(ref, node);
      },
      [ref],
    );
    const handleOpenAutoFocus = (event: Event) => {
      const activeElement = document.activeElement;
      if (
        activeElement instanceof HTMLElement &&
        !contentRef.current?.contains(activeElement)
      ) {
        restoreFocusRef.current = activeElement;
      }
      onOpenAutoFocus?.(event);
      if (event.defaultPrevented) return;
      requestAnimationFrame(() => {
        const content = contentRef.current;
        if (content && !content.contains(document.activeElement)) {
          content.focus();
        }
      });
    };
    const handleCloseAutoFocus = (event: Event) => {
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented) return;
      const restoreFocus = restoreFocusRef.current;
      restoreFocusRef.current = null;
      // Let Radix restore its trigger before falling back for drawers
      // opened programmatically without a trigger.
      requestAnimationFrame(() => {
        if (
          restoreFocus?.isConnected &&
          (document.activeElement === document.body ||
            document.activeElement === document.documentElement)
        ) {
          restoreFocus.focus();
        }
      });
    };

    let contentStyle = style;
    if (mobile && shell) {
      const maxHeight = fullScreen
        ? geometry?.viewportHeight
        : geometry?.maxHeight;
      const backgroundInset =
        managedViewport && extendBackgroundToBottom
          ? (geometry?.bottom ?? 0)
          : 0;
      contentStyle = {
        ...style,
        maxHeight: maxHeight
          ? `${maxHeight + backgroundInset}px`
          : style?.maxHeight,
        ...(managedViewport && {
          // The full-screen sheet follows the visible viewport (shorter under
          // the keyboard); the others take their content height.
          height:
            fullScreen && maxHeight
              ? `${maxHeight + backgroundInset}px`
              : "auto",
          bottom: extendBackgroundToBottom ? 0 : (geometry?.bottom ?? 0),
          ...(extendBackgroundToBottom && {
            // Reserve the occluded space inside the opaque shell instead of
            // exposing the page behind translucent mobile browser controls.
            paddingBottom: `calc(${backgroundInset}px + env(safe-area-inset-bottom))`,
            ...({
              "--mobile-drawer-keyboard-scroll-space": geometry?.keyboardVisible
                ? "24px"
                : "0px",
            } as React.CSSProperties),
          }),
        }),
      };
    } else if (!mobile && width) {
      contentStyle = { width, ...style };
    }

    // In shell mode the shell wires the description; otherwise the caller's
    // own value (or Radix's default when none was given) stays.
    const describedBy = shell
      ? {
          "aria-describedby":
            ariaDescribedBy ?? (description ? descriptionId : undefined),
        }
      : "aria-describedby" in props
        ? { "aria-describedby": ariaDescribedBy }
        : {};

    const Portal = mobile ? VaulPrimitive.Portal : DialogPrimitive.Portal;
    const Overlay = mobile ? VaulPrimitive.Overlay : DialogPrimitive.Overlay;
    const Content = mobile ? VaulPrimitive.Content : DialogPrimitive.Content;

    const close =
      withClose && (shell || !mobile) ? (
        <DialogPrimitive.Close asChild>
          <Button
            variant="ghost"
            size="32"
            iconOnly
            aria-label={closeLabel}
            data-slot="close"
            data-testid={closeTestId}
            className={classes.close}
          >
            <X size={16} />
          </Button>
        </DialogPrimitive.Close>
      ) : null;

    return (
      <DrawerClassesContext.Provider value={classes}>
        <Portal container={container}>
          <Overlay
            data-slot="overlay"
            className={classes.overlay}
            style={overlayStyle}
          />
          <Content
            data-fish-component="Drawer"
            data-slot="content"
            data-presentation={presentation}
            data-side={mobile ? "bottom" : side}
            data-size={responsiveAttr(size)}
            data-full-screen={(mobile && fullScreen) || undefined}
            {...rest}
            {...describedBy}
            ref={mobile && shell ? setContentRef : ref}
            tabIndex={mobile && shell ? (tabIndex ?? -1) : tabIndex}
            onOpenAutoFocus={
              mobile && shell ? handleOpenAutoFocus : onOpenAutoFocus
            }
            onCloseAutoFocus={
              mobile && shell ? handleCloseAutoFocus : onCloseAutoFocus
            }
            className={classes.content}
            style={contentStyle}
          >
            {mobile && !hideIndicator ? (
              <div data-slot="indicator" className={classes.indicator} />
            ) : null}
            {shell ? (
              <>
                <div data-slot="header" className={classes.header}>
                  {headerContent ? (
                    <>
                      <DialogPrimitive.Title
                        data-slot="title"
                        data-testid={titleTestId}
                        className="sr-only"
                      >
                        {title}
                      </DialogPrimitive.Title>
                      {description ? (
                        <DialogPrimitive.Description
                          id={descriptionId}
                          data-slot="description"
                          className="sr-only"
                        >
                          {description}
                        </DialogPrimitive.Description>
                      ) : null}
                      <div className="min-w-0">{headerContent}</div>
                    </>
                  ) : (
                    <>
                      <DialogPrimitive.Title
                        data-slot="title"
                        data-testid={titleTestId}
                        className={classes.title}
                      >
                        {title}
                      </DialogPrimitive.Title>
                      {description ? (
                        <DialogPrimitive.Description
                          id={descriptionId}
                          data-slot="description"
                          className={classes.description}
                        >
                          {description}
                        </DialogPrimitive.Description>
                      ) : null}
                    </>
                  )}
                </div>
                {close}
                <div data-slot="body" className={classes.body}>
                  {children}
                </div>
                {footer ? (
                  <div data-slot="footer" className={classes.footer}>
                    {footer}
                  </div>
                ) : null}
              </>
            ) : (
              <>
                {children}
                {close}
              </>
            )}
          </Content>
        </Portal>
      </DrawerClassesContext.Provider>
    );
  },
);

// --- parts ------------------------------------------------------------------

const DrawerOverlay = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(function DrawerOverlay({ className, ...props }, ref) {
  const { presentation } = React.useContext(DrawerRootContext);
  const classes = useDrawerClasses();
  const Overlay =
    presentation === "mobile" ? VaulPrimitive.Overlay : DialogPrimitive.Overlay;
  return (
    <Overlay
      ref={ref}
      data-slot="overlay"
      className={cn(classes.overlay, className)}
      {...props}
    />
  );
});

/** Figma `.modal / header`: the Header padding, a 2px row gap and the close action's space on the right. */
function DrawerHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const classes = useDrawerClasses();
  return (
    <div
      data-slot="header"
      className={cn(classes.header, className)}
      {...props}
    />
  );
}

/** Figma `Footer`: right-aligned actions 8px apart with the Footer padding. */
function DrawerFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const classes = useDrawerClasses();
  return (
    <div
      data-slot="footer"
      className={cn(classes.footer, className)}
      {...props}
    />
  );
}

const DrawerTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(function DrawerTitle({ className, ...props }, ref) {
  const classes = useDrawerClasses();
  return (
    <DialogPrimitive.Title
      ref={ref}
      data-slot="title"
      className={cn(classes.title, className)}
      {...props}
    />
  );
});

const DrawerDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(function DrawerDescription({ className, ...props }, ref) {
  const classes = useDrawerClasses();
  return (
    <DialogPrimitive.Description
      ref={ref}
      data-slot="description"
      className={cn(classes.description, className)}
      {...props}
    />
  );
});

export {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  DrawerPortal,
  drawerRecipe,
  DrawerTitle,
  DrawerTrigger,
  useVisualViewportGeometry,
};

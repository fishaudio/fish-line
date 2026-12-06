import { X } from "lucide-react";
import * as React from "react";
import { Drawer as VaulPrimitive } from "vaul";

import { Button } from "../button/button";
import {
  Drawer,
  type DrawerProps,
  useVisualViewportGeometry,
} from "../drawer/drawer";
import { cn } from "../system/cn";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  mobileDrawerRecipe,
  type MobileDrawerSlot,
} from "./mobile-drawer.recipe";

export type { MobileDrawerSlot };

// --- theme ------------------------------------------------------------------

export interface MobileDrawerThemeConfig {
  defaultProps?: Pick<MobileDrawerProps, "shouldScaleBackground">;
  classNames?: SlotClasses<MobileDrawerSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    MobileDrawer?: MobileDrawerThemeConfig;
  }
}

// --- root -------------------------------------------------------------------

/**
 * Under the MobileDrawer root Vaul's input repositioning is off and the shell
 * owns the keyboard geometry; under another Vaul root the shell only caps the
 * height, so the two never both move the sheet.
 */
const ManagedViewportContext = React.createContext(false);

export type MobileDrawerProps = Omit<
  DrawerProps,
  | "presentation"
  | "repositionInputs"
  | "snapPoints"
  | "fadeFromIndex"
  | "activeSnapPoint"
  | "setActiveSnapPoint"
  | "snapToSequentialPoint"
>;

/** Figma `Drawer / Mobile`: the Vaul bottom-sheet root that hands the keyboard geometry to the shell. */
function MobileDrawer(props: MobileDrawerProps) {
  const config = useComponentConfig("MobileDrawer");
  const {
    shouldScaleBackground = config.defaultProps?.shouldScaleBackground ?? true,
    ...rest
  } = props;
  return (
    <ManagedViewportContext.Provider value>
      <Drawer
        {...rest}
        presentation="mobile"
        repositionInputs={false}
        shouldScaleBackground={shouldScaleBackground}
      />
    </ManagedViewportContext.Provider>
  );
}

const MobileDrawerTrigger = VaulPrimitive.Trigger;
const MobileDrawerClose = VaulPrimitive.Close;

// --- content ----------------------------------------------------------------

function assignRef<T>(ref: React.ForwardedRef<T>, value: T | null) {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref) {
    ref.current = value;
  }
}

export interface MobileDrawerContentProps extends Omit<
  React.ComponentPropsWithoutRef<typeof VaulPrimitive.Content>,
  "title"
> {
  /** Figma `Title Context`: the Head/Heading 4 title, truncating. */
  title: React.ReactNode;
  /** Accessible name of the 32px Ghost close action; the caller passes the localized string. */
  closeLabel: string;
  /** A description under the title (sr-only with `headerContent`). */
  description?: React.ReactNode;
  /** Replaces the visible title stack with one caller-owned control; `title` stays the accessible name. */
  headerContent?: React.ReactNode;
  /** Figma `Footer Context`: size-40 Buttons, kept outside the body scroller. */
  footer?: React.ReactNode;
  titleTestId?: string;
  closeTestId?: string;
  /** Take the whole visible viewport and the top safe area instead of the 80% cap. */
  fullScreen?: boolean;
  /** Under the MobileDrawer root: keep the opaque shell at the layout bottom while the content avoids the keyboard. */
  extendBackgroundToBottom?: boolean;
  container?: React.ComponentProps<typeof VaulPrimitive.Portal>["container"];
  overlayStyle?: React.CSSProperties;
  /** Per-slot layout classes. `className` targets `content`. */
  classNames?: SlotClasses<MobileDrawerSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<MobileDrawerSlot>;
  /** @deprecated Use `classNames={{ overlay }}`. */
  overlayClassName?: string;
}

const MobileDrawerContent = React.forwardRef<
  HTMLDivElement,
  MobileDrawerContentProps
>(function MobileDrawerContent(props, ref) {
  const config = useComponentConfig("MobileDrawer");
  const managedViewport = React.useContext(ManagedViewportContext);
  const {
    title,
    closeLabel,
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
  const classes = mobileDrawerRecipe(
    { fullScreen },
    {
      classNames: {
        ...config.classNames,
        ...classNames,
        content: cn(config.classNames?.content, classNames?.content, className),
        overlay: cn(
          config.classNames?.overlay,
          classNames?.overlay,
          overlayClassName,
        ),
      },
      override,
    },
  );

  const geometry = useVisualViewportGeometry();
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
    // Let Radix restore its trigger before falling back for sheets opened
    // programmatically without a trigger.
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

  const maxHeight = fullScreen ? geometry?.viewportHeight : geometry?.maxHeight;
  const backgroundInset =
    managedViewport && extendBackgroundToBottom ? (geometry?.bottom ?? 0) : 0;
  const contentStyle: React.CSSProperties = {
    ...style,
    maxHeight: maxHeight
      ? `${maxHeight + backgroundInset}px`
      : style?.maxHeight,
    ...(managedViewport && {
      // The full-screen sheet follows the visible viewport (shorter under the
      // keyboard); the others take their content height.
      height:
        fullScreen && maxHeight ? `${maxHeight + backgroundInset}px` : "auto",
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

  const heading = (
    <>
      <VaulPrimitive.Title
        data-slot="title"
        data-testid={titleTestId}
        className={headerContent ? "sr-only" : classes.title}
      >
        {title}
      </VaulPrimitive.Title>
      {description ? (
        <VaulPrimitive.Description
          id={descriptionId}
          data-slot="description"
          className={headerContent ? "sr-only" : classes.description}
        >
          {description}
        </VaulPrimitive.Description>
      ) : null}
    </>
  );

  return (
    <VaulPrimitive.Portal container={container}>
      <VaulPrimitive.Overlay
        data-slot="overlay"
        className={classes.overlay}
        style={overlayStyle}
      />
      <VaulPrimitive.Content
        data-fish-component="MobileDrawer"
        data-slot="content"
        data-full-screen={fullScreen || undefined}
        data-keyboard={geometry?.keyboardVisible || undefined}
        {...rest}
        aria-describedby={
          ariaDescribedBy ?? (description ? descriptionId : undefined)
        }
        ref={setContentRef}
        tabIndex={tabIndex ?? -1}
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={handleCloseAutoFocus}
        className={classes.content}
        style={contentStyle}
      >
        <div data-slot="header" className={classes.header}>
          <div data-slot="titleContext" className={classes.titleContext}>
            {heading}
            {headerContent}
          </div>
          <VaulPrimitive.Close asChild>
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
          </VaulPrimitive.Close>
        </div>
        <div data-slot="body" className={classes.body}>
          {children}
        </div>
        {footer ? (
          <div data-slot="footer" className={classes.footer}>
            {footer}
          </div>
        ) : null}
      </VaulPrimitive.Content>
    </VaulPrimitive.Portal>
  );
});

export {
  MobileDrawer,
  MobileDrawerClose,
  MobileDrawerContent,
  mobileDrawerRecipe,
  MobileDrawerTrigger,
  useVisualViewportGeometry,
};

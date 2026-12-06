import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

/**
 * The `appearance="auth"` sheet's keyboard and scroll behaviour. Auth owns
 * the keyboard geometry, so it also owns the page lock instead of Vaul.
 */

type PageScrollLock = {
  users: number;
  cancelRelease: () => void;
  restore: () => void;
  restingHeight: number;
};

let activeLock: PageScrollLock | undefined;

export function lockAuthPageScroll() {
  if (activeLock) {
    activeLock.cancelRelease();
    activeLock.users += 1;
  } else {
    const { scrollX, scrollY } = window;
    const href = window.location.href;
    const body = document.body;
    const properties = [
      "position",
      "top",
      "left",
      "right",
      "width",
      "height",
    ] as const;
    const previous = properties.map((property) => ({
      property,
      value: body.style.getPropertyValue(property),
      priority: body.style.getPropertyPriority(property),
    }));
    const restingHeight = Math.max(
      window.innerHeight,
      window.visualViewport?.height ?? 0,
    );

    body.style.setProperty("position", "fixed", "important");
    body.style.top = `${-scrollY}px`;
    body.style.left = `${-scrollX}px`;
    body.style.right = "0";
    body.style.width = "100%";
    body.style.height = "auto";

    activeLock = {
      users: 1,
      restingHeight,
      cancelRelease: () => {},
      restore: () => {
        for (const { property, value, priority } of previous) {
          if (value) body.style.setProperty(property, value, priority);
          else body.style.removeProperty(property);
        }
        // A successful login or navigation owns the destination's scroll.
        if (window.location.href === href) {
          window.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
        }
      },
    };
  }

  const lock = activeLock;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lock.users -= 1;
    if (lock.users > 0) return;

    // Removing the focused field only starts Safari's keyboard dismissal.
    // Keep the background fixed through the final viewport resize and pan.
    const viewport = window.visualViewport;
    let quietTimer = 0;
    let fallbackTimer = 0;
    const cancel = () => {
      window.clearTimeout(quietTimer);
      window.clearTimeout(fallbackTimer);
      viewport?.removeEventListener("resize", checkViewport);
      viewport?.removeEventListener("scroll", checkViewport);
      window.removeEventListener("resize", checkViewport);
    };
    const finish = () => {
      cancel();
      if (activeLock !== lock || lock.users > 0) return;
      lock.restore();
      activeLock = undefined;
    };
    const checkViewport = () => {
      window.clearTimeout(quietTimer);
      const height = viewport?.height ?? window.innerHeight;
      if (lock.restingHeight - height < 80) {
        quietTimer = window.setTimeout(finish, 120);
      }
    };
    lock.cancelRelease = cancel;
    viewport?.addEventListener("resize", checkViewport);
    viewport?.addEventListener("scroll", checkViewport);
    window.addEventListener("resize", checkViewport);
    // Interrupted keyboard animations must never leave the page locked.
    fallbackTimer = window.setTimeout(finish, 1200);
    checkViewport();
  };
}

/** Auth-only viewport geometry: frame batching and synchronous keyboard commits scoped to the auth sheet. */
export function useAuthViewportGeometry(enabled: boolean) {
  const [geometry, setGeometry] = useState<{
    maxHeight: number;
    bottom: number;
    viewportHeight: number;
    keyboardVisible: boolean;
  }>();

  useEffect(() => {
    if (!enabled) return;
    const viewport = window.visualViewport;
    let restingHeight = viewport?.height || window.innerHeight;
    let viewportWidth = window.innerWidth;
    let frame: number | undefined;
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

    const scheduleUpdate = () => {
      // Keyboard animation can emit window resize and visual viewport
      // resize/scroll together. Read the latest geometry once per frame.
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        // Commit keyboard geometry before this frame paints; deferring the
        // React commit lets native focused-field scrolling use stale sizing.
        flushSync(updateMaxHeight);
      });
    };
    updateMaxHeight();
    document.addEventListener("focusin", scheduleUpdate);
    document.addEventListener("focusout", scheduleUpdate);
    window.addEventListener("resize", scheduleUpdate);
    viewport?.addEventListener("resize", scheduleUpdate);
    viewport?.addEventListener("scroll", scheduleUpdate);
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      document.removeEventListener("focusin", scheduleUpdate);
      document.removeEventListener("focusout", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      viewport?.removeEventListener("resize", scheduleUpdate);
      viewport?.removeEventListener("scroll", scheduleUpdate);
    };
  }, [enabled]);

  return geometry;
}

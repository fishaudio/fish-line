import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** Close enough to the end that new content should keep the view there. */
const NEAR_BOTTOM_PX = 64;

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Keeps a scroller on its newest content while the reader is at the bottom,
 * and leaves it alone once they scroll up. `signal` changes whenever content
 * is added.
 */
export function useStickToBottom(enabled: boolean, signal: unknown) {
  const ref = useRef<HTMLDivElement | null>(null);
  const pinned = useRef(true);
  const [atBottom, setAtBottom] = useState(true);

  const onScroll = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    const next =
      element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_BOTTOM_PX;
    pinned.current = next;
    setAtBottom(next);
  }, []);

  const scrollToBottom = useCallback((smooth = false) => {
    const element = ref.current;
    if (!element) return;
    element.scrollTo({
      top: element.scrollHeight,
      behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto",
    });
    pinned.current = true;
    setAtBottom(true);
  }, []);

  useLayoutEffect(() => {
    if (enabled && pinned.current) scrollToBottom();
  }, [enabled, signal, scrollToBottom]);

  // The scroller also changes height without new content (a bar opens above
  // it, the window is resized); stay on the newest turn through that as well.
  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(() => {
      if (pinned.current) element.scrollTop = element.scrollHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled]);

  return { ref, atBottom, onScroll, scrollToBottom };
}

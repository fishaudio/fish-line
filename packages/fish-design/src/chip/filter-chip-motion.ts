import { type RefObject, useLayoutEffect, useRef } from "react";

type Snapshot = {
  value?: string;
  width: number;
  textX: number;
  arrowX: number;
};
type Run = { cancel: () => void; clear?: Animation; arrow?: Animation };
const duration = 200;
const translate = (x: number) => `translateX(${x}px)`;
const offset = (node: HTMLElement) => {
  const transform = getComputedStyle(node).transform;
  return !transform || transform === "none"
    ? 0
    : new DOMMatrixReadOnly(transform).m41;
};

/**
 * Animate only this chip's value change (shell width, text and chevron
 * position, × and chevron opacity), never a sibling's layout changes. `root`
 * is the FilterChip wrapper; the parts are its `data-slot`s.
 */
export function useFilterChipMotion(
  root: RefObject<HTMLDivElement | null>,
  value: string | undefined,
  instant: boolean,
) {
  const previous = useRef<Snapshot | null>(null);
  const active = useRef<Run | null>(null);
  useLayoutEffect(() => {
    const chip = root.current;
    if (!chip) return;
    const part = (slot: string) =>
      chip.querySelector<HTMLElement>(`[data-slot="${slot}"]`)!;
    const button = part("trigger"),
      text = part("text"),
      arrow = part("chevron"),
      clear = part("clear");
    const measure = (): Snapshot => {
      const bounds = button.getBoundingClientRect();
      return {
        value,
        width: bounds.width,
        textX: text.getBoundingClientRect().left - bounds.left,
        arrowX: arrow.getBoundingClientRect().left - bounds.left,
      };
    };
    const before = previous.current;
    if (!before || before.value === value) {
      if (instant) active.current?.cancel();
      if (!active.current) previous.current = measure();
      return;
    }
    // Capture displayed positions before cancelling an interrupted transition.
    const reveal =
      value !== undefined && before.value === undefined && !active.current;
    const width = active.current
      ? button.getBoundingClientRect().width
      : before.width;
    const textX = before.textX + offset(text),
      arrowX = before.arrowX + offset(arrow);
    const clearOpacity = active.current?.clear
      ? Number(getComputedStyle(clear).opacity)
      : Number(before.value !== undefined);
    const arrowOpacity = active.current?.arrow
      ? Number(getComputedStyle(arrow).opacity)
      : 1;
    active.current?.cancel();
    const target = (previous.current = measure());
    if (instant || !button.animate || !width || !target.width) return;

    const animations: Animation[] = [];
    let frame: number;
    const run: Run = {
      cancel: () => {
        cancelAnimationFrame(frame);
        animations.forEach((animation) => animation.cancel());
        text.style.width = text.style.maxWidth = text.style.flexShrink = "";
        active.current = null;
      },
    };
    active.current = run;
    const play = (
      node: HTMLElement,
      frames: PropertyIndexedKeyframes,
      options: KeyframeAnimationOptions = {},
    ) => {
      const animation = node.animate(frames, {
        duration,
        easing: "ease-in-out",
        fill: "both",
        ...options,
      });
      animation.pause();
      animation.currentTime = 0;
      animations.push(animation);
      return animation;
    };
    // Keep the text at its intrinsic target size while the shell changes width.
    text.style.width = `${text.getBoundingClientRect().width}px`;
    text.style.maxWidth = "none";
    text.style.flexShrink = "0";
    if (Math.abs(width - target.width) > 0.1)
      play(button, { width: [`${width}px`, `${target.width}px`] });
    const textDelta = textX - target.textX,
      arrowDelta = arrowX - target.arrowX;
    if (Math.abs(arrowDelta) > 0.1)
      play(arrow, { transform: [translate(arrowDelta), translate(0)] });
    if (Math.abs(textDelta) > 0.1 || Math.abs(arrowDelta) > 0.1) {
      play(text, {
        transform: [translate(textDelta), translate(0)],
        clipPath: [
          `inset(0px ${textDelta - arrowDelta}px 0px 0px)`,
          "inset(0px 0px 0px 0px)",
        ],
      });
    }
    for (const [key, node, opacity, targetOpacity] of [
      ["clear", clear, clearOpacity, Number(value !== undefined)],
      ["arrow", arrow, arrowOpacity, 1],
    ] as const) {
      const from = reveal ? 0 : opacity;
      if (from === targetOpacity) continue;
      run[key] = play(
        node,
        { opacity: [from, targetOpacity] },
        {
          duration:
            reveal || (key === "clear" && value === undefined) ? 100 : duration,
          delay: reveal ? 100 : 0,
          easing: reveal || key === "clear" ? "ease-out" : "ease-in-out",
        },
      );
    }

    // One fresh frame timestamp keeps layout and compositor animations in sync.
    frame = requestAnimationFrame((time) =>
      animations.forEach((animation) => {
        animation.startTime = time;
      }),
    );
    void Promise.all(animations.map((animation) => animation.finished)).then(
      () => {
        if (active.current !== run) return;
        run.cancel();
        previous.current = measure();
      },
      () => {},
    ); // A newer value or unmount cancelled this run.
  });
  useLayoutEffect(() => () => active.current?.cancel(), []);
}

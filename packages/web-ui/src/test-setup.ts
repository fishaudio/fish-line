import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Browser APIs the component library expects that jsdom does not implement.

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
Object.defineProperty(globalThis, "ResizeObserver", {
  configurable: true,
  writable: true,
  value: ResizeObserverStub,
});

class IntersectionObserverStub {
  readonly root = null;
  readonly rootMargin = "";
  readonly thresholds = [];
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}
Object.defineProperty(globalThis, "IntersectionObserver", {
  configurable: true,
  writable: true,
  value: IntersectionObserverStub,
});

if (!window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

const elementProto = window.HTMLElement.prototype;
if (!elementProto.scrollIntoView) elementProto.scrollIntoView = () => {};
if (!elementProto.hasPointerCapture) elementProto.hasPointerCapture = () => false;
if (!elementProto.setPointerCapture) elementProto.setPointerCapture = () => {};
if (!elementProto.releasePointerCapture) elementProto.releasePointerCapture = () => {};
if (!elementProto.scrollTo) elementProto.scrollTo = () => {};

// jsdom has media elements but no playback.
const mediaProto = window.HTMLMediaElement.prototype;
mediaProto.play = () => Promise.resolve();
mediaProto.pause = () => {};
mediaProto.load = () => {};

if (!URL.createObjectURL) {
  Object.defineProperty(URL, "createObjectURL", { writable: true, value: () => "blob:test" });
}
if (!URL.revokeObjectURL) {
  Object.defineProperty(URL, "revokeObjectURL", { writable: true, value: () => {} });
}

afterEach(() => {
  cleanup();
});

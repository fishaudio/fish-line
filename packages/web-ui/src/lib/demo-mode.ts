/**
 * Demo mode swaps the network for an in-memory backend with sample data, so
 * every screen can be explored without a running server. It is on in the demo
 * build (`vite build --mode demo`) and on any page opened with `?demo=1`.
 *
 * On a regular build the flag lives only in the URL: the router carries
 * `demo=1` along on every in-app navigation, and a link without it (signing in
 * for real, "Exit demo") leaves the demo. Nothing is remembered between pages.
 */

/** Query parameters from both the real query string and the query part of a hash route. */
export function readUrlParams(): URLSearchParams {
  const params = new URLSearchParams();
  if (typeof window === "undefined") return params;
  const hashQuery = window.location.hash.split("?")[1] ?? "";
  for (const source of [window.location.search, hashQuery]) {
    new URLSearchParams(source).forEach((value, key) => params.set(key, value));
  }
  return params;
}

/** True for the self-contained demo build, which has no server to talk to at all. */
export function isDemoBuild(): boolean {
  return import.meta.env.MODE === "demo" || import.meta.env.VITE_FISH_LINE_DEMO === "1";
}

function detect(): boolean {
  if (isDemoBuild()) return true;
  if (typeof window === "undefined") return false;
  const flag = readUrlParams().get("demo");
  return flag === "1" || flag === "true";
}

let cached: boolean | null = null;

export function isDemoMode(): boolean {
  if (cached === null) cached = detect();
  return cached;
}

/** Test hook: force demo mode on or off, or pass `null` to detect again. */
export function setDemoModeForTests(value: boolean | null): void {
  cached = value;
}

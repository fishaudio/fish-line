import {
  type AnchorHTMLAttributes,
  type MouseEvent,
  forwardRef,
  useMemo,
  useSyncExternalStore,
} from "react";

import { isDemoBuild, isDemoMode } from "./demo-mode";

/**
 * A small router for a site with two parts: public pages at the root (`/`,
 * `/device`, `/oauth/callback`) and the signed-in app under `/app`.
 *
 * Two families of helpers follow from that:
 * - `Link`, `navigate`, `useLocation` speak in-app paths: `/calls/abc` is the
 *   page at `/app/calls/abc`. Every screen of the app uses these.
 * - `SiteLink`, `navigateSite`, `useSiteLocation` speak site paths and are for
 *   the root pages and for leaving or entering the app.
 *
 * Deployments use real paths, served by the host's SPA fallback. The
 * self-contained demo build keeps the whole site path in the URL fragment
 * (`#/app/calls/abc`) so it works from any static folder without rewrites.
 */
export const APP_BASE = "/app";

type Mode = "history" | "hash";
let forcedMode: Mode | null = null;

function mode(): Mode {
  return forcedMode ?? (isDemoBuild() ? "hash" : "history");
}

/** Test hook: pin the address mode, or pass `null` for the build's own. */
export function setRouterModeForTests(value: Mode | null): void {
  forcedMode = value;
  snapshot = "";
}

interface RawLocation {
  pathname: string;
  search: string;
}

function readSite(): RawLocation {
  if (mode() === "hash") {
    const raw = window.location.hash.replace(/^#/, "") || "/";
    const queryAt = raw.indexOf("?");
    const path = queryAt === -1 ? raw : raw.slice(0, queryAt);
    const query = queryAt === -1 ? "" : raw.slice(queryAt);
    return { pathname: path.startsWith("/") ? path : `/${path}`, search: query };
  }
  return { pathname: window.location.pathname, search: window.location.search };
}

const listeners = new Set<() => void>();
let snapshot = "";

function currentSnapshot(): string {
  const { pathname, search } = readSite();
  return `${pathname}${search}`;
}

function emit(): void {
  snapshot = currentSnapshot();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) {
    window.addEventListener("popstate", emit);
    window.addEventListener("hashchange", emit);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener("popstate", emit);
      window.removeEventListener("hashchange", emit);
    }
  };
}

function getSnapshot(): string {
  const next = currentSnapshot();
  if (next !== snapshot) snapshot = next;
  return snapshot;
}

function splitQuery(to: string): [path: string, query: string] {
  const at = to.indexOf("?");
  return at === -1 ? [to, ""] : [to.slice(0, at), to.slice(at)];
}

/** The site path of an in-app path: `/calls/abc?x=1` is `/app/calls/abc?x=1`, `/` is `/app`. */
export function appPath(to: string): string {
  const [path, query] = splitQuery(to);
  return `${APP_BASE}${path === "/" ? "" : path}${query}`;
}

/** The in-app path of a site path, or `null` when the path is outside the app. */
export function inAppPath(pathname: string): string | null {
  if (pathname === APP_BASE || pathname === `${APP_BASE}/`) return "/";
  return pathname.startsWith(`${APP_BASE}/`) ? pathname.slice(APP_BASE.length) : null;
}

/**
 * A demo opened with `?demo=1` on a regular build stays a demo only while the
 * flag is in the address, so it is carried along on every navigation.
 */
function keepDemoFlag(to: string): string {
  if (mode() === "hash" || !isDemoMode() || isDemoBuild()) return to;
  const [path, query] = splitQuery(to);
  const params = new URLSearchParams(query);
  if (params.has("demo")) return to;
  params.set("demo", "1");
  return `${path}?${params.toString()}`;
}

/** The `href` for a site path such as `/` or `/device?code=ABCD-1234`. */
export function siteHref(to: string): string {
  return mode() === "hash" ? `#${to}` : keepDemoFlag(to);
}

/** The `href` for an in-app path such as `/calls/abc?tab=transcript`. */
export function hrefFor(to: string): string {
  return siteHref(appPath(to));
}

export interface NavigateOptions {
  replace?: boolean;
}

/** Goes to a site path. */
export function navigateSite(to: string, options: NavigateOptions = {}): void {
  const url = siteHref(to);
  try {
    if (options.replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  } catch {
    // Sandboxed documents may refuse history writes; a fragment assignment always works.
    if (mode() === "hash") window.location.hash = to;
  }
  emit();
}

/** Goes to an in-app path. */
export function navigate(to: string, options: NavigateOptions = {}): void {
  navigateSite(appPath(to), options);
}

export interface RouteLocation {
  pathname: string;
  search: string;
  params: URLSearchParams;
}

function parse(value: string): RouteLocation {
  const [pathname, search] = splitQuery(value);
  return { pathname, search, params: new URLSearchParams(search) };
}

/** Where the browser is on the site: `/`, `/device`, `/app/calls/abc`. */
export function useSiteLocation(): RouteLocation {
  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return useMemo(() => parse(value), [value]);
}

/** Where the browser is inside the app: `/calls/abc` for `/app/calls/abc`. Outside the app, `/`. */
export function useLocation(): RouteLocation {
  const site = useSiteLocation();
  return useMemo(
    () => ({ ...site, pathname: inAppPath(site.pathname) ?? "/" }),
    [site],
  );
}

/**
 * Matches `/calls/:id` style patterns. Returns the named segments, or `null`
 * when the path does not match. A trailing `/*` matches any remainder.
 */
export function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const wildcard = pattern.endsWith("/*");
  const patternParts = (wildcard ? pattern.slice(0, -2) : pattern).split("/").filter(Boolean);
  const pathParts = pathname.split("/").filter(Boolean);
  if (pathParts.length < patternParts.length) return null;
  if (!wildcard && pathParts.length !== patternParts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < patternParts.length; i += 1) {
    const expected = patternParts[i];
    const actual = pathParts[i];
    if (expected.startsWith(":")) {
      params[expected.slice(1)] = decodeURIComponent(actual);
    } else if (expected !== actual) {
      return null;
    }
  }
  return params;
}

function isPlainLeftClick(event: MouseEvent): boolean {
  return (
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
  );
}

export interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  to: string;
  replace?: boolean;
}

function createLink(displayName: string, toSite: (to: string) => string) {
  const Component = forwardRef<HTMLAnchorElement, LinkProps>(function RouterLink(
    { to, replace, onClick, target, ...rest },
    ref,
  ) {
    const sitePath = toSite(to);
    return (
      <a
        ref={ref}
        href={siteHref(sitePath)}
        target={target}
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented || target === "_blank" || !isPlainLeftClick(event)) return;
          event.preventDefault();
          navigateSite(sitePath, { replace });
        }}
        {...rest}
      />
    );
  });
  Component.displayName = displayName;
  return Component;
}

/** An anchor to an in-app path; modifier clicks keep the browser default. */
export const Link = createLink("Link", appPath);

/** An anchor to a site path (`/`, `/app`, `/device`). */
export const SiteLink = createLink("SiteLink", (to) => to);

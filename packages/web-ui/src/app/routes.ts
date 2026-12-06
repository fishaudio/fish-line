import { inAppPath, matchPath } from "../lib/router";

/** A screen of the signed-in app, addressed by its in-app path (`/calls` is `/app/calls`). */
export type Route =
  | { name: "home" }
  | { name: "login" }
  | { name: "calls" }
  | { name: "call-new" }
  | { name: "call"; id: string }
  | { name: "voice" }
  | { name: "numbers" }
  | { name: "screening" }
  | { name: "profile" }
  | { name: "not-found" };

export function resolveRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return { name: "home" };
  if (path === "/login") return { name: "login" };
  if (path === "/calls") return { name: "calls" };
  if (path === "/calls/new") return { name: "call-new" };
  const call = matchPath("/calls/:id", path);
  if (call) return { name: "call", id: call.id };
  if (path === "/voice") return { name: "voice" };
  if (path === "/numbers") return { name: "numbers" };
  if (path === "/screening") return { name: "screening" };
  if (path === "/profile") return { name: "profile" };
  return { name: "not-found" };
}

/** What a site path opens: a public page at the root, or a screen of the app under `/app`. */
export type Entry =
  | { kind: "landing" }
  | { kind: "oauth-callback" }
  | { kind: "device" }
  | { kind: "app"; route: Route }
  | { kind: "unknown" };

export function resolveEntry(pathname: string): Entry {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return { kind: "landing" };
  if (path === "/oauth/callback") return { kind: "oauth-callback" };
  if (path === "/device") return { kind: "device" };
  const inApp = inAppPath(path);
  if (inApp !== null) return { kind: "app", route: resolveRoute(inApp) };
  return { kind: "unknown" };
}

export type NavKey = "calls" | "voice" | "numbers" | "screening" | "profile";

export function navKeyOf(route: Route): NavKey | null {
  switch (route.name) {
    case "calls":
    case "call-new":
    case "call":
      return "calls";
    case "voice":
    case "numbers":
    case "screening":
    case "profile":
      return route.name;
    default:
      return null;
  }
}

export const NAV_LABEL: Record<NavKey, string> = {
  calls: "Calls",
  voice: "Voice",
  numbers: "Numbers",
  screening: "Screening",
  profile: "Profile vault",
};

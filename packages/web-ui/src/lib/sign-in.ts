import { API_BASE_URL, OAUTH_START_PATH } from "./api";
import { APP_BASE } from "./router";
import { buildApiUrl } from "./transport";

/**
 * Whole-page navigation (leaving for the identity provider, reloading after a
 * failed connection), kept behind one object so it has a single seam.
 */
export const browser = {
  assign(url: string): void {
    window.location.assign(url);
  },
  reload(): void {
    window.location.reload();
  },
};

/**
 * A site path that is safe to open after signing in. Anything that is not a
 * path on this site (another origin, a scheme-relative address), the public
 * home page and the sign-in screens themselves fall back to the app.
 */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value) return APP_BASE;
  let url: URL;
  try {
    url = new URL(value, window.location.origin);
  } catch {
    return APP_BASE;
  }
  if (url.origin !== window.location.origin) return APP_BASE;
  const path = `${url.pathname}${url.search}`;
  if (url.pathname === "/" || url.pathname.startsWith("/oauth/")) return APP_BASE;
  if (url.pathname === `${APP_BASE}/login`) return APP_BASE;
  return path;
}

/**
 * Where the hosted sign-in starts. Once Fish Audio has confirmed who is
 * signing in, the browser comes back to `/oauth/callback` and then to `returnTo`.
 */
export function hostedSignInUrl(returnTo: string): string {
  return `${buildApiUrl(API_BASE_URL, OAUTH_START_PATH)}?return_to=${encodeURIComponent(safeReturnTo(returnTo))}`;
}

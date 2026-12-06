import type { Capabilities } from "./api";
import { isDemoBuild, isDemoMode } from "./demo-mode";
import { APP_BASE, navigateSite } from "./router";
import { browser, hostedSignInUrl } from "./sign-in";

/** The project's public repository. */
export const GITHUB_URL = "https://github.com/fishaudio/fish-line";

/** True when this server signs people in with a Fish Audio account. */
export function usesHostedSignIn(capabilities: Capabilities | undefined): boolean {
  return capabilities?.auth_mode === "saas_auth" || capabilities?.auth_mode === "fish_oauth";
}

/** Opens the app. Someone who is not signed in meets the sign-in screen there. */
export function openApp(): void {
  navigateSite(APP_BASE);
}

/**
 * Starts signing in from a public page. Hosted lines go straight to Fish Audio
 * and come back to the app; a self-hosted server asks for its token in the app.
 */
export function startSignIn(capabilities: Capabilities | undefined): void {
  if (usesHostedSignIn(capabilities) && !isDemoMode()) {
    browser.assign(hostedSignInUrl(APP_BASE));
    return;
  }
  openApp();
}

/** Opens the app with sample data. On a regular build that is a fresh page load with `?demo=1`. */
export function tryDemo(): void {
  if (isDemoBuild() || isDemoMode()) openApp();
  else browser.assign(`${APP_BASE}?demo=1`);
}

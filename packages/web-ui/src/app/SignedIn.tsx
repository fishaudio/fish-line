import { Spinner } from "@fishaudio/design/spinner";
import { lazy, type ReactNode, Suspense, useEffect } from "react";

import { BrandMark } from "../components/brand";
import { useTranslation } from "../i18n";
import type { Capabilities, MeResponse } from "../lib/api";
import { useCallDetail, useCapabilities, useContactNames, useMe } from "../lib/queries";
import { navigate } from "../lib/router";
import { callIdentity } from "../pages/calls/call-display";
import { AppShell, type ShellCrumb } from "./AppShell";
import { RouteBoundary } from "./RouteBoundary";
import { NAV_LABEL, navKeyOf, type Route } from "./routes";

const CallsPage = lazy(() =>
  import("../pages/calls/CallsPage").then((m) => ({ default: m.CallsPage })),
);
const VoicePage = lazy(() =>
  import("../pages/voice/VoicePage").then((m) => ({ default: m.VoicePage })),
);
const NumbersPage = lazy(() =>
  import("../pages/numbers/NumbersPage").then((m) => ({ default: m.NumbersPage })),
);
const ScreeningPage = lazy(() =>
  import("../pages/screening/ScreeningPage").then((m) => ({ default: m.ScreeningPage })),
);
const ProfilePage = lazy(() =>
  import("../pages/profile/ProfilePage").then((m) => ({ default: m.ProfilePage })),
);

export function Splash({ message }: { message: string }) {
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-semantic-v2-background-default">
      <BrandMark size={40} className="rounded-fish-lg" />
      <p
        role="status"
        className="flex items-center gap-2 font-description text-sm leading-5 text-semantic-v2-text-description"
      >
        <Spinner size="14" />
        {message}
      </p>
    </div>
  );
}

/** Holds the page area while a screen's chunk loads, so the shell does not jump. */
export function PageLoading() {
  const { t } = useTranslation("common");
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center pb-3 pr-3 max-md:pl-3">
      <Spinner size="20" label={t("loading")} />
    </div>
  );
}

export function ConnectionProblem({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation("common");
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-semantic-v2-background-default px-6 text-center">
      <BrandMark size={40} className="rounded-fish-lg" />
      <h1 className="font-heading text-head-4 text-semantic-v2-text-title">
        {t("connectionError.title")}
      </h1>
      <p className="max-w-sm font-description text-sm leading-5 text-semantic-v2-text-description">
        {t("connectionError.description")}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="font-heading text-sm font-medium text-semantic-v2-text-title underline underline-offset-4"
      >
        {t("actions.tryAgain")}
      </button>
    </div>
  );
}

const CALLS_CRUMB: ShellCrumb = { label: NAV_LABEL.calls, to: "/calls" };

/** The top bar title is the page heading; pages inside a section show the section before it. */
function useTitle(route: Route): { title: string; parent?: ShellCrumb } {
  const { t } = useTranslation("nav");
  const nameOf = useContactNames();
  const detail = useCallDetail(route.name === "call" ? route.id : null);
  const key = navKeyOf(route);
  if (route.name === "call-new") return { title: t("newCall"), parent: CALLS_CRUMB };
  if (route.name === "call") {
    if (!detail.data) return { title: t("calls") };
    return { title: callIdentity(detail.data, nameOf).title, parent: CALLS_CRUMB };
  }
  return { title: key ? t(key) : t("brand") };
}

export interface SignedInOverrideContext {
  route: Exclude<Route, { name: "login" }>;
  me: MeResponse;
  capabilities: Capabilities | undefined;
  /** The default shared screen for this route, so an override can wrap it cleanly. */
  defaultPage: ReactNode;
}

export interface SignedInProps {
  route: Exclude<Route, { name: "login" }>;
  onSignOut: () => void;
  /**
   * Optional override hook so a downstream launcher (such as a hosted cloud app)
   * can replace or wrap any individual page cleanly without forking the shared shell.
   * Return `undefined` to fall through to `defaultPage`.
   */
  renderPage?: (ctx: SignedInOverrideContext) => ReactNode | undefined;
}

export function SignedIn({ route, onSignOut, renderPage }: SignedInProps) {
  const { t } = useTranslation("common");
  const me = useMe().data!;
  const capabilities = useCapabilities().data;
  const { title, parent } = useTitle(route);

  const needsSetup =
    me.user.onboarding_status === "pending" && !me.user.default_voice_id && me.numbers.length === 0;

  useEffect(() => {
    if (route.name === "home") navigate(needsSetup ? "/voice" : "/calls", { replace: true });
    if (route.name === "not-found") navigate("/calls", { replace: true });
  }, [route.name, needsSetup]);

  if (route.name === "home" || route.name === "not-found") {
    return <Splash message={t("splash.openingLine")} />;
  }

  const defaultPage = (
    <>
      {/* One element for the three calls routes: the list keeps its scroll and filters. */}
      {route.name === "calls" || route.name === "call-new" || route.name === "call" ? (
        <CallsPage
          me={me}
          selection={
            route.name === "call"
              ? { kind: "call", id: route.id }
              : { kind: route.name === "call-new" ? "new" : "auto" }
          }
        />
      ) : null}
      {route.name === "voice" ? <VoicePage me={me} capabilities={capabilities} /> : null}
      {route.name === "numbers" ? <NumbersPage me={me} /> : null}
      {route.name === "screening" ? <ScreeningPage me={me} /> : null}
      {route.name === "profile" ? <ProfilePage /> : null}
    </>
  );

  const customPage = renderPage?.({ route, me, capabilities, defaultPage });

  return (
    <AppShell
      me={me}
      capabilities={capabilities}
      active={navKeyOf(route)}
      title={title}
      parent={parent}
      currentCallId={route.name === "call" ? route.id : null}
      onSignOut={onSignOut}
    >
      <RouteBoundary resetKey={navKeyOf(route) ?? route.name}>
        <Suspense fallback={<PageLoading />}>
          {customPage !== undefined ? customPage : defaultPage}
        </Suspense>
      </RouteBoundary>
    </AppShell>
  );
}

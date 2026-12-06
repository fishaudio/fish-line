import {
  ApiError,
  APP_BASE,
  ConnectionProblem,
  DevicePage,
  LoginPage,
  logout,
  navigate,
  navigateSite,
  queryKeys,
  resolveEntry,
  RouteBoundary,
  SESSION_ENDED_EVENT,
  SignedIn,
  Splash,
  useCapabilities,
  useMe,
  useSiteLocation,
  useTranslation,
} from "@fish-line/web-ui";
import { useQueryClient } from "@tanstack/react-query";
import { Suspense, useEffect } from "react";

/**
 * Open-source self-host web launcher.
 *
 * `/` renders the self-hosted Admin Token sign-in screen (and redirects straight
 * to `/app` once signed in). `/app/*` mounts the shared Fish Line workspace, and
 * `/device` handles CLI terminal authorization.
 */
export function SelfHostApp() {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const { pathname, params } = useSiteLocation();
  const entry = resolveEntry(pathname);
  const capabilities = useCapabilities();
  const me = useMe();

  const unknown = entry.kind === "unknown" || entry.kind === "oauth-callback";
  useEffect(() => {
    if (unknown) navigateSite("/", { replace: true });
  }, [unknown]);

  const signedIn = Boolean(me.data);
  const onSignInScreen = entry.kind === "app" && entry.route.name === "login";
  const onRoot = entry.kind === "landing";

  useEffect(() => {
    if (signedIn && (onSignInScreen || onRoot)) {
      navigateSite(APP_BASE, { replace: true });
    }
  }, [signedIn, onSignInScreen, onRoot]);

  useEffect(() => {
    let resetting = false;
    const onSessionEnded = () => {
      if (resetting) return;
      resetting = true;
      queryClient.removeQueries({
        predicate: (query) => query.queryKey[0] !== "me" && query.queryKey[0] !== "capabilities",
      });
      void queryClient.resetQueries({ queryKey: queryKeys.me }).finally(() => {
        resetting = false;
      });
    };
    window.addEventListener(SESSION_ENDED_EVENT, onSessionEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onSessionEnded);
  }, [queryClient]);

  const handleSignedIn = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.me });
  };

  const handleSignOut = async () => {
    try {
      await logout();
    } catch {
      // The session may already be gone; return to sign-in either way.
    }
    queryClient.clear();
    navigate("/login");
  };

  if (unknown) return <Splash message={t("splash.opening")} />;
  if (me.isPending) return <Splash message={t("splash.connecting")} />;

  if (!me.data) {
    const unauthorized = me.error instanceof ApiError && me.error.status === 401;
    if (me.isError && !unauthorized && !onSignInScreen && capabilities.isError) {
      return (
        <ConnectionProblem
          onRetry={() => {
            void capabilities.refetch();
            void me.refetch();
          }}
        />
      );
    }
    // The open-source launcher only authenticates with a server admin token (even in demo preview).
    const selfHostCaps = {
      ...(capabilities.data ?? {
        has_onboarding_number: false,
        onboarding_dial_in_e164: null,
        billing_enabled: false,
        supported_languages: ["en" as const, "es" as const],
      }),
      deployment_mode: "self_host" as const,
      auth_mode: "local_token" as const,
    };
    return (
      <RouteBoundary resetKey="login">
        <Suspense fallback={<Splash message={t("splash.connecting")} />}>
          <LoginPage
            capabilities={selfHostCaps}
            returning={entry.kind === "device" ? "device" : null}
            onSignedIn={handleSignedIn}
          />
        </Suspense>
      </RouteBoundary>
    );
  }

  if (entry.kind === "landing") return <Splash message={t("splash.openingLine")} />;

  if (entry.kind === "device") {
    return (
      <RouteBoundary resetKey="device">
        <Suspense fallback={<Splash message={t("splash.openingLine")} />}>
          <DevicePage me={me.data} initialCode={params.get("code") ?? ""} />
        </Suspense>
      </RouteBoundary>
    );
  }

  if (entry.route.name === "login") return <Splash message={t("splash.openingLine")} />;

  return <SignedIn route={entry.route} onSignOut={handleSignOut} />;
}

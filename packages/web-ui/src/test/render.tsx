import { NotificationToaster } from "@fishaudio/design/notification-toast";
import { TooltipProvider } from "@fishaudio/design/tooltip";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { render, type RenderResult } from "@testing-library/react";
import { type ReactElement, Suspense, useEffect } from "react";

import { RouteBoundary } from "../app/RouteBoundary";
import { resolveEntry } from "../app/routes";
import { ConnectionProblem, SignedIn, Splash } from "../app/SignedIn";
import { resetDemo } from "../demo/backend";
import { fishLineI18n, I18nextProvider } from "../i18n";
import { ApiError, logout } from "../lib/api";
import { setDemoModeForTests } from "../lib/demo-mode";
import { queryKeys, useCapabilities, useMe } from "../lib/queries";
import { APP_BASE, appPath, navigate, navigateSite, setRouterModeForTests, useSiteLocation } from "../lib/router";
import { DevicePage } from "../pages/auth/DevicePage";
import { LoginPage } from "../pages/auth/LoginPage";

function createClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false, gcTime: 0 },
      mutations: { networkMode: "always" },
    },
  });
}

export function TestProviders({
  client,
  children,
}: {
  client: QueryClient;
  children: ReactElement;
}) {
  return (
    <I18nextProvider i18n={fishLineI18n}>
      <QueryClientProvider client={client}>
        <TooltipProvider delayDuration={0}>
          {children}
          <NotificationToaster />
        </TooltipProvider>
      </QueryClientProvider>
    </I18nextProvider>
  );
}

/**
 * Switches the app to the in-memory demo backend with freshly seeded sample
 * data and opens a page of the site (`/`, `/device?code=...`, `/app/calls`).
 * As in the demo build, the address lives in the URL fragment. Pair with
 * `leaveDemo()` in `afterEach`.
 */
export function enterDemoAt(sitePath: string): void {
  setDemoModeForTests(true);
  setRouterModeForTests("hash");
  resetDemo();
  window.location.hash = `#${sitePath}`;
}

/** `enterDemoAt` for a screen of the app: `enterDemo("/voice")` opens `/app/voice`. */
export function enterDemo(route = "/"): void {
  enterDemoAt(appPath(route));
}

export function leaveDemo(): void {
  setDemoModeForTests(null);
  setRouterModeForTests(null);
  window.history.replaceState(null, "", "/");
}

/**
 * For tests of the real transport: the network is whatever the test stubs, and
 * the address is a real path as on a deployment.
 */
export function useRealServerAt(sitePath: string): void {
  setDemoModeForTests(false);
  setRouterModeForTests("history");
  window.history.replaceState(null, "", sitePath);
}

function TestWorkspaceApp() {
  const queryClient = useQueryClient();
  const { pathname, params } = useSiteLocation();
  const entry = resolveEntry(pathname);
  const capabilities = useCapabilities();
  const me = useMe();

  const signedIn = Boolean(me.data);
  const onLogin = entry.kind === "app" && entry.route.name === "login";
  useEffect(() => {
    if (signedIn && (onLogin || entry.kind === "landing")) navigateSite(APP_BASE, { replace: true });
  }, [signedIn, onLogin, entry.kind]);

  if (me.isPending) return <Splash message="Connecting to Fish Line" />;
  if (!me.data) {
    const unauthorized = me.error instanceof ApiError && me.error.status === 401;
    if (me.isError && !unauthorized && capabilities.isError) {
      return <ConnectionProblem onRetry={() => void me.refetch()} />;
    }
    return (
      <RouteBoundary resetKey="login">
        <Suspense fallback={<Splash message="Connecting to Fish Line" />}>
          <LoginPage
            capabilities={capabilities.data}
            returning={entry.kind === "device" ? "device" : null}
            onSignedIn={async () => {
              await queryClient.invalidateQueries({ queryKey: queryKeys.me });
            }}
          />
        </Suspense>
      </RouteBoundary>
    );
  }
  if (entry.kind === "device") {
    return <DevicePage me={me.data} initialCode={params.get("code") ?? ""} />;
  }
  if (entry.kind !== "app" || entry.route.name === "login") {
    return <Splash message="Opening your line" />;
  }
  return (
    <SignedIn
      route={entry.route}
      onSignOut={async () => {
        try {
          await logout();
        } catch {
          // ignore
        }
        queryClient.clear();
        navigate("/login");
      }}
    />
  );
}

/** Renders the shared app workspace (auth gate, shell and routed screens) for package tests. */
export function renderApp(): RenderResult & { client: QueryClient } {
  const client = createClient();
  const result = render(
    <TestProviders client={client}>
      <TestWorkspaceApp />
    </TestProviders>,
  );
  return { ...result, client };
}

/** Renders one screen or component with the providers it needs. */
export function renderWithProviders(ui: ReactElement): RenderResult & { client: QueryClient } {
  const client = createClient();
  const result = render(<TestProviders client={client}>{ui}</TestProviders>);
  return { ...result, client };
}

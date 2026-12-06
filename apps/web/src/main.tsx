import "@fontsource-variable/geist-mono";
import "@fontsource-variable/onest";
import "@fontsource/lato/400.css";
import "@fontsource/lato/700.css";
import "./index.css";

import { fishLineI18n, I18nextProvider } from "@fish-line/web-ui/i18n";
import { NotificationToaster } from "@fishaudio/design/notification-toast";
import { TooltipProvider } from "@fishaudio/design/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { SelfHostApp } from "./app/SelfHostApp";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false },
    mutations: { networkMode: "always" },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nextProvider i18n={fishLineI18n}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={200}>
          <SelfHostApp />
          <NotificationToaster />
        </TooltipProvider>
      </QueryClientProvider>
    </I18nextProvider>
  </StrictMode>,
);

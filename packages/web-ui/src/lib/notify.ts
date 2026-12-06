import { showNotificationToast } from "@fishaudio/design/notification-toast";

import { errorMessage } from "./format";

/** Toasts through the one mounted `NotificationToaster`. Keep messages short and in sentence case. */
export const notify = {
  success(message: string): void {
    showNotificationToast({ message, variant: "success" });
  },
  info(message: string): void {
    showNotificationToast({ message, variant: "info" });
  },
  error(error: unknown, fallback = "Something went wrong. Try again."): void {
    showNotificationToast({
      message: typeof error === "string" ? error : errorMessage(error, fallback),
      variant: "error",
      duration: 5000,
    });
  },
};

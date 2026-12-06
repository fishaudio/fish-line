import { createContext } from "react";

/**
 * The page name the app shell shows in its top bar, which is the page's
 * heading. Screens read it so they do not repeat the same title inside the
 * sheet. `null` when a screen is rendered without the shell.
 */
export const ShellTitleContext = createContext<string | null>(null);

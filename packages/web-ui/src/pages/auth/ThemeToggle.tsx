import { Button } from "@fishaudio/design/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@fishaudio/design/tooltip";
import { Moon, Sun } from "lucide-react";

import { useTheme } from "../../lib/theme";

/** The same theme switch as the app's top bar, for the screens that render without the shell. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="32"
          iconOnly
          aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
          className={className}
          onClick={toggle}
        >
          {dark ? <Sun /> : <Moon />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{dark ? "Light theme" : "Dark theme"}</TooltipContent>
    </Tooltip>
  );
}

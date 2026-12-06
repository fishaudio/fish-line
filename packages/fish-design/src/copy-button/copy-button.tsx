import { Check, Copy } from "lucide-react";
import * as React from "react";

import { Button, type ButtonProps } from "../button/button";
import { useComponentConfig } from "../system/theme";

/**
 * Copy text to the clipboard and report it for a moment, after MUI's
 * `useClipboardCopy` and Mantine's `useClipboard`: `copied` is true for
 * `timeout` ms after a successful copy, a new copy restarts the wait, and
 * the timer is cleared on unmount. `copy` resolves to whether it worked; a
 * refused or unsupported copy sets `error` and calls `onError`.
 */
export function useClipboard({
  timeout = 2000,
  onError,
}: { timeout?: number; onError?: (error: Error) => void } = {}) {
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<Error | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const reportError = React.useRef(onError);
  React.useEffect(() => {
    reportError.current = onError;
  });

  React.useEffect(() => () => clearTimeout(timer.current), []);

  const copy = React.useCallback(
    async (value: string) => {
      clearTimeout(timer.current);
      try {
        if (!navigator.clipboard)
          throw new Error("navigator.clipboard is not supported");
        await navigator.clipboard.writeText(value);
      } catch (cause) {
        const failure =
          cause instanceof Error ? cause : new Error(String(cause));
        setCopied(false);
        setError(failure);
        reportError.current?.(failure);
        return false;
      }
      setError(null);
      setCopied(true);
      timer.current = setTimeout(() => setCopied(false), timeout);
      return true;
    },
    [timeout],
  );

  return { copy, copied, error };
}

export interface CopyButtonProps extends Omit<
  ButtonProps,
  "value" | "asChild" | "loading" | "iconRight" | "onCopy"
> {
  /** The text written to the clipboard. */
  value: string;
  /** How long the copied state shows, in ms. */
  timeout?: number;
  /**
   * Shown while copied: the label of a text button, the accessible name of
   * an icon-only one. Defaults to the theme's, then "Copied".
   */
  copiedLabel?: string;
  /** After a successful copy, for a toast or tracking. Replaces the native `copy` event handler, which a button has no use for. */
  onCopy?: (value: string) => void;
  /** When the browser refuses the copy or has no clipboard. */
  onCopyError?: (error: Error) => void;
}

export interface CopyButtonThemeConfig {
  defaultProps?: Pick<
    CopyButtonProps,
    "variant" | "size" | "timeout" | "copiedLabel"
  >;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    CopyButton?: CopyButtonThemeConfig;
  }
}

/**
 * A Button that copies `value`. Without children it is icon-only and needs
 * an `aria-label`; with children the copy icon leads the label. The icon
 * turns into a check while copied.
 */
const CopyButton = React.forwardRef<HTMLButtonElement, CopyButtonProps>(
  function CopyButton(props, ref) {
    const config = useComponentConfig("CopyButton");
    const {
      value,
      timeout = config.defaultProps?.timeout ?? 2000,
      copiedLabel = config.defaultProps?.copiedLabel ?? "Copied",
      onCopy,
      onCopyError,
      variant = config.defaultProps?.variant ?? "ghost",
      size = config.defaultProps?.size ?? "xs",
      iconLeft,
      children,
      onClick,
      "aria-label": ariaLabel,
      ...rest
    } = props;
    const { copy, copied } = useClipboard({ timeout, onError: onCopyError });
    const iconOnly = children == null;
    const icon = copied ? <Check /> : (iconLeft ?? <Copy />);

    return (
      <Button
        {...rest}
        ref={ref}
        variant={variant}
        size={size}
        iconOnly={iconOnly}
        iconLeft={iconOnly ? undefined : icon}
        aria-label={iconOnly && copied ? copiedLabel : ariaLabel}
        data-copy-state={copied ? "copied" : "idle"}
        onClick={async (event) => {
          onClick?.(event);
          if (event.defaultPrevented) return;
          if (await copy(value)) onCopy?.(value);
        }}
      >
        {iconOnly ? icon : copied ? copiedLabel : children}
      </Button>
    );
  },
);

export { CopyButton };

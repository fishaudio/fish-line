import { cn } from "@fishaudio/design/cn";
import { Label } from "@fishaudio/design/label";
import { type ReactNode, useId } from "react";

/**
 * One form field outside react-hook-form: label, control, then a hint or an
 * error line. The render prop receives the ids to wire onto the control.
 */
export function Field({
  label,
  hint,
  error,
  optional = false,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  className?: string;
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
}) {
  const id = useId();
  const captionId = `${id}-caption`;
  const hasCaption = Boolean(error || hint);
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <Label htmlFor={id} annotation={optional ? "Optional" : undefined}>
        {label}
      </Label>
      {children({ id, describedBy: hasCaption ? captionId : undefined, invalid: Boolean(error) })}
      {error ? (
        <p
          id={captionId}
          role="alert"
          className="font-description text-xs leading-4 text-semantic-v2-status-danger-foreground"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={captionId} className="font-description text-xs leading-4 text-semantic-v2-text-description">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

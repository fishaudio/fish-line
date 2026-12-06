import { Input, InputSlot, type InputProps } from "@fishaudio/design/input";
import { Eye, EyeOff } from "lucide-react";
import type { Ref } from "react";

// Mirrors the design system's own in-field clear button.
const toggle = [
  "flex size-6 items-center justify-center rounded-full text-semantic-v2-text-helper",
  "transition-colors duration-fast motion-reduce:transition-none",
  "hover:bg-semantic-v2-fill-weak hover:text-semantic-v2-text-title",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-semantic-v2-border-inputFocus",
].join(" ");

/**
 * The last four digits of a Social Security number. Masked from the first
 * paint, so the value is never on screen unless the owner asks to see it.
 */
export function SsnInput({
  revealed,
  onRevealedChange,
  ref,
  ...props
}: Omit<InputProps, "type" | "children" | "inputMode" | "maxLength"> & {
  revealed: boolean;
  onRevealedChange: (revealed: boolean) => void;
  ref?: Ref<HTMLInputElement>;
}) {
  return (
    <Input
      {...props}
      ref={ref}
      type={revealed ? "text" : "password"}
      inputMode="numeric"
      maxLength={4}
      autoComplete="off"
      // Not a sign-in password: keep password managers from offering to save or fill it.
      data-1p-ignore=""
      data-lpignore="true"
      data-form-type="other"
      classNames={{ input: "font-code tabular-nums" }}
    >
      <InputSlot>
        <button
          type="button"
          aria-label={revealed ? "Hide last 4 of SSN" : "Show last 4 of SSN"}
          onClick={() => onRevealedChange(!revealed)}
          className={toggle}
        >
          {revealed ? (
            <EyeOff aria-hidden="true" className="size-4" />
          ) : (
            <Eye aria-hidden="true" className="size-4" />
          )}
        </button>
      </InputSlot>
    </Input>
  );
}

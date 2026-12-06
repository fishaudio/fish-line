import { formatPhoneInternational } from "../../lib/format";

export { parsePhone } from "../../lib/format";

export const PHONE_FORMAT_HINT =
  "Enter the full number with its area code, for example (415) 555-0123.";

/** How a saved number is shown inside an editable field. */
export function phoneFieldValue(e164: string | null | undefined): string {
  return e164 ? formatPhoneInternational(e164) : "";
}

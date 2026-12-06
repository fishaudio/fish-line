const CODE_LENGTH = 8;
const GROUP_LENGTH = 4;

/**
 * Turns whatever is typed or pasted into the shape `fish-line login` prints:
 * letters and digits only, upper case, a dash after the fourth (`ABCD-1234`).
 * The dash appears with the fifth character, so deleting backwards never gets stuck on it.
 */
export function formatDeviceCode(input: string): string {
  const chars = input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, CODE_LENGTH);
  if (chars.length <= GROUP_LENGTH) return chars;
  return `${chars.slice(0, GROUP_LENGTH)}-${chars.slice(GROUP_LENGTH)}`;
}

export function isDeviceCode(code: string): boolean {
  return /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code);
}

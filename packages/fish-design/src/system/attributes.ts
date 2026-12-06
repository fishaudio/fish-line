/**
 * For a control that may render inside its own label row (Checkbox,
 * RadioGroupItem): `data-*` attributes and `style` describe the rendered
 * root, everything else (Radix value props, id, ARIA, events) belongs to the
 * control. Without a label the two are the same element.
 */
export function splitRootAttributes<T extends Record<string, unknown>>(
  props: T,
) {
  const root: Record<string, unknown> = {};
  const control: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("data-") || key === "style") root[key] = value;
    else control[key] = value;
  }
  return { root, control: control as T };
}

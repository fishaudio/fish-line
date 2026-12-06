import * as React from "react";

/** The lucide `loader-circle` arc: the glyph `Loader2`, `Icons.spinner` and the inline Button and Switch spinners drew. */
export const SPINNER_ARC = "M21 12a9 9 0 1 1-6.219-8.56";

export interface SpinnerGlyphProps extends React.ComponentPropsWithoutRef<"svg"> {
  /** Classes for the arc path (`data-slot="arc"`). */
  arcClassName?: string;
}

/**
 * The bare spinner glyph. It carries no classes of its own: the recipe that
 * renders it (Spinner's root, the `spinner` slot of Button and Switch) owns
 * size, colour and motion.
 */
export const SpinnerGlyph = React.forwardRef<SVGSVGElement, SpinnerGlyphProps>(
  function SpinnerGlyph({ arcClassName, ...props }, ref) {
    return (
      <svg
        ref={ref}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        {...props}
      >
        <path data-slot="arc" className={arcClassName} d={SPINNER_ARC} />
      </svg>
    );
  },
);

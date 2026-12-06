import * as React from "react";

import { cn } from "../system/cn";

/**
 * The design's `.file_icon`: the 60×48 drawing in the Dragger's icon slot,
 * three fanned sheets with an upload arrow on the front one. The sheets take
 * the elevated surface and `border/border`, the arrow takes `currentColor`
 * from its slot (`text/helper`), so the drawing follows both themes.
 * Decorative: the title carries the meaning.
 */
export const UploadIllustration = React.forwardRef<
  SVGSVGElement,
  React.SVGProps<SVGSVGElement>
>(function UploadIllustration({ className, ...props }, ref) {
  return (
    <svg
      ref={ref}
      viewBox="0 0 60 48"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
      className={cn("h-12 w-[60px] shrink-0", className)}
    >
      <g
        className="fill-semantic-v2-elevated-default stroke-semantic-v2-border-default"
        strokeWidth={1.5}
        strokeLinejoin="round"
      >
        <path
          transform="rotate(-10 23.7 27.7)"
          d="M12.7 10.7h17l7 7v25a2 2 0 0 1-2 2h-22a2 2 0 0 1-2-2v-30a2 2 0 0 1 2-2z"
        />
        <path
          transform="rotate(10 37.7 27.7)"
          d="M26.7 10.7h17l7 7v25a2 2 0 0 1-2 2h-22a2 2 0 0 1-2-2v-30a2 2 0 0 1 2-2z"
        />
        <path d="M19 9h18.4l7 7v28.2a2 2 0 0 1-2 2H19a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z" />
        <path d="M37.4 9v5a2 2 0 0 0 2 2h5" className="fill-none" />
      </g>
      <g
        transform="translate(23 20) scale(0.6667)"
        stroke="currentColor"
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 3v12" />
        <path d="m17 8-5-5-5 5" />
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      </g>
    </svg>
  );
});

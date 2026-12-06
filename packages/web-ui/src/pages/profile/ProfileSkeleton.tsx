import { cn } from "@fishaudio/design/cn";
import { Skeleton } from "@fishaudio/design/skeleton";

import { Section } from "../../components/page";
import { SECTIONS } from "./sections";

/** A text line of the given height, holding a narrower placeholder bar. */
function Line({ width, box = "h-5" }: { width: number; box?: string }) {
  return (
    <div className={cn("flex items-center", box)}>
      <Skeleton width={width} height={10} rounded="4" />
    </div>
  );
}

function FieldSkeleton({
  label,
  hint,
  className,
}: {
  label: number;
  /** Width of the hint line, for the fields that carry one. */
  hint?: number;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <Line width={label} />
      <Skeleton height={40} rounded="full" />
      {hint ? <Line width={hint} box="h-4" /> : null}
    </div>
  );
}

const pair = "grid grid-cols-1 gap-4 sm:grid-cols-2";

/**
 * The form's outline while the vault loads: the real headings with placeholder
 * fields of the same size, so nothing moves when the details arrive. Notes are
 * left out: whether the server stores them is only known once the profile loads.
 */
export function ProfileSkeleton() {
  return (
    <div aria-busy="true">
      <div className="flex flex-col gap-6 pb-6">
        <Section {...SECTIONS.identity}>
          <div className={pair}>
            <FieldSkeleton label={104} />
            <FieldSkeleton label={96} hint={136} />
          </div>
          <div className={pair}>
            <FieldSkeleton label={80} />
            <FieldSkeleton label={88} />
          </div>
        </Section>
        <Section {...SECTIONS.contact}>
          <div className={pair}>
            <FieldSkeleton label={40} />
            <FieldSkeleton label={96} hint={200} />
          </div>
        </Section>
        <Section {...SECTIONS.address}>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <FieldSkeleton label={96} className="col-span-full" />
            <FieldSkeleton label={32} className="col-span-2" />
            <FieldSkeleton label={36} />
            <FieldSkeleton label={56} />
          </div>
        </Section>
        <Section {...SECTIONS.accounts}>
          <div className="flex flex-col gap-1">
            <div className="hidden grid-cols-2 gap-4 sm:grid">
              <Line width={40} />
              <Line width={88} />
            </div>
            <div className="flex flex-col gap-4 sm:gap-2">
              {[0, 1, 2].map((row) => (
                <div key={row} className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-4">
                  <Skeleton height={40} rounded="full" />
                  <Skeleton height={40} rounded="full" />
                </div>
              ))}
            </div>
          </div>
          <Skeleton width={144} height={40} rounded="full" />
        </Section>
        <Section {...SECTIONS.defaults}>
          <div className="flex flex-col gap-1">
            <Line width={120} />
            <Skeleton width={164} height={40} rounded="full" />
            <Line width={208} box="h-4" />
          </div>
        </Section>
      </div>
      <p role="status" className="sr-only">
        Loading your profile
      </p>
    </div>
  );
}

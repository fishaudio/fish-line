import { Button } from "@fishaudio/design/button";

/**
 * A floating dock that appears while a form has unsaved changes. Sits at the
 * bottom of the page sheet; the page content keeps scrolling underneath.
 */
export function SaveBar({
  visible,
  saving,
  onSave,
  onDiscard,
  message = "Unsaved changes",
  saveLabel = "Save changes",
}: {
  visible: boolean;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  message?: string;
  saveLabel?: string;
}) {
  return (
    <>
      {/* Always in the page, so the bar appearing is announced. */}
      <p role="status" className="sr-only">
        {visible ? message : ""}
      </p>
      {visible ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-raised flex justify-center px-4">
          <div
            role="region"
            aria-label="Unsaved changes"
            className="pointer-events-auto flex items-center gap-3 rounded-full border border-semantic-v2-border-light bg-semantic-v2-elevated-strong py-1.5 pl-4 pr-1.5 shadow-semantic-v2-popover motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2"
          >
            <span
              aria-hidden="true"
              className="font-description text-sm leading-5 text-semantic-v2-text-body"
            >
              {message}
            </span>
            <div className="flex items-center gap-1.5">
              <Button variant="ghost" size="32" onClick={onDiscard} disabled={saving}>
                Discard
              </Button>
              <Button size="32" onClick={onSave} loading={saving}>
                {saveLabel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

import * as React from "react";

/**
 * Whether a file satisfies a native `accept` list: an extension (`.wav`), a
 * wildcard type (`audio/*`) or an exact MIME type.
 */
export function fileMatchesAccept(
  accept: string,
  file: Pick<File, "name" | "type">,
): boolean {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept.split(",").some((raw) => {
    const token = raw.trim().toLowerCase();
    if (!token) return false;
    if (token.startsWith(".")) return name.endsWith(token);
    if (token.endsWith("/*")) return type.startsWith(token.slice(0, -1));
    return type === token;
  });
}

/**
 * Only a browser-reported media kind the target does not take is refused up
 * front (a video dropped on an image slot); an unlabeled or generic type
 * goes on to the upload's own checks.
 */
export function fileRejectedByAccept(
  accept: string,
  file: { name?: string; type: string },
): boolean {
  return (
    /^(image|video|audio)\//i.test(file.type) &&
    !fileMatchesAccept(accept, { name: file.name ?? "", type: file.type })
  );
}

/** A drag that carries files, not text or an in-app item. */
export function hasDraggedFiles(event: {
  dataTransfer: DataTransfer | null;
}): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

export interface UseFileDropOptions {
  /** The native `accept` list; files it clearly refuses go to `onReject`. */
  accept?: string;
  /** Pass every dropped file (default) or only the first. */
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  onReject?: (files: File[]) => void;
}

/**
 * Drop handling for one target: `dragging` while files are over it (nested
 * elements included), `dropProps` to spread on the element. Drags without
 * files are left to the browser.
 */
export function useFileDrop({
  accept,
  multiple = true,
  disabled = false,
  onFiles,
  onReject,
}: UseFileDropOptions) {
  const [depth, setDepth] = React.useState(0);
  const dropProps = {
    onDragEnter(event: React.DragEvent) {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      setDepth((current) => current + 1);
    },
    onDragOver(event: React.DragEvent) {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = disabled ? "none" : "copy";
    },
    onDragLeave(event: React.DragEvent) {
      if (!hasDraggedFiles(event)) return;
      setDepth((current) => Math.max(0, current - 1));
    },
    onDrop(event: React.DragEvent) {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      setDepth(0);
      if (disabled) return;
      const dropped = Array.from(event.dataTransfer.files);
      const accepted = accept
        ? dropped.filter((file) => !fileRejectedByAccept(accept, file))
        : dropped;
      if (accepted.length < dropped.length)
        onReject?.(dropped.filter((file) => !accepted.includes(file)));
      if (accepted.length) onFiles(multiple ? accepted : accepted.slice(0, 1));
    },
  };
  return { dragging: depth > 0 && !disabled, dropProps };
}

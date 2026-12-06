import { LoaderCircle, Upload as UploadGlyph, X } from "lucide-react";
import * as React from "react";

import { Button } from "../button/button";
import type { SlotClasses, SlotValue } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import { UploadIllustration } from "./upload-illustration";
import {
  uploadRecipe,
  type UploadRecipeVariant,
  type UploadSlot,
} from "./upload.recipe";
import {
  fileMatchesAccept,
  fileRejectedByAccept,
  hasDraggedFiles,
  useFileDrop,
  type UseFileDropOptions,
} from "./use-file-drop";

/**
 * Augment this interface to register app-level Upload variants:
 *
 * ```ts
 * declare module "@fishaudio/design/upload" {
 *   interface UploadVariantOverrides { tile: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.Upload.variants.tile`), never at the call site.
 */
export interface UploadVariantOverrides {}

export type UploadVariant = UploadRecipeVariant | keyof UploadVariantOverrides;
export type { UploadSlot };

export interface UploadProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "title" | "onChange"
> {
  /** The design's set: `Upload / Dragger`, a full-width surface, or `Upload / Small`, a 100px tile. */
  variant?: UploadVariant;
  /** The native `accept` list; dropped files of a media kind it refuses go to `onReject`. */
  accept?: string;
  multiple?: boolean;
  /** Figma Dragger `State=disabled`: no picking, no drop, disabled copy. */
  disabled?: boolean;
  /** Figma Small `State=loading`: a spinner in the icon slot, `aria-busy`, no picking. */
  loading?: boolean;
  /** Figma Small `State=uploaded`: `children` is the preview, `onRemove` renders the remove button. */
  uploaded?: boolean;
  /** Files chosen with the picker or dropped on the surface, first one only unless `multiple`. */
  onFiles?: (files: File[]) => void;
  /** Dropped files `accept` clearly refuses (a video on an image slot). */
  onReject?: (files: File[]) => void;
  /** The remove button of the uploaded state. */
  onRemove?: () => void;
  /** Accessible name of the remove button; apps localise it through `components.Upload.defaultProps`. */
  removeLabel?: string;
  /** Figma `Text`. */
  title?: React.ReactNode;
  /** Figma `Description`. */
  description?: React.ReactNode;
  /**
   * The icon slot: omitted renders the design's drawing (Dragger) or the upload
   * glyph (Small), a node renders that node, `null` renders no slot.
   */
  icon?: React.ReactNode;
  /** Figma `button group` slot (`Group button` on when present); a function receives `openFilePicker`. */
  actions?: React.ReactNode | ((openFilePicker: () => void) => React.ReactNode);
  /** `aria-label` of the native file input; without it the input is labelled by `title`. */
  inputAriaLabel?: string;
  /** Replaces the icon, text and actions body; with `uploaded`, the preview that fills the tile. */
  children?: React.ReactNode;
  /** Per-slot class overrides. `className` targets the root (the surface). */
  classNames?: SlotClasses<UploadSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<UploadSlot>;
}

export interface UploadThemeConfig {
  defaultProps?: Pick<UploadProps, "variant" | "removeLabel">;
  classNames?: SlotClasses<UploadSlot>;
  /** Classes for variants registered through `UploadVariantOverrides`. */
  variants?: Partial<
    Record<keyof UploadVariantOverrides, SlotValue<UploadSlot>>
  >;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Upload?: UploadThemeConfig;
  }
}

/** Controls inside the surface keep their own click; the surface opens the picker for clicks beside them. */
const CONTROLS =
  "button, a, input, select, textarea, [role='button'], [role='link'], [contenteditable='true']";

const Upload = React.forwardRef<HTMLDivElement, UploadProps>(
  function Upload(props, ref) {
    const config = useComponentConfig("Upload");
    const {
      variant = config.defaultProps?.variant ?? "dragger",
      accept,
      multiple = false,
      disabled = false,
      loading = false,
      uploaded = false,
      onFiles,
      onReject,
      onRemove,
      removeLabel = config.defaultProps?.removeLabel ?? "Remove",
      title,
      description,
      icon: iconProp,
      actions,
      inputAriaLabel,
      className,
      classNames,
      override,
      children,
      onClick,
      ...rest
    } = props;
    const inputRef = React.useRef<HTMLInputElement>(null);
    const titleId = React.useId();
    const inert = disabled || loading;
    const { dragging, dropProps } = useFileDrop({
      accept,
      multiple,
      disabled: inert,
      onFiles: (files) => onFiles?.(files),
      onReject,
    });
    const openFilePicker = React.useCallback(() => {
      if (!inert) inputRef.current?.click();
    }, [inert]);

    const classes = uploadRecipe(
      {
        variant: variant as UploadRecipeVariant,
        dragging,
        loading,
        disabled,
        uploaded,
      },
      {
        extend: config.variants
          ? {
              variant: config.variants as Record<string, SlotValue<UploadSlot>>,
            }
          : undefined,
        classNames: {
          ...config.classNames,
          ...classNames,
          root: [config.classNames?.root, classNames?.root, className]
            .filter(Boolean)
            .join(" "),
        },
        override,
      },
    );

    const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
      onClick?.(event);
      if (
        event.defaultPrevented ||
        inert ||
        (event.target instanceof Element && event.target.closest(CONTROLS))
      )
        return;
      openFilePicker();
    };

    const icon =
      iconProp !== undefined ? (
        iconProp
      ) : variant === "small" ? (
        <UploadGlyph aria-hidden="true" className="size-6" />
      ) : (
        <UploadIllustration />
      );
    const hasTitle = !uploaded && children == null && title != null;
    const body = uploaded ? (
      <div data-slot="preview" className={classes.preview}>
        {children}
      </div>
    ) : (
      (children ?? (
        <>
          {icon != null && icon !== false ? (
            <span data-slot="icon" aria-hidden="true" className={classes.icon}>
              {loading ? (
                <LoaderCircle data-slot="spinner" className={classes.spinner} />
              ) : (
                icon
              )}
            </span>
          ) : null}
          {title != null || description != null ? (
            <div data-slot="text" className={classes.text}>
              {title != null ? (
                <span id={titleId} data-slot="title" className={classes.title}>
                  {title}
                </span>
              ) : null}
              {description != null ? (
                <span data-slot="description" className={classes.description}>
                  {description}
                </span>
              ) : null}
            </div>
          ) : null}
          {actions != null ? (
            <div data-slot="actions" className={classes.actions}>
              {typeof actions === "function"
                ? actions(openFilePicker)
                : actions}
            </div>
          ) : null}
        </>
      ))
    );

    return (
      <div
        {...rest}
        {...dropProps}
        ref={ref}
        data-fish-component="Upload"
        data-variant={variant}
        data-state={loading ? "loading" : uploaded ? "uploaded" : undefined}
        data-dragging={dragging || undefined}
        data-disabled={disabled || undefined}
        aria-busy={loading || undefined}
        className={classes.root}
        onClick={handleClick}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={inert}
          aria-label={inputAriaLabel}
          aria-labelledby={
            inputAriaLabel == null && hasTitle ? titleId : undefined
          }
          data-slot="input"
          className={classes.input}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            // Choosing the same file again fires change again.
            event.target.value = "";
            if (files.length) onFiles?.(multiple ? files : files.slice(0, 1));
          }}
        />
        {body}
        {uploaded && onRemove ? (
          <Button
            variant="opacity"
            size="24"
            iconOnly
            aria-label={removeLabel}
            data-slot="remove"
            className={classes.remove}
            onClick={onRemove}
          >
            <X />
          </Button>
        ) : null}
      </div>
    );
  },
);

/**
 * Figma `Upload / Basic`'s `Uploaded` slot: the column of uploaded-file rows
 * under a Dragger, 8px apart. Rows are caller content (a file row, a
 * preview); the composition is a column with the same 8px gap between the
 * Dragger and this slot.
 */
const UploadUploaded = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(function UploadUploaded({ className, ...rest }, ref) {
  const config = useComponentConfig("Upload");
  const classes = uploadRecipe(
    {},
    {
      classNames: {
        uploaded: [config.classNames?.uploaded, className]
          .filter(Boolean)
          .join(" "),
      },
    },
  );
  return (
    <div
      {...rest}
      ref={ref}
      data-fish-component="UploadUploaded"
      data-slot="uploaded"
      className={classes.uploaded}
    />
  );
});

export interface FileUploadProps extends Omit<
  UploadProps,
  "variant" | "onFiles"
> {
  /** Ignored: Upload always takes drops. */
  dropable?: boolean;
  onChange?: (files: File[]) => void;
}

/**
 * @deprecated The former file-upload dragger. Use
 * `Upload` with `onFiles`, `title` and `description`; its children were a
 * hand-laid text column, which now renders as the custom body.
 */
const FileUpload = React.forwardRef<HTMLDivElement, FileUploadProps>(
  function FileUpload({ dropable: _dropable, onChange, ...props }, ref) {
    return (
      <Upload
        {...props}
        ref={ref}
        variant="dragger"
        onFiles={(files) => onChange?.(files)}
      />
    );
  },
);

export {
  fileMatchesAccept,
  fileRejectedByAccept,
  FileUpload,
  hasDraggedFiles,
  Upload,
  UploadIllustration,
  uploadRecipe,
  UploadUploaded,
  useFileDrop,
  type UseFileDropOptions,
};

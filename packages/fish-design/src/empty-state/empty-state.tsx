import * as React from "react";

import type { SlotClasses, SlotValue } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import { EmptyStateIllustration } from "./empty-state-illustration";
import {
  emptyStateRecipe,
  type EmptyStateRecipeVariant,
  type EmptyStateSlot,
} from "./empty-state.recipe";

/**
 * Augment this interface to register app-level Empty State variants:
 *
 * ```ts
 * declare module "@fishaudio/design/empty-state" {
 *   interface EmptyStateVariantOverrides { dense: true; compact: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.EmptyState.variants.dense`), never at the call site.
 */
export interface EmptyStateVariantOverrides {}

export type EmptyStateVariant =
  | EmptyStateRecipeVariant
  | keyof EmptyStateVariantOverrides;
export type { EmptyStateSlot };

export interface EmptyStateProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "title"
> {
  /** The design's master is `default`; apps register densities through `EmptyStateVariantOverrides`. */
  variant?: EmptyStateVariant;
  /**
   * Figma `.empty`: omitted renders the package drawing, a node renders that
   * node in the same slot, `null` or `false` renders no slot.
   */
  illustration?: React.ReactNode;
  /** Head/Heading 3, an `h2`. */
  title: React.ReactNode;
  /** Figma `description`: Description/14Regular, a `p`; omitted renders no element. */
  description?: React.ReactNode;
  /** Figma `button group` slot: one or more Buttons in a wrapping row; omitted renders no slot. */
  action?: React.ReactNode;
  /** Per-slot class overrides. `className` targets the root. */
  classNames?: SlotClasses<EmptyStateSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<EmptyStateSlot>;
}

export interface EmptyStateThemeConfig {
  defaultProps?: Pick<EmptyStateProps, "variant" | "illustration">;
  classNames?: SlotClasses<EmptyStateSlot>;
  /** Classes for variants registered through `EmptyStateVariantOverrides`. */
  variants?: Partial<
    Record<keyof EmptyStateVariantOverrides, SlotValue<EmptyStateSlot>>
  >;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    EmptyState?: EmptyStateThemeConfig;
  }
}

const EmptyState = React.forwardRef<HTMLDivElement, EmptyStateProps>(
  function EmptyState(props, ref) {
    const config = useComponentConfig("EmptyState");
    const {
      variant = config.defaultProps?.variant ?? "default",
      illustration: illustrationProp,
      title,
      description,
      action,
      className,
      classNames,
      override,
      ...rest
    } = props;

    // `null` (prop or theme default) means no slot; only `undefined` means the drawing.
    const themeIllustration = config.defaultProps?.illustration;
    const illustration =
      illustrationProp !== undefined ? (
        illustrationProp
      ) : themeIllustration !== undefined ? (
        themeIllustration
      ) : (
        <EmptyStateIllustration />
      );
    const classes = emptyStateRecipe(
      { variant: variant as EmptyStateRecipeVariant },
      {
        extend: config.variants
          ? {
              variant: config.variants as Record<
                string,
                SlotValue<EmptyStateSlot>
              >,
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

    return (
      <div
        role="status"
        {...rest}
        ref={ref}
        data-fish-component="EmptyState"
        data-variant={variant}
        className={classes.root}
      >
        {illustration != null && illustration !== false ? (
          <span
            data-slot="illustration"
            aria-hidden="true"
            className={classes.illustration}
          >
            {illustration}
          </span>
        ) : null}
        <div data-slot="content" className={classes.content}>
          <div data-slot="copy" className={classes.copy}>
            <h2 data-slot="title" className={classes.title}>
              {title}
            </h2>
            {description != null && description !== false ? (
              <p data-slot="description" className={classes.description}>
                {description}
              </p>
            ) : null}
          </div>
          {action != null && action !== false ? (
            <div data-slot="action" className={classes.action}>
              {action}
            </div>
          ) : null}
        </div>
      </div>
    );
  },
);

export { EmptyState, EmptyStateIllustration, emptyStateRecipe };

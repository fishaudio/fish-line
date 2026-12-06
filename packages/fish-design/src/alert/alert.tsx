import * as React from "react";

import { cn } from "../system/cn";
import type { SlotClasses, SlotValue } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  alertRecipe,
  type AlertRecipeVariant,
  type AlertSlot,
} from "./alert.recipe";

/**
 * Augment this interface to register app-level Alert variants:
 *
 * ```ts
 * declare module "@fishaudio/design/alert" {
 *   interface AlertVariantOverrides { promo: true }
 * }
 * ```
 *
 * The classes for a registered variant live in the app theme
 * (`components.Alert.variants.promo`), never at the call site.
 */
export interface AlertVariantOverrides {}

export type AlertVariant = AlertRecipeVariant | keyof AlertVariantOverrides;
export type { AlertSlot };

/**
 * @deprecated Former aliases: `destructive` and `semantic-danger` are
 * `error`, `semantic-warning` is `warning`. Still mapped for callers that
 * compute the value.
 */
export type AlertLegacyVariant =
  | "destructive"
  | "semantic-danger"
  | "semantic-warning";

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Figma `Type`. Legacy aliases are mapped, see `AlertLegacyVariant`. */
  variant?: AlertVariant | AlertLegacyVariant;
  /** Figma `Banner`: square corners and no stroke for a notice that spans its container. */
  banner?: boolean;
  /**
   * Figma `Icon`: `true` renders the variant's status glyph, a node renders
   * that icon in the 20px slot, `false` or omission renders no slot.
   */
  icon?: React.ReactNode;
  /** Per-slot class overrides for the parts rendered inside. `className` targets the root. */
  classNames?: SlotClasses<AlertSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<AlertSlot>;
}

export type AlertTitleProps = React.HTMLAttributes<HTMLHeadingElement>;
export type AlertDescriptionProps = React.HTMLAttributes<HTMLDivElement>;

export interface AlertThemeConfig {
  defaultProps?: Pick<AlertProps, "variant" | "banner" | "icon">;
  classNames?: SlotClasses<AlertSlot>;
  /** Classes for variants registered through `AlertVariantOverrides`. */
  variants?: Partial<Record<keyof AlertVariantOverrides, SlotValue<AlertSlot>>>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Alert?: AlertThemeConfig;
  }
}

const LEGACY_VARIANT: Record<AlertLegacyVariant, AlertRecipeVariant> = {
  destructive: "error",
  "semantic-danger": "error",
  "semantic-warning": "warning",
};

/** Figma `Icon / Fish / filled / info | check | warning | close`, 24px viewBox. */
const INFO =
  "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM12 10.0996C11.5029 10.0996 11.0996 10.5029 11.0996 11V16.5C11.0996 16.9971 11.5029 17.4004 12 17.4004C12.4971 17.4004 12.9004 16.9971 12.9004 16.5V11C12.9004 10.5029 12.4971 10.0996 12 10.0996ZM12 6.09961C11.5029 6.09961 11.0996 6.50294 11.0996 7C11.0996 7.49706 11.5029 7.90039 12 7.90039C12.4971 7.90039 12.9004 7.49706 12.9004 7C12.9004 6.50294 12.4971 6.09961 12 6.09961Z";
const GLYPHS: Record<string, string> = {
  default: INFO,
  info: INFO,
  success:
    "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM16.5762 8.30859C16.1943 7.99039 15.6268 8.04198 15.3086 8.42383L10.9385 13.666L8.63672 11.3633C8.28525 11.0118 7.71475 11.0118 7.36328 11.3633C7.01181 11.7148 7.01181 12.2852 7.36328 12.6367L9.97656 15.249C10.5587 15.8311 11.515 15.7877 12.042 15.1553L16.6914 9.57617C17.0096 9.19432 16.958 8.6268 16.5762 8.30859Z",
  warning:
    "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM12 16.0996C11.5029 16.0996 11.0996 16.5029 11.0996 17C11.0996 17.4971 11.5029 17.9004 12 17.9004C12.4971 17.9004 12.9004 17.4971 12.9004 17C12.9004 16.5029 12.4971 16.0996 12 16.0996ZM12 6.59961C11.5029 6.59961 11.0996 7.00294 11.0996 7.5V13C11.0996 13.4971 11.5029 13.9004 12 13.9004C12.4971 13.9004 12.9004 13.4971 12.9004 13V7.5C12.9004 7.00294 12.4971 6.59961 12 6.59961Z",
  error:
    "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2ZM15.6367 8.36328C15.2852 8.01181 14.7148 8.01181 14.3633 8.36328L12 10.7266L9.63672 8.36328C9.28525 8.01181 8.71475 8.01181 8.36328 8.36328C8.01181 8.71475 8.01181 9.28525 8.36328 9.63672L10.7266 12L8.36328 14.3633C8.01181 14.7148 8.01181 15.2852 8.36328 15.6367C8.71475 15.9882 9.28525 15.9882 9.63672 15.6367L12 13.2734L14.3633 15.6367C14.7148 15.9882 15.2852 15.9882 15.6367 15.6367C15.9882 15.2852 15.9882 14.7148 15.6367 14.3633L13.2734 12L15.6367 9.63672C15.9882 9.28525 15.9882 8.71475 15.6367 8.36328Z",
};

const AlertClassesContext = React.createContext<Record<
  AlertSlot,
  string
> | null>(null);

/** The enclosing Alert's resolved slot classes, or the recipe defaults for a part rendered on its own. */
function useAlertClasses() {
  const classes = React.useContext(AlertClassesContext);
  const config = useComponentConfig("Alert");
  return classes ?? alertRecipe({}, { classNames: config.classNames });
}

const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  function Alert(props, ref) {
    const config = useComponentConfig("Alert");
    const {
      variant: variantProp,
      banner = config.defaultProps?.banner ?? false,
      icon = config.defaultProps?.icon ?? false,
      className,
      classNames,
      override,
      children,
      ...rest
    } = props;

    const requested = variantProp ?? config.defaultProps?.variant ?? "default";
    const variant =
      requested in LEGACY_VARIANT
        ? LEGACY_VARIANT[requested as AlertLegacyVariant]
        : requested;
    const classes = alertRecipe(
      { variant: variant as AlertRecipeVariant, banner },
      {
        extend: config.variants
          ? {
              variant: config.variants as Record<string, SlotValue<AlertSlot>>,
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
      <AlertClassesContext.Provider value={classes}>
        <div
          role="alert"
          {...rest}
          ref={ref}
          data-fish-component="Alert"
          data-variant={variant}
          data-banner={banner || undefined}
          className={classes.root}
        >
          {icon ? (
            <span data-slot="icon" aria-hidden="true" className={classes.icon}>
              {icon === true ? (
                <svg viewBox="0 0 24 24" fill="currentColor" focusable="false">
                  <path d={GLYPHS[variant] ?? INFO} />
                </svg>
              ) : (
                icon
              )}
            </span>
          ) : null}
          <div data-slot="content" className={classes.content}>
            {children}
          </div>
        </div>
      </AlertClassesContext.Provider>
    );
  },
);

function alertPart<E extends HTMLElement>(
  slot: "title" | "description",
  tag: "h5" | "div",
  displayName: string,
) {
  const Part = React.forwardRef<E, React.HTMLAttributes<E>>(function AlertPart(
    { className, ...props },
    ref,
  ) {
    const classes = useAlertClasses();
    return React.createElement(tag, {
      ...props,
      ref,
      "data-slot": slot,
      className: cn(classes[slot], className),
    });
  });
  Part.displayName = displayName;
  return Part;
}

/** The title: Body/14 Medium in the variant's foreground. An `h5`, as before the migration. */
const AlertTitle = alertPart<HTMLHeadingElement>("title", "h5", "AlertTitle");
/** The description: Description/14 Regular in text/body for every variant. */
const AlertDescription = alertPart<HTMLDivElement>(
  "description",
  "div",
  "AlertDescription",
);

export { Alert, AlertDescription, alertRecipe, AlertTitle };

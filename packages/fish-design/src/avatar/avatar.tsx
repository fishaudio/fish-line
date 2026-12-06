import * as AvatarPrimitive from "@radix-ui/react-avatar";
import * as React from "react";

import { cn } from "../system/cn";
import { responsiveAttr, type SlotClasses } from "../system/recipe";
import {
  type FishSize,
  useComponentConfig,
  useSizeValue,
} from "../system/theme";
import {
  avatarRecipe,
  type AvatarSize,
  type AvatarSlot,
} from "./avatar.recipe";

export type { AvatarSize, AvatarSlot };

export interface AvatarProps extends React.ComponentPropsWithoutRef<
  typeof AvatarPrimitive.Root
> {
  /** Figma `Size`: the box in px, a breakpoint map (`{ base: "40", md: "48" }`) or a theme size preset. */
  size?: FishSize<AvatarSize>;
  /** Figma `Rectangle`: a rounded rectangle (4 / 6 / 8 / 12px radius by size) instead of a circle. */
  rectangle?: boolean;
  /** Per-slot class overrides for the parts rendered inside. `className` targets the root. */
  classNames?: SlotClasses<AvatarSlot>;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<AvatarSlot>;
}

/** Figma `Text=off`: the picture, rendered by Radix once it has loaded. */
export type AvatarImageProps = React.ComponentPropsWithoutRef<
  typeof AvatarPrimitive.Image
>;

/** Figma `Text=on`: the initials (or an icon), rendered until the picture has loaded. */
export type AvatarFallbackProps = React.ComponentPropsWithoutRef<
  typeof AvatarPrimitive.Fallback
>;

export interface AvatarThemeConfig {
  defaultProps?: Pick<AvatarProps, "size" | "rectangle">;
  classNames?: SlotClasses<AvatarSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Avatar?: AvatarThemeConfig;
  }
}

const AVATAR_SIZES = Object.keys(avatarRecipe.config.variants!.size);

/** The enclosing Avatar's resolved slot classes; Radix requires the parts to render inside the root. */
const AvatarClassesContext = React.createContext<Record<AvatarSlot, string>>(
  avatarRecipe({}),
);

const Avatar = React.forwardRef<HTMLSpanElement, AvatarProps>(
  function Avatar(props, ref) {
    const config = useComponentConfig("Avatar");
    const {
      size: sizeProp,
      rectangle = config.defaultProps?.rectangle ?? false,
      className,
      classNames,
      override,
      ...rest
    } = props;

    const size = useSizeValue(
      sizeProp,
      config.defaultProps?.size,
      "80",
      AVATAR_SIZES,
    );
    const classes = avatarRecipe(
      { size, rectangle },
      {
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
      <AvatarClassesContext.Provider value={classes}>
        <AvatarPrimitive.Root
          {...rest}
          ref={ref}
          className={classes.root}
          data-fish-component="Avatar"
          data-size={responsiveAttr(size)}
          data-rectangle={rectangle || undefined}
        />
      </AvatarClassesContext.Provider>
    );
  },
);

const AvatarImage = React.forwardRef<HTMLImageElement, AvatarImageProps>(
  function AvatarImage({ className, ...props }, ref) {
    const classes = React.useContext(AvatarClassesContext);
    return (
      <AvatarPrimitive.Image
        {...props}
        ref={ref}
        data-slot="image"
        className={cn(classes.image, className)}
      />
    );
  },
);

const AvatarFallback = React.forwardRef<HTMLSpanElement, AvatarFallbackProps>(
  function AvatarFallback({ className, ...props }, ref) {
    const classes = React.useContext(AvatarClassesContext);
    return (
      <AvatarPrimitive.Fallback
        {...props}
        ref={ref}
        data-slot="fallback"
        className={cn(classes.fallback, className)}
      />
    );
  },
);

export { Avatar, AvatarFallback, AvatarImage, avatarRecipe };

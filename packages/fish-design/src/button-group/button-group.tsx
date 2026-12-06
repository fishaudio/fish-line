import * as React from "react";

import type { ButtonSize } from "../button/button";
import { Stack } from "../layout/layout";
import { responsiveAttr } from "../system/recipe";
import {
  type FishSize,
  FishThemeProvider,
  useComponentConfig,
} from "../system/theme";

export type ButtonGroupAlign = "start" | "end";

export interface ButtonGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  /** The one Button size of the group, given to every child Button through the theme. Defaults to the Button theme size, then `"40"`. */
  size?: FishSize<ButtonSize>;
  /** `end` packs the row to the right, where the Primary sits; `start` for a page whose content is left-aligned. */
  align?: ButtonGroupAlign;
}

/**
 * One horizontal row of related Buttons. The group owns the 8px gap between
 * adjacent buttons (`Space` `2`) and the size of every button in it; callers
 * own which Types sit in the row.
 */
const ButtonGroup = React.forwardRef<HTMLDivElement, ButtonGroupProps>(
  function ButtonGroup(
    { size: sizeProp, align = "end", children, ...rest },
    ref,
  ) {
    const buttonConfig = useComponentConfig("Button");
    const size = sizeProp ?? buttonConfig.defaultProps?.size ?? "40";
    const theme = React.useMemo(
      () => ({ components: { Button: { defaultProps: { size } } } }),
      [size],
    );
    return (
      <Stack
        role="group"
        {...rest}
        ref={ref}
        direction="row"
        gap="2"
        align="center"
        justify={align}
        data-fish-component="ButtonGroup"
        data-size={responsiveAttr(size)}
        data-align={align}
      >
        <FishThemeProvider theme={theme}>{children}</FishThemeProvider>
      </Stack>
    );
  },
);

export { ButtonGroup };

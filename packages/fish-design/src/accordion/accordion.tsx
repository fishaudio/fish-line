import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronDown } from "lucide-react";
import * as React from "react";

import { cn } from "../system/cn";
import type { SlotClasses } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  accordionRecipe,
  type AccordionSize,
  type AccordionSlot,
  type AccordionVariant,
} from "./accordion.recipe";

export type { AccordionSize, AccordionSlot, AccordionVariant };

type AccordionBaseProps = {
  /** Visual framing: `separated` cards, `contained` grouped card or `flush` divider rows. */
  variant?: AccordionVariant;
  /** Trigger typography and icon scale (`sm` 14/20, `md` 16/24, `lg` 18/26). */
  size?: AccordionSize;
  /** Per-slot layout classes (`root`, `item`, `header`, `trigger`, `chevron`, `content`, `contentInner`). */
  classNames?: SlotClasses<AccordionSlot>;
  override?: SlotClasses<AccordionSlot>;
};

export type AccordionProps = AccordionBaseProps &
  (
    | AccordionPrimitive.AccordionSingleProps
    | AccordionPrimitive.AccordionMultipleProps
  );

export interface AccordionThemeConfig {
  defaultProps?: Pick<AccordionBaseProps, "variant" | "size">;
  classNames?: SlotClasses<AccordionSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    Accordion?: AccordionThemeConfig;
  }
}

const AccordionContext = React.createContext<Record<
  AccordionSlot,
  string
> | null>(null);

function useAccordionClasses() {
  const classes = React.useContext(AccordionContext);
  const config = useComponentConfig("Accordion");
  return classes ?? accordionRecipe({}, { classNames: config.classNames });
}

const Accordion = React.forwardRef<HTMLDivElement, AccordionProps>(
  function Accordion(props, ref) {
    const config = useComponentConfig("Accordion");
    const {
      variant = config.defaultProps?.variant ?? "separated",
      size = config.defaultProps?.size ?? "md",
      className,
      classNames,
      override,
      ...rest
    } = props;

    const classes = accordionRecipe(
      { variant, size },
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
      <AccordionContext.Provider value={classes}>
        <AccordionPrimitive.Root
          {...rest}
          ref={ref}
          data-fish-component="Accordion"
          data-variant={variant}
          data-size={size}
          className={classes.root}
        />
      </AccordionContext.Provider>
    );
  },
);

const AccordionItem = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Item>
>(function AccordionItem({ className, ...props }, ref) {
  const classes = useAccordionClasses();
  return (
    <AccordionPrimitive.Item
      {...props}
      ref={ref}
      data-slot="item"
      className={cn(classes.item, className)}
    />
  );
});

const AccordionTrigger = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Trigger>
>(function AccordionTrigger({ className, children, ...props }, ref) {
  const classes = useAccordionClasses();
  return (
    <AccordionPrimitive.Header data-slot="header" className={classes.header}>
      <AccordionPrimitive.Trigger
        {...props}
        ref={ref}
        data-slot="trigger"
        className={cn(classes.trigger, className)}
      >
        <span className="min-w-0 flex-1">{children}</span>
        <ChevronDown
          aria-hidden="true"
          data-slot="chevron"
          className={classes.chevron}
        />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
});

const AccordionContent = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Content>
>(function AccordionContent({ className, children, ...props }, ref) {
  const classes = useAccordionClasses();
  return (
    <AccordionPrimitive.Content
      {...props}
      ref={ref}
      data-slot="content"
      className={classes.content}
    >
      <div
        data-slot="contentInner"
        className={cn(classes.contentInner, className)}
      >
        {children}
      </div>
    </AccordionPrimitive.Content>
  );
});

export {
  Accordion,
  AccordionContent,
  AccordionItem,
  accordionRecipe,
  AccordionTrigger,
};

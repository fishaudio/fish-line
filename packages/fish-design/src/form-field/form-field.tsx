import { Slot } from "@radix-ui/react-slot";
import * as React from "react";
import {
  Controller,
  type ControllerProps,
  type FieldPath,
  type FieldValues,
  FormProvider,
  useFormContext,
} from "react-hook-form";

import { Label, type LabelProps } from "../label/label";
import {
  type Responsive,
  responsiveAttr,
  type SlotClasses,
} from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  type FormFieldColumns,
  type FormFieldDirection,
  formFieldRecipe,
  type FormFieldSlot,
  type FormFieldSpan,
} from "./form-field.recipe";

export type {
  FormFieldColumns,
  FormFieldDirection,
  FormFieldSlot,
  FormFieldSpan,
};

export interface FormFieldThemeConfig {
  defaultProps?: { direction?: FormFieldDirection };
  classNames?: SlotClasses<FormFieldSlot>;
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    FormField?: FormFieldThemeConfig;
  }
}

/** React Hook Form's provider; it creates no element. */
const Form = FormProvider;

function useFormFieldClasses(
  direction: FormFieldDirection | undefined,
  classNames: SlotClasses<FormFieldSlot>,
  override?: SlotClasses<FormFieldSlot>,
  layout?: { columns?: Responsive<FormFieldColumns>; span?: FormFieldSpan },
) {
  const config = useComponentConfig("FormField");
  const merged: SlotClasses<FormFieldSlot> = { ...config.classNames };
  for (const [slot, value] of Object.entries(classNames) as Array<
    [FormFieldSlot, string | undefined]
  >) {
    merged[slot] = [config.classNames?.[slot], value].filter(Boolean).join(" ");
  }
  return formFieldRecipe(
    { direction, ...layout },
    { classNames: merged, override },
  );
}

export interface FormFieldsProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Apply the field-list layout to the child element instead of a div. */
  asChild?: boolean;
  /** The design's GRID: `"1"` (the library `form`, 20px rows) or `"2"` (12px columns, 20px rows); a breakpoint map collapses on phones. */
  columns?: Responsive<FormFieldColumns>;
}

/** The Figma `form` field-list slot: a vertical column with a 20px gap. Submit actions stay outside. */
const FormFields = React.forwardRef<HTMLDivElement, FormFieldsProps>(
  function FormFields(
    { asChild = false, columns = "1", className, ...props },
    ref,
  ) {
    const Comp = asChild ? Slot : "div";
    const classes = useFormFieldClasses(
      undefined,
      { fields: className },
      undefined,
      { columns },
    );
    return (
      <Comp
        ref={ref}
        data-fish-component="FormFields"
        data-columns={responsiveAttr(columns)}
        className={classes.fields}
        {...props}
      />
    );
  },
);

type FormFieldContextValue<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> = {
  name: TName;
};

const FormFieldContext = React.createContext<FormFieldContextValue>(
  {} as FormFieldContextValue,
);

/** React Hook Form's `Controller` plus the field-name context the parts read. */
const FormField = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({
  ...props
}: ControllerProps<TFieldValues, TName>) => {
  return (
    <FormFieldContext.Provider value={{ name: props.name }}>
      <Controller {...props} />
    </FormFieldContext.Provider>
  );
};

type FormItemContextValue = {
  id: string;
  direction: FormFieldDirection;
  required: boolean;
  override?: SlotClasses<FormFieldSlot>;
};

const FormItemContext = React.createContext<FormItemContextValue>(
  {} as FormItemContextValue,
);

const useFormField = () => {
  const fieldContext = React.useContext(FormFieldContext);
  const itemContext = React.useContext(FormItemContext);
  const { getFieldState, formState } = useFormContext();

  const fieldState = getFieldState(fieldContext.name, formState);

  if (!fieldContext) {
    throw new Error("useFormField should be used within <FormField>");
  }

  const { id } = itemContext;

  return {
    id,
    name: fieldContext.name,
    formItemId: `${id}-form-item`,
    formDescriptionId: `${id}-form-item-description`,
    formMessageId: `${id}-form-item-message`,
    ...fieldState,
  };
};

export interface FormItemProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Figma `Direction`: label above the control (default) or beside the control/caption column. */
  direction?: FormFieldDirection;
  /** In a two-column `FormFields`, `"full"` spans both columns. */
  span?: FormFieldSpan;
  /** Marks the field: the label shows the required marker and the control gets `aria-required`. */
  required?: boolean;
  /**
   * Escape hatch: per-slot classes that replace the recipe's whole property
   * family (every state and breakpoint), for a one-off the theme cannot
   * express. Prefer a variant, a size or a registered variant.
   */
  override?: SlotClasses<FormFieldSlot>;
}

/** The Figma `Field-new`: label, control and optional caption with a 4px gap; owns the shared ids. */
const FormItem = React.forwardRef<HTMLDivElement, FormItemProps>(
  function FormItem(
    {
      direction: directionProp,
      span = "auto",
      required = false,
      override,
      className,
      ...props
    },
    ref,
  ) {
    const id = React.useId();
    const config = useComponentConfig("FormField");
    const direction =
      directionProp ?? config.defaultProps?.direction ?? "vertical";
    const classes = useFormFieldClasses(
      direction,
      { root: className },
      override,
      { span },
    );

    return (
      <FormItemContext.Provider value={{ id, direction, required, override }}>
        <div
          ref={ref}
          data-fish-component="FormField"
          data-direction={direction}
          data-span={span}
          data-required={required || undefined}
          className={classes.root}
          {...props}
        />
      </FormItemContext.Provider>
    );
  },
);

/** A Label wired to the field's control id. Every Label prop applies. */
const FormLabel = React.forwardRef<HTMLLabelElement, LabelProps>(
  function FormLabel({ className, required, ...props }, ref) {
    const { formItemId } = useFormField();
    const item = React.useContext(FormItemContext);
    const classes = useFormFieldClasses(
      item.direction,
      { label: className },
      item.override,
    );

    return (
      <Label
        ref={ref}
        className={classes.label}
        htmlFor={formItemId}
        required={required ?? item.required}
        {...props}
      />
    );
  },
);

/** Sets id, aria-describedby and aria-invalid on the child control. */
const FormControl = React.forwardRef<
  React.ElementRef<typeof Slot>,
  React.ComponentPropsWithoutRef<typeof Slot>
>(function FormControl(props, ref) {
  const { error, formItemId, formDescriptionId, formMessageId } =
    useFormField();
  const { required } = React.useContext(FormItemContext);

  return (
    <Slot
      ref={ref}
      id={formItemId}
      aria-required={required || undefined}
      aria-describedby={
        !error
          ? `${formDescriptionId}`
          : `${formDescriptionId} ${formMessageId}`
      }
      aria-invalid={!!error}
      {...props}
    />
  );
});

/** The Figma `.caption Type=Hint`: Lato Regular 14/20 in the description colour. */
const FormDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(function FormDescription({ className, ...props }, ref) {
  const { formDescriptionId } = useFormField();
  const { direction, override } = React.useContext(FormItemContext);
  const classes = useFormFieldClasses(
    direction,
    { description: className },
    override,
  );

  return (
    <p
      ref={ref}
      id={formDescriptionId}
      data-slot="description"
      className={classes.description}
      {...props}
    />
  );
});

/** The Figma `.caption Type=Error`: the field error (or the children while valid) in Lato Regular 14/20 danger. */
const FormMessage = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(function FormMessage({ className, children, ...props }, ref) {
  const { error, formMessageId } = useFormField();
  const { direction, override } = React.useContext(FormItemContext);
  const classes = useFormFieldClasses(
    direction,
    { message: className },
    override,
  );
  const body = error ? String(error?.message) : children;

  if (!body) {
    return null;
  }

  return (
    <p
      ref={ref}
      id={formMessageId}
      data-slot="message"
      className={classes.message}
      {...props}
    >
      {body}
    </p>
  );
});

export {
  Form,
  FormControl,
  FormDescription,
  FormField,
  formFieldRecipe,
  FormFields,
  FormItem,
  FormLabel,
  FormMessage,
  useFormField,
};

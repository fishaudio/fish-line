import { defineRecipe } from "../system/recipe";

/**
 * Form Field recipe. `direction` is the design's component-set property
 * `Direction` of `Field-new`; `fields` is the `form` component's field-list
 * slot; `description` and `message` are the two `Type`s of `.caption`. The
 * label row is the Label recipe. `columns` is the grid a two-column form
 * lays fields in (two 12px-gapped columns, 20px rows, with `span` for a
 * field across both); the library `form` is the one-column case. Every
 * colour resolves to a semantic-v2 token.
 */
export const formFieldRecipe = defineRecipe({
  slots: {
    root: "",
    fields: "min-w-0",
    label: "",
    description:
      "font-description text-body-xs font-normal text-semantic-v2-text-description",
    message:
      "font-description text-body-xs font-normal text-semantic-v2-status-danger-default",
  },
  variants: {
    columns: {
      "1": { fields: "flex flex-col gap-5" },
      "2": { fields: "grid grid-cols-2 gap-x-3 gap-y-5" },
    },
    span: {
      auto: {},
      full: { root: "col-span-full" },
    },
    direction: {
      vertical: { root: "flex flex-col gap-1" },
      horizontal: {
        root: "grid grid-cols-[auto_1fr] items-center gap-x-1",
        label: "self-center",
        description: "col-start-2 mt-1",
        message: "col-start-2 mt-1",
      },
    },
  },
  responsive: ["columns"],
  defaultVariants: {
    columns: "1",
    span: "auto",
    direction: "vertical",
  },
});

type FormFieldVariants = NonNullable<
  (typeof formFieldRecipe)["config"]["variants"]
>;
export type FormFieldSlot = (typeof formFieldRecipe.slots)[number];
export type FormFieldDirection = keyof FormFieldVariants["direction"];
export type FormFieldColumns = keyof FormFieldVariants["columns"];
export type FormFieldSpan = keyof FormFieldVariants["span"];

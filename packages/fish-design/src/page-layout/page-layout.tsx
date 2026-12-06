import { Slot } from "@radix-ui/react-slot";
import * as React from "react";

import { cn } from "../system/cn";
import type { Recipe, SlotClasses, VariantDefinitions } from "../system/recipe";
import { useComponentConfig } from "../system/theme";
import {
  detailRecipe,
  type DetailSlot,
  listDetailRecipe,
  type ListDetailSlot,
  pageFrameRecipe,
  type PageFrameSlot,
  splitPanelRecipe,
  type SplitPanelSlot,
} from "./page-layout.recipe";

export type { DetailSlot, ListDetailSlot, PageFrameSlot, SplitPanelSlot };

export interface PageLayoutPartProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Render the child element as the part (Radix Slot): a main, a section, a form, a nav. */
  asChild?: boolean;
}

export interface PageLayoutThemeConfig {
  classNames?: {
    PageFrame?: SlotClasses<PageFrameSlot>;
    SplitPanel?: SlotClasses<SplitPanelSlot>;
    ListDetail?: SlotClasses<ListDetailSlot>;
    Detail?: SlotClasses<DetailSlot>;
  };
}

declare module "../system/theme" {
  interface FishComponentsConfig {
    PageLayout?: PageLayoutThemeConfig;
  }
}

type Family = keyof NonNullable<PageLayoutThemeConfig["classNames"]>;

function part<Slot extends string>(
  name: string,
  family: Family,
  recipe: Recipe<Slot, VariantDefinitions<Slot>>,
  slot: Slot,
) {
  const Part = React.forwardRef<HTMLDivElement, PageLayoutPartProps>(
    function Part({ asChild, className, ...props }, ref) {
      const config = useComponentConfig("PageLayout");
      const classes = recipe(
        {},
        { classNames: config.classNames?.[family] as SlotClasses<Slot> },
      );
      const Component = asChild ? Slot : "div";
      return (
        <Component
          {...props}
          ref={ref}
          data-fish-component={family}
          data-slot={slot}
          className={cn(classes[slot], className)}
        />
      );
    },
  );
  Part.displayName = name;
  return Part;
}

/** The space between the Shell and the page content: 12px right and bottom (12px left too below `md`, where the sidebar is gone). Its one child fills it. */
const PageFrame = part("PageFrame", "PageFrame", pageFrameRecipe, "root");

/** Tool Workspace - Split Panel: a main column and an aside of at most 400px, side by side from `md`. */
const SplitPanel = part("SplitPanel", "SplitPanel", splitPanelRecipe, "root");
const SplitPanelMain = part(
  "SplitPanelMain",
  "SplitPanel",
  splitPanelRecipe,
  "main",
);
const SplitPanelAside = part(
  "SplitPanelAside",
  "SplitPanel",
  splitPanelRecipe,
  "aside",
);

/** List Detail: a 320px list column with a divider and the selected item beside it from `md`. */
const ListDetail = part("ListDetail", "ListDetail", listDetailRecipe, "root");
const ListDetailList = part(
  "ListDetailList",
  "ListDetail",
  listDetailRecipe,
  "list",
);
const ListDetailPane = part(
  "ListDetailPane",
  "ListDetail",
  listDetailRecipe,
  "pane",
);

/** Detail: the Back button pinned 20px into the surface's corner from 1080px container width, stacked in its own top row below. */
const DetailBack = part("DetailBack", "Detail", detailRecipe, "back");
/** Detail: the 800px centred heading block (20px top and side padding). */
const DetailHeader = part("DetailHeader", "Detail", detailRecipe, "header");
/** Detail: the 800px centred content column (20px padding, 20px between groups). */
const DetailContent = part("DetailContent", "Detail", detailRecipe, "content");

export {
  DetailBack,
  DetailContent,
  DetailHeader,
  detailRecipe,
  ListDetail,
  ListDetailList,
  ListDetailPane,
  listDetailRecipe,
  PageFrame,
  pageFrameRecipe,
  SplitPanel,
  SplitPanelAside,
  SplitPanelMain,
  splitPanelRecipe,
};

import * as React from "react";

/**
 * A portal host's reserved z-index for the floating surfaces inside it. Menus
 * default to the shared `z-[1001]` layer above Sheet, Drawer, Dialog and
 * StandardModal; a host that sits higher (the media picker dialog at
 * 2147483646) provides its next safe layer here and every menu opened from
 * its subtree renders at that z-index. Like the forced-light scope, this
 * follows React children through portals.
 */
const OverlayLayerContext = React.createContext<number | null>(null);

export function OverlayLayerProvider({
  children,
  layer,
}: {
  children: React.ReactNode;
  layer: number;
}) {
  return (
    <OverlayLayerContext.Provider value={layer}>
      {children}
    </OverlayLayerContext.Provider>
  );
}

export function useOverlayLayer() {
  return React.useContext(OverlayLayerContext);
}

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef } from "react";

import { putInboundContext, type InboundContext } from "../../lib/api";
import { queryKeys } from "../../lib/queries";

export type InboundChange = (context: InboundContext) => InboundContext;

export type SaveInbound = (
  change: InboundChange,
  options?: { optimistic?: boolean },
) => Promise<InboundContext>;

/**
 * Saves one change to the screening settings. The server replaces the whole
 * document, so every save applies its change to the latest loaded copy.
 *
 * `optimistic` shows the change at once and takes it back if the save fails
 * (switches). Without it the screen changes only after the server agrees
 * (dialogs and text fields, which show their own progress).
 */
export function useInboundSave(): SaveInbound {
  const queryClient = useQueryClient();
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  return useCallback<SaveInbound>(
    (change, { optimistic = false } = {}) => {
      const key = queryKeys.inboundContext;
      const run = async (): Promise<InboundContext> => {
        // A refetch already under way would land after this change and undo it on screen.
        await queryClient.cancelQueries({ queryKey: key });
        const previous = queryClient.getQueryData<InboundContext>(key);
        if (!previous) {
          throw new Error("Your screening settings are still loading. Try again in a moment.");
        }
        const next = change(previous);
        if (optimistic) queryClient.setQueryData(key, next);

        try {
          const saved = await putInboundContext(next);
          queryClient.setQueryData(key, saved);
          return saved;
        } catch (error) {
          if (optimistic) queryClient.setQueryData(key, previous);
          throw error;
        }
      };

      const task = queue.current.then(run, run);
      queue.current = task.catch(() => {});
      return task;
    },
    [queryClient],
  );
}

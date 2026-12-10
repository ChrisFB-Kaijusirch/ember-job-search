// Standalone replacements for "@hatch/space-sdk/client".
//
// When the hub runs inside Muse, the real SDK provides these. Outside
// Muse there is no SDK, so the local build (see build.ts) swaps the SDK
// import for this module instead:
//
// - createActionClient: a tiny proxy that POSTs { action, args } to the
//   local server's /actions endpoint — the same contract the SDK uses.
// - spaceQueryClient: a plain TanStack QueryClient.
// - SafeAreaTopScrim: a no-op (there is no host chrome to scrim under).
//
// ApiRequest / ApiResponse are type-only in the app and are erased at
// bundle time; the loose definitions here exist so this file typechecks
// on its own.

import { QueryClient } from "@tanstack/react-query";
import { createElement } from "react";

export const spaceQueryClient = new QueryClient();

export type ApiRequest<TActions, TName> = TActions extends unknown
  ? unknown
  : never;
export type ApiResponse<TActions, TName> = TActions extends unknown
  ? unknown
  : never;

type ActionFn = (args: Record<string, unknown>) => Promise<unknown>;

export function createActionClient<TActions>(): TActions {
  const cache = new Map<string, ActionFn>();
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop !== "string") return undefined;
        let fn = cache.get(prop);
        if (!fn) {
          const action = prop;
          fn = async (args: Record<string, unknown>) => {
            const res = await fetch("./actions", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ action, args: args ?? {} }),
            });
            const data: unknown = await res.json().catch(() => null);
            if (!res.ok) {
              const message =
                data != null &&
                typeof data === "object" &&
                "error" in data &&
                typeof (data as { error: unknown }).error === "string"
                  ? (data as { error: string }).error
                  : `Request failed (${res.status})`;
              throw new Error(message);
            }
            return data;
          };
          cache.set(prop, fn);
        }
        return fn;
      },
    },
  ) as TActions;
}

export function SafeAreaTopScrim({
  backgroundColor,
}: {
  backgroundColor?: string;
}) {
  return createElement("div", {
    "aria-hidden": true,
    style: { backgroundColor: backgroundColor ?? "transparent", height: 0 },
  });
}

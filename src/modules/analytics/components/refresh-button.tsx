"use client";

import { useActionState } from "react";
import { Button } from "@/src/shared/components";
import { refreshAnalyticsAction, type RefreshAnalyticsState } from "../server/actions";

export function RefreshAnalyticsButton({ platform }: { platform?: string }) {
  const [state, action, pending] = useActionState<RefreshAnalyticsState, FormData>(refreshAnalyticsAction, { ok: false, message: "" });
  return (
    <form action={action} className="space-y-2">
      {platform ? <input type="hidden" name="platform" value={platform} /> : null}
      <Button type="submit" disabled={pending}>{pending ? "Refreshing..." : "Refresh analytics"}</Button>
      {state.message ? <p className={`text-xs ${state.ok ? "text-emerald-700" : "text-rose-700"}`}>{state.message}</p> : null}
    </form>
  );
}

"use server";

import { revalidatePath } from "next/cache";
import { disconnectAccount, parsePlatform, startConnect, verifyAndStoreConnection } from "./accounts";

export type AccountActionState = { ok: boolean; message: string; platform?: string };

export async function startConnectAction(_prev: AccountActionState, formData: FormData): Promise<AccountActionState> {
  try {
    const platform = parsePlatform(formData.get("platform"));
    const result = await startConnect(platform);
    return { ...result, platform };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not start local browser agent." };
  }
}

export async function verifyConnectionAction(_prev: AccountActionState, formData: FormData): Promise<AccountActionState> {
  try {
    const platform = parsePlatform(formData.get("platform"));
    const result = await verifyAndStoreConnection(platform);
    revalidatePath("/accounts");
    revalidatePath("/");
    return { ok: result.ok, message: result.ok ? `${result.message}${result.record ? ` (${result.record.displayName})` : ""}` : result.message, platform };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Verification failed." };
  }
}

export async function disconnectAction(_prev: AccountActionState, formData: FormData): Promise<AccountActionState> {
  try {
    const platform = parsePlatform(formData.get("platform"));
    const result = await disconnectAccount(platform);
    revalidatePath("/accounts");
    revalidatePath("/");
    return { ...result, platform };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Could not disconnect account." };
  }
}

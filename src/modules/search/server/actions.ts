"use server";
import { searchGlobal, type GlobalSearchResult } from "./index";

export async function searchGlobalAction(query: string): Promise<GlobalSearchResult[]> {
  return searchGlobal(query);
}

import "react-native-url-polyfill/auto";
import { createClient, processLock } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";

// Store session chunks separately to stay within native keychain item limits.
const storage = {
  async getItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(key));
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) =>
      SecureStore.getItemAsync(key + "." + i)));
    return parts.some(part => part === null) ? null : parts.join("");
  },
  async removeItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(key));
    await SecureStore.deleteItemAsync(key);
    await Promise.all(Array.from({ length: count }, (_, i) =>
      SecureStore.deleteItemAsync(key + "." + i)));
  },
  async setItem(key: string, value: string) {
    await storage.removeItem(key);
    const parts = value.match(/[\s\S]{1,450}/gu) ?? [];
    await SecureStore.setItemAsync(key, String(parts.length));
    try {
      for (const [i, part] of parts.entries()) {
        await SecureStore.setItemAsync(key + "." + i, part);
      }
    } catch (error) {
      await storage.removeItem(key);
      throw error;
    }
  },
};

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

function isPublicKey(value: string) {
  if (value.startsWith("sb_publishable_")) return true;
  try {
    const payload = value.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload)).role === "anon";
  } catch {
    return false;
  }
}

export const db = url && key && isPublicKey(key)
  ? createClient(url, key, {
      auth: { storage, lock: processLock, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null;

export const tables = [
  "tasks", "projects", "project_items", "memos", "clipboards", "user_preferences",
  "leetcode_problems", "recurring_plans", "recurring_plan_completions", "recurring_plan_adjustments",
] as const;
export type Table = typeof tables[number];
export type Row = Record<string, string | number | boolean | number[] | null>;

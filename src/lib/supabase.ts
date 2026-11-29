"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isDemo, supabaseConfig } from "./config";

let client: SupabaseClient | null = null;

/** Client Supabase (navigateur). Renvoie null en mode démonstration (clés absentes). */
export function getSupabase(): SupabaseClient | null {
  if (isDemo) return null;
  if (!client) {
    client = createClient(supabaseConfig.url, supabaseConfig.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return client;
}

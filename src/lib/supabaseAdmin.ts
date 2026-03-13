import { createClient, SupabaseClient } from "@supabase/supabase-js";

let _client: SupabaseClient | null = null;

/**
 * Retorna o Supabase Admin client (service_role).
 * Instancia apenas uma vez (singleton).
 * Retorna null se as env vars não estiverem configuradas.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (_client) return _client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    console.warn("[SupabaseAdmin] SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY não configurados.");
    return null;
  }

  _client = createClient(url, key, { auth: { persistSession: false } });
  console.log("[SupabaseAdmin] Client initialized.");
  return _client;
}

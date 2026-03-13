import { getSupabaseAdmin } from "../lib/supabaseAdmin";
import { getDb } from "../db/sqlite";

/**
 * Verifica se um email pertence a um administrador.
 * Fonte primária: tabela `admin_users` no Supabase.
 * Fallback: coluna `role` em `user_settings` no SQLite local.
 */
export async function isUserAdmin(email: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data } = await supabase
        .from("admin_users")
        .select("email")
        .eq("email", email)
        .maybeSingle();
      if (data) return true;
    } catch (e) {
      console.warn("[AdminService] Falha ao checar admin_users no Supabase:", e);
    }
  }

  try {
    const db = getDb();
    const row = db
      .prepare("SELECT role FROM user_settings WHERE user_email = ?")
      .get(email) as { role: string } | undefined;
    return row?.role === "ADMIN";
  } catch {
    return false;
  }
}

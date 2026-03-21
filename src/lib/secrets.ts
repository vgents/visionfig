import { createClient } from "@supabase/supabase-js";

/** Chaves que nunca vêm do Supabase — apenas do .env (OAuth, etc.) */
const EXCLUDED = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"];

/**
 * Carrega chaves de API da tabela `app_secrets` do Supabase para process.env.
 * Só sobrescreve vars que ainda não estejam definidas.
 */
export async function loadSecretsFromSupabase(): Promise<void> {
  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    console.log("[Secrets] Supabase não configurado. Usando apenas variáveis de ambiente.");
    return;
  }

  try {
    const supabase = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
    const { data, error } = await supabase.from("app_secrets").select("key, value");

    if (error) {
      console.warn("[Secrets] Falha ao buscar secrets do Supabase:", error.message);
      return;
    }

    if (!data?.length) {
      console.log("[Secrets] Nenhum secret encontrado no Supabase.");
      return;
    }

    let loaded = 0;
    /** Chaves que o admin configura no Dashboard — app_secrets tem prioridade sobre .env */
    const ADMIN_OVERRIDE_KEYS = ["GEMINI_API_KEY", "POLLINATIONS_API_KEY"];
    for (const row of data) {
      if (EXCLUDED.includes(row.key)) continue;
      if (!row.key || !row.value) continue;
      const shouldSet = ADMIN_OVERRIDE_KEYS.includes(row.key)
        ? true  // app_secrets sempre sobrescreve para chaves do admin
        : !process.env[row.key];
      if (shouldSet) {
        process.env[row.key] = row.value;
        loaded++;
        console.log(`[Secrets] ${row.key} carregado do Supabase.`);
      }
    }

    if (loaded > 0) console.log(`[Secrets] ${loaded} secret(s) carregados.`);
  } catch (err) {
    console.warn("[Secrets] Erro ao carregar secrets:", err);
  }
}

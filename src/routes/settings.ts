import { Router } from "express";
import { getDb } from "../db/sqlite";
import { getSupabaseAdmin } from "../lib/supabaseAdmin";
import { isUserAdmin } from "../services/adminService";

const router = Router();

// GET /api/settings
router.get("/", async (req, res) => {
  const db = getDb();
  const { email } = req.query;

  try {
    const userSettings = db
      .prepare("SELECT * FROM user_settings WHERE user_email = ?")
      .get(email || "default") as any;

    // app_secrets (Supabase) é a fonte primária — chave do admin, usada por todos
    let globalGeminiVal: string | null = null;
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data: row } = await supabase
        .from("app_secrets")
        .select("value")
        .eq("key", "GEMINI_API_KEY")
        .maybeSingle();
      globalGeminiVal = row?.value?.trim() || null;
    }
    if (!globalGeminiVal) {
      globalGeminiVal = (db.prepare("SELECT value FROM app_config WHERE key = ?").get("global_gemini_api_key") as any)?.value?.trim() || null;
    }

    const globalPollinations = db
      .prepare("SELECT value FROM app_config WHERE key = ?")
      .get("global_pollinations_api_key") as any;

    res.json({
      ...(userSettings || { persistent_rules: "", skip_realistic_images: 0 }),
      gemini_api_key: userSettings?.gemini_api_key || globalGeminiVal || null,
      pollinations_api_key: userSettings?.pollinations_api_key || globalPollinations?.value || null,
      global_gemini_api_key: globalGeminiVal || null,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch settings" });
  }
});

// POST /api/settings
router.post("/", async (req, res) => {
  const db = getDb();
  const { user_email, persistent_rules, skip_realistic_images, gemini_api_key, pollinations_api_key } = req.body;
  const sessionUser = (req.session as any)?.user;
  const isAdmin = await isUserAdmin(sessionUser?.email || user_email || "");

  try {
    db.transaction(() => {
      db.prepare(`
        INSERT INTO user_settings (user_email, persistent_rules, skip_realistic_images, updated_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(user_email) DO UPDATE SET
          persistent_rules = excluded.persistent_rules,
          skip_realistic_images = excluded.skip_realistic_images,
          updated_at = CURRENT_TIMESTAMP
      `).run(user_email || "default", persistent_rules, skip_realistic_images || 0);

      if (isAdmin) {
        const upsertConfig = db.prepare(
          "INSERT INTO app_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        );
        upsertConfig.run("global_gemini_api_key", gemini_api_key || "");
        upsertConfig.run("global_pollinations_api_key", pollinations_api_key || "");
        db.prepare("UPDATE ai_engines SET api_key = ? WHERE name = 'Nano Bananas Gemini'").run(gemini_api_key || "");
        db.prepare("UPDATE ai_engines SET api_key = ? WHERE name = 'Pollinations.ai'").run(pollinations_api_key || "");
        console.log(`[Settings] Global keys updated. Gemini: ${gemini_api_key ? gemini_api_key.substring(0, 6) + "..." : "NONE"}`);
      }
    })();

    res.json({ success: true });
  } catch (err) {
    console.error("[Settings] Save failed:", err);
    res.status(500).json({ error: "Failed to save settings" });
  }
});

export default router;

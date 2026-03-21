import { Router } from "express";
import { getDb } from "../db/sqlite";
import { getSupabaseAdmin } from "../lib/supabaseAdmin";
import { requireAdmin } from "../middleware/requireAdmin";

const router = Router();

// GET /api/ai-engines
router.get("/", async (_req, res) => {
  const db = getDb();
  try {
    const engines = db
      .prepare("SELECT * FROM ai_engines ORDER BY priority DESC")
      .all() as any[];

    // app_secrets (Supabase) é a fonte primária — chave configurada pelo admin, usada por todos os usuários
    let globalGemini: string | undefined;
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data: row } = await supabase
        .from("app_secrets")
        .select("value")
        .eq("key", "GEMINI_API_KEY")
        .maybeSingle();
      globalGemini = row?.value?.trim();
    }
    if (!globalGemini) {
      globalGemini = (db.prepare("SELECT value FROM app_config WHERE key = ?").get("global_gemini_api_key") as any)?.value?.trim();
    }
    if (!globalGemini) {
      globalGemini = (process.env.GEMINI_API_KEY || "").trim() || undefined;
    }

    if (globalGemini) {
      for (const e of engines) {
        if (e.name === "Nano Bananas Gemini" && (!e.api_key || !String(e.api_key).trim())) {
          e.api_key = globalGemini;
        }
      }
    }

    res.json(engines);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch AI engines" });
  }
});

// POST /api/ai-engines (admin only)
router.post("/", requireAdmin, (req, res) => {
  const db = getDb();
  const { id, name, type, api_key, endpoint, timeout, is_active, is_default, priority } = req.body;
  try {
    if (id) {
      db.prepare(`
        UPDATE ai_engines
        SET name=?, type=?, api_key=?, endpoint=?, timeout=?, is_active=?, is_default=?, priority=?
        WHERE id=?
      `).run(name, type, api_key, endpoint, timeout, is_active ? 1 : 0, is_default ? 1 : 0, priority, id);
    } else {
      db.prepare(`
        INSERT INTO ai_engines (name, type, api_key, endpoint, timeout, is_active, is_default, priority)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(name, type, api_key, endpoint, timeout, is_active ? 1 : 0, is_default ? 1 : 0, priority);
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: "Failed to save AI engine" });
  }
});

// DELETE /api/ai-engines/:id (admin only)
router.delete("/:id", requireAdmin, (req, res) => {
  const db = getDb();
  try {
    db.prepare("DELETE FROM ai_engines WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete AI engine" });
  }
});

// GET /api/ai-failures (admin only)
router.get("/failures", requireAdmin, (_req, res) => {
  const db = getDb();
  try {
    const failures = db.prepare(`
      SELECT f.*, e.name as engine_name
      FROM ai_failures f
      JOIN ai_engines e ON f.engine_id = e.id
      ORDER BY f.created_at DESC LIMIT 20
    `).all();
    res.json(failures);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch failures" });
  }
});

export default router;

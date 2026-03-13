import { Router } from "express";
import { getDb } from "../db/sqlite";
import { tokensChargedForDesign } from "../lib/billing";

const router = Router();

// POST /api/rag/save
router.post("/save", (req, res) => {
  const db = getDb();
  const {
    id, user_email, image_url, structure_json, confidence,
    rating, is_positive_strategy, audit_log,
    input_tokens, output_tokens, cost_brl,
  } = req.body;

  try {
    if (id) {
      const existing = db
        .prepare("SELECT * FROM layouts WHERE id = ? AND user_email = ?")
        .get(id, user_email);
      if (!existing) return res.status(404).json({ error: "Layout not found" });

      db.prepare(`
        UPDATE layouts
        SET rating = ?, is_positive_strategy = ?, audit_log = ?, structure_json = ?,
            image_url = ?, input_tokens = ?, output_tokens = ?, cost_brl = ?
        WHERE id = ? AND user_email = ?
      `).run(
        rating !== undefined ? rating : (existing as any).rating,
        is_positive_strategy !== undefined ? (is_positive_strategy ? 1 : 0) : (existing as any).is_positive_strategy,
        audit_log !== undefined ? JSON.stringify(audit_log) : (existing as any).audit_log,
        structure_json !== undefined ? structure_json : (existing as any).structure_json,
        image_url !== undefined ? image_url : (existing as any).image_url,
        input_tokens !== undefined ? input_tokens : (existing as any).input_tokens,
        output_tokens !== undefined ? output_tokens : (existing as any).output_tokens,
        cost_brl !== undefined ? cost_brl : (existing as any).cost_brl,
        id, user_email,
      );
      return res.json({ success: true, id });
    }

    const tokensToCharge = tokensChargedForDesign(input_tokens || 0, output_tokens || 0);
    const result = db.transaction(() => {
      return db.prepare(`
        INSERT INTO layouts (user_email, image_url, structure_json, confidence, rating,
          is_positive_strategy, audit_log, input_tokens, output_tokens, cost_brl, tokens_charged)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        user_email, image_url, structure_json, confidence, rating,
        is_positive_strategy ? 1 : 0,
        JSON.stringify(audit_log || []),
        input_tokens || 0, output_tokens || 0, cost_brl || 0, tokensToCharge,
      );
    })();
    res.json({ success: true, id: result.lastInsertRowid });
  } catch (error) {
    console.error("[RAG Save]", error);
    res.status(500).json({ error: "Failed to save to RAG" });
  }
});

// GET /api/rag/examples
router.get("/examples", (_req, res) => {
  const db = getDb();
  try {
    const excellent = db.prepare("SELECT structure_json FROM layouts WHERE rating = 5 ORDER BY created_at DESC LIMIT 2").all();
    const acceptable = db.prepare("SELECT structure_json FROM layouts WHERE rating = 4 ORDER BY created_at DESC LIMIT 2").all();
    const bad = db.prepare("SELECT structure_json FROM layouts WHERE rating <= 3 ORDER BY created_at DESC LIMIT 2").all();
    res.json({ excellent, acceptable, bad });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch examples" });
  }
});

// GET /api/rag/patterns
router.get("/patterns", (_req, res) => {
  const db = getDb();
  try {
    const patterns = db.prepare("SELECT * FROM design_patterns ORDER BY usage_count DESC LIMIT 10").all();
    res.json(patterns);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch patterns" });
  }
});

// GET /api/library
router.get("/library", (req, res) => {
  const db = getDb();
  const { email } = req.query;
  try {
    const layouts = db
      .prepare("SELECT * FROM layouts WHERE user_email = ? ORDER BY created_at DESC")
      .all(email);
    res.json(layouts);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch library" });
  }
});

// DELETE /api/library/:id
router.delete("/library/:id", (req, res) => {
  const db = getDb();
  try {
    db.prepare("DELETE FROM layouts WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete layout" });
  }
});

// POST /api/library/share/:id
router.post("/library/share/:id", (req, res) => {
  const db = getDb();
  const share_id = Math.random().toString(36).substring(2, 15);
  try {
    db.prepare("UPDATE layouts SET is_shared = 1, share_id = ? WHERE id = ?").run(share_id, req.params.id);
    res.json({ success: true, share_id });
  } catch (error) {
    res.status(500).json({ error: "Failed to share layout" });
  }
});

// GET /api/shared/:share_id
router.get("/shared/:share_id", (req, res) => {
  const db = getDb();
  try {
    const layout = db
      .prepare("SELECT * FROM layouts WHERE share_id = ? AND is_shared = 1")
      .get(req.params.share_id);
    if (!layout) return res.status(404).json({ error: "Layout not found" });
    res.json(layout);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch shared layout" });
  }
});

export default router;

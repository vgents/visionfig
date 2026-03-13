import { Router } from "express";
import { getDb } from "../db/sqlite";

const router = Router();

// GET /api/image-proxy
router.get("/", async (req, res) => {
  const db = getDb();
  const { prompt, width, height, type = "realistic", key } = req.query;

  if (!prompt) return res.status(400).send("Prompt is required");

  const engines = db.prepare(`
    SELECT * FROM ai_engines
    WHERE is_active = 1 AND (type = ? OR type = 'all')
    ORDER BY is_default DESC, priority DESC
  `).all(type) as any[];

  if (engines.length === 0) {
    return res.status(503).send("No active AI engines available for this type");
  }

  for (const engine of engines) {
    if (engine.endpoint === "gemini") continue;

    try {
      console.log(`[ImageProxy] Trying: ${engine.name} (priority: ${engine.priority})`);

      let targetUrl = engine.endpoint || "https://gen.pollinations.ai/image/{prompt}";
      targetUrl = targetUrl.replace("{prompt}", encodeURIComponent(prompt as string));

      const urlObj = new URL(targetUrl);
      if (!urlObj.searchParams.has("width")) urlObj.searchParams.append("width", (width as string) || "1024");
      if (!urlObj.searchParams.has("height")) urlObj.searchParams.append("height", (height as string) || "1024");
      if (!urlObj.searchParams.has("nologo")) urlObj.searchParams.append("nologo", "true");

      const headers: Record<string, string> = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Referer: "https://pollinations.ai/",
      };

      const apiKey = (key as string) || engine.api_key;
      if (apiKey?.trim() && apiKey !== "undefined" && apiKey !== "null") {
        if (engine.name !== "Pollinations.ai" || apiKey.length > 10) {
          headers["Authorization"] = `Bearer ${apiKey}`;
        }
      }

      let response: Response | undefined;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          response = await fetch(urlObj.toString(), {
            headers,
            signal: AbortSignal.timeout(engine.timeout || 30000),
          }) as unknown as Response;

          if ((response as any).ok) break;
          if ((response as any).status >= 500 && attempt === 0) {
            await new Promise((r) => setTimeout(r, 1000));
            continue;
          }
          throw new Error(`${engine.name} failed with status ${(response as any).status}`);
        } catch (fetchErr: any) {
          if (attempt === 0 && !fetchErr.message.includes("status")) continue;
          throw fetchErr;
        }
      }

      if (!response || !(response as any).ok) {
        throw new Error(`${engine.name} failed after retries`);
      }

      const contentType = (response as any).headers.get("content-type") || "image/jpeg";
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("Access-Control-Allow-Origin", "*");

      const buffer = await (response as any).arrayBuffer();
      console.log(`[ImageProxy] SUCCESS: ${engine.name}`);
      return res.send(Buffer.from(buffer));
    } catch (error: any) {
      console.warn(`[ImageProxy] ${engine.name} FAILED: ${error.message}`);
      db.prepare("INSERT INTO ai_failures (engine_id, error_message) VALUES (?, ?)").run(engine.id, error.message);
    }
  }

  res.status(500).send("All available AI engines failed to generate the image.");
});

export default router;

import { Router } from "express";
import { getSupabaseAdmin } from "../lib/supabaseAdmin";

const router = Router();

const FALLBACK_PACKAGES = [
  { id: "1", name: "Standard", slug: "standard", price_brl: 29.9, tokens_included: 3000, balance_brl: 29.9, features: ["3.000 tokens", "~6 designs"], is_popular: false, sort_order: 1 },
  { id: "2", name: "Premium", slug: "premium", price_brl: 59.9, tokens_included: 8000, balance_brl: 59.9, features: ["8.000 tokens", "~16 designs", "Melhor custo/token"], is_popular: true, sort_order: 2 },
  { id: "3", name: "Ultimate", slug: "ultimate", price_brl: 99.9, tokens_included: 15000, balance_brl: 99.9, features: ["15.000 tokens", "~30 designs"], is_popular: false, sort_order: 3 },
];

router.get("/", async (_req, res) => {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("packages")
        .select("*")
        .eq("is_active", true)
        .order("sort_order");
      if (!error && data?.length) return res.json(data);
    } catch (e) {
      console.warn("[Packages] Supabase error:", e);
    }
  }
  res.json(FALLBACK_PACKAGES);
});

export default router;

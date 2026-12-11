// ─── BAŞLIK ARAÇLARI: tek dokunuşla iyileştirme + favoriler ─────────────────
// server.js içinden registerCaptionToolRoutes(app, deps) ile bağlanır.
//
//   POST  /api/captions/:id/refine    { action: "shorter" | "funnier" | "rewrite", language? }
//         Seçilen başlığı yeniden yazar ve aynı satırı günceller.
//         Her üretim (post_id) için FREE_REFINES_PER_POST düzenleme ücretsiz; sonrası 1 kredi.
//         Premium sınırsız. Kredi yetersizse 403 + code "NO_CREDITS" (istemci reklam/kredi penceresini açar).
//   PATCH /api/captions/:id/favorite  { favorite: boolean }

const OpenAI = require("openai");

const FREE_REFINES_PER_POST = 2;
const ACTIONS = {
  shorter: "Metni anlamını ve tonunu koruyarak belirgin şekilde KISALT (yaklaşık yarısı kadar). Kancayı ilk satırda tut.",
  funnier: "Metni daha EĞLENCELİ ve esprili yap; görseldeki/konudaki somut detaya dayanan zekice bir mizah kat. Kaba ya da saldırgan olma.",
  rewrite: "Aynı konu ve tonla, öncekinden FARKLI bir açılış ve kurguyla YENİDEN yaz. Kelime tekrarından kaçın.",
};
const LANG_MAP = { tr: "Türkçe", en: "English", de: "Deutsch", fr: "Français", es: "Español", ar: "العربية", ru: "Русский" };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildRefinePrompt({ text, action, langName }) {
  return [
    "Bir sosyal medya gönderisi için yazılmış aşağıdaki başlığı düzenle.",
    `Görev: ${ACTIONS[action]}`,
    `Dil: ${langName}. Hashtag YAZMA (hashtag'ler ayrı tutuluyor). Emojileri orijinalde olduğu kadar kullan.`,
    "Tırnak işareti, açıklama ya da başlık ekleme; yalnızca JSON döndür.",
    'Biçim: {"caption_text": "..."}',
    "",
    "Orijinal başlık:",
    text,
  ].join("\n");
}

function parseRefined(raw) {
  try {
    const parsed = JSON.parse(raw);
    const t = typeof parsed?.caption_text === "string" ? parsed.caption_text.trim() : "";
    return t || null;
  } catch {
    const m = (raw || "").match(/{[\s\S]*}/);
    if (!m) return null;
    try {
      const t = JSON.parse(m[0])?.caption_text;
      return typeof t === "string" && t.trim() ? t.trim() : null;
    } catch {
      return null;
    }
  }
}

function registerCaptionToolRoutes(app, { pool, authenticateToken, openaiFactory }) {
  const makeOpenAI = openaiFactory || (() => new OpenAI({ apiKey: process.env.OPENAI_API_KEY }));

  // Başlangıçta gereken sütun/tabloyu oluştur (diğer migrasyonlardan bağımsız)
  (async () => {
    try {
      await pool.query("ALTER TABLE generated_captions ADD COLUMN IF NOT EXISTS is_favorite BOOLEAN NOT NULL DEFAULT false");
      await pool.query(`CREATE TABLE IF NOT EXISTS caption_refinements (
        id BIGSERIAL PRIMARY KEY,
        user_id TEXT NOT NULL,
        post_id TEXT,
        caption_id TEXT NOT NULL,
        action TEXT NOT NULL,
        charged BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      await pool.query("CREATE INDEX IF NOT EXISTS idx_caption_refinements_post ON caption_refinements(user_id, post_id)");
      console.log("[CaptionTools] is_favorite ve caption_refinements hazır.");
    } catch (err) {
      console.error("[CaptionTools] Migrasyon hatası:", err.message);
    }
  })();

  app.post("/api/captions/:id/refine", authenticateToken, async (req, res) => {
    const captionId = req.params.id;
    const action = req.body?.action;
    if (!UUID_RE.test(String(captionId))) return res.status(400).json({ error: "Geçersiz istek." });
    if (!ACTIONS[action]) return res.status(400).json({ error: "Geçersiz istek." });

    try {
      const capRes = await pool.query(
        "SELECT id, caption_text, hashtags, post_id FROM generated_captions WHERE id = $1 AND user_id = $2",
        [captionId, req.userId],
      );
      const caption = capRes.rows[0];
      if (!caption) return res.status(404).json({ error: "Caption not found" });

      const profRes = await pool.query("SELECT credits, is_premium FROM profiles WHERE id = $1", [req.userId]);
      const profile = profRes.rows[0];
      if (!profile) return res.status(404).json({ error: "Profil bulunamadı." });

      const usedRes = await pool.query(
        "SELECT count(*)::int AS n FROM caption_refinements WHERE user_id = $1 AND post_id IS NOT DISTINCT FROM $2",
        [String(req.userId), caption.post_id],
      );
      const used = usedRes.rows[0].n;
      const isFree = profile.is_premium || used < FREE_REFINES_PER_POST;
      if (!isFree && profile.credits < 1) {
        return res.status(403).json({ error: "Yetersiz kredi. Lütfen kredi yükleyin.", code: "NO_CREDITS" });
      }

      const lang = String(req.body?.language || req.lang || "tr").slice(0, 2);
      const langName = LANG_MAP[lang] || "Türkçe";
      const completion = await makeOpenAI().chat.completions.create({
        model: process.env.REFINE_MODEL || "gpt-4o-mini",
        messages: [{ role: "user", content: buildRefinePrompt({ text: caption.caption_text, action, langName }) }],
        response_format: { type: "json_object" },
        max_tokens: 800,
        temperature: action === "rewrite" ? 0.9 : 0.7,
      });
      const refined = parseRefined(completion.choices?.[0]?.message?.content);
      if (!refined) return res.status(502).json({ error: "Başlık düzenlenemedi. Lütfen tekrar deneyin." });

      // Kredi düşümü, kayıt ve güncelleme tek işlemde: yarış durumunda kredi eksiye düşmesin
      const client = await pool.connect();
      let creditsLeft = profile.credits;
      try {
        await client.query("BEGIN");
        if (!isFree) {
          const dec = await client.query(
            "UPDATE profiles SET credits = credits - 1 WHERE id = $1 AND credits >= 1 RETURNING credits",
            [req.userId],
          );
          if (!dec.rowCount) {
            await client.query("ROLLBACK");
            return res.status(403).json({ error: "Yetersiz kredi. Lütfen kredi yükleyin.", code: "NO_CREDITS" });
          }
          creditsLeft = dec.rows[0].credits;
        }
        await client.query(
          "UPDATE generated_captions SET caption_text = $3 WHERE id = $1 AND user_id = $2",
          [captionId, req.userId, refined],
        );
        await client.query(
          "INSERT INTO caption_refinements (user_id, post_id, caption_id, action, charged) VALUES ($1, $2, $3, $4, $5)",
          [String(req.userId), caption.post_id, String(captionId), action, !isFree],
        );
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        client.release();
      }

      const usedAfter = used + 1;
      return res.json({
        caption: { id: caption.id, caption_text: refined, hashtags: caption.hashtags, post_id: caption.post_id },
        charged: !isFree,
        credits_remaining: creditsLeft,
        free_refines_left: profile.is_premium ? null : Math.max(FREE_REFINES_PER_POST - usedAfter, 0),
      });
    } catch (err) {
      console.error("[Refine] Hata:", err.message);
      return res.status(500).json({ error: "Başlık düzenlenemedi. Lütfen tekrar deneyin." });
    }
  });

  app.patch("/api/captions/:id/favorite", authenticateToken, async (req, res) => {
    const captionId = req.params.id;
    if (!UUID_RE.test(String(captionId))) return res.status(400).json({ error: "Geçersiz istek." });
    const favorite = req.body?.favorite === true;
    try {
      const r = await pool.query(
        "UPDATE generated_captions SET is_favorite = $3 WHERE id = $1 AND user_id = $2 RETURNING id, is_favorite",
        [captionId, req.userId, favorite],
      );
      if (!r.rowCount) return res.status(404).json({ error: "Caption not found" });
      return res.json(r.rows[0]);
    } catch (err) {
      console.error("[Favorite] Hata:", err.message);
      return res.status(500).json({ error: "Sunucu hatası." });
    }
  });
}

module.exports = { registerCaptionToolRoutes, FREE_REFINES_PER_POST, _test: { buildRefinePrompt, parseRefined } };

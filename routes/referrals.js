// ─── ARKADAŞINI DAVET ET ────────────────────────────────────────────────────
// server.js içinden registerReferralRoutes(app, deps) ile bağlanır.
//
//   GET  /api/referral          → kendi kodun, davet sayıları, kod kullanabilir misin
//   POST /api/referral/redeem   { code } → yeni hesap bir davet kodu kullanır, hemen +REWARD kredi alır
//
// Davet eden, davet edilen İLK başlığını ürettiğinde +REWARD kredi alır (sahte hesapla kredi
// biriktirmeyi zorlaştırır). Davet eden en fazla REFERRER_CAP kez ödül alır.
// Misafirler kod alamaz ve kullanamaz; önce hesap açmaları gerekir.
//
// onCaptionGenerated(userId, lang) üretim uç noktalarından çağrılır: uygulama dilini kaydeder
// (bildirim dili için) ve bekleyen davet ödülünü verir.

const REWARD = 3;
const REDEEM_WINDOW_DAYS = 7;
const REFERRER_CAP = 20;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 0/O, 1/I karışmasın
const CODE_RE = /^[A-Z2-9]{6}$/;

function randomCode() {
  const crypto = require("crypto");
  const bytes = crypto.randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

function normalizeCode(raw) {
  return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function registerReferralRoutes(app, { pool, authenticateToken, sendPushNotification = async () => {} }) {
  (async () => {
    try {
      await pool.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS referral_code TEXT");
      await pool.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS app_language TEXT");
      await pool.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now()");
      await pool.query("CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_referral_code ON profiles(referral_code) WHERE referral_code IS NOT NULL");
      await pool.query(`CREATE TABLE IF NOT EXISTS referrals (
        referee_id TEXT PRIMARY KEY,
        referrer_id TEXT NOT NULL,
        code TEXT NOT NULL,
        referee_credits INTEGER NOT NULL DEFAULT 0,
        referrer_credits INTEGER NOT NULL DEFAULT 0,
        referrer_rewarded_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      await pool.query("CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON referrals(referrer_id)");
      console.log("[Referral] referrals tablosu ve profil sütunları hazır.");
    } catch (err) {
      console.error("[Referral] Migrasyon hatası:", err.message);
    }
  })();

  async function ensureCode(userId) {
    const cur = await pool.query("SELECT referral_code FROM profiles WHERE id = $1", [userId]);
    if (cur.rows[0]?.referral_code) return cur.rows[0].referral_code;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const upd = await pool.query(
          "UPDATE profiles SET referral_code = $2 WHERE id = $1 AND referral_code IS NULL RETURNING referral_code",
          [userId, randomCode()],
        );
        if (upd.rowCount) return upd.rows[0].referral_code;
        const again = await pool.query("SELECT referral_code FROM profiles WHERE id = $1", [userId]);
        return again.rows[0]?.referral_code || null; // eşzamanlı istek kodu zaten atadı
      } catch (err) {
        if (err.code !== "23505") throw err; // benzersizlik çakışması → yeni kod dene
      }
    }
    throw new Error("Davet kodu oluşturulamadı");
  }

  /** Bekleyen davet ödülünü davet edene verir. Ödül verildiyse true döner. */
  async function rewardReferrer(refereeId) {
    const client = await pool.connect();
    let referrerId = null;
    let granted = 0;
    try {
      await client.query("BEGIN");
      const pending = await client.query(
        "SELECT referrer_id FROM referrals WHERE referee_id = $1 AND referrer_rewarded_at IS NULL FOR UPDATE",
        [String(refereeId)],
      );
      if (!pending.rowCount) {
        await client.query("ROLLBACK");
        return false;
      }
      referrerId = pending.rows[0].referrer_id;
      // Davet edenin satırını kilitle: aynı anda gelen ödüller sınırı aşmasın
      const referrer = await client.query("SELECT id FROM profiles WHERE id::text = $1 FOR UPDATE", [referrerId]);
      if (referrer.rowCount) {
        const done = await client.query(
          "SELECT count(*)::int AS n FROM referrals WHERE referrer_id = $1 AND referrer_credits > 0",
          [referrerId],
        );
        if (done.rows[0].n < REFERRER_CAP) {
          await client.query("UPDATE profiles SET credits = credits + $1 WHERE id::text = $2", [REWARD, referrerId]);
          granted = REWARD;
        }
      }
      await client.query(
        "UPDATE referrals SET referrer_rewarded_at = now(), referrer_credits = $2 WHERE referee_id = $1",
        [String(refereeId), granted],
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }

    if (granted && referrerId) {
      const lang = await pool.query("SELECT app_language FROM profiles WHERE id::text = $1", [referrerId]);
      const msg = {
        tr: [`🎉 +${REWARD} kredi`, "Davet ettiğin arkadaşın ilk başlığını oluşturdu."],
        en: [`🎉 +${REWARD} credits`, "A friend you invited created their first caption."],
        es: [`🎉 +${REWARD} créditos`, "Un amigo que invitaste creó su primera descripción."],
        pt: [`🎉 +${REWARD} créditos`, "Um amigo que você convidou criou a primeira legenda."],
        fr: [`🎉 +${REWARD} crédits`, "Un ami que tu as invité a créé sa première légende."],
        ru: [`🎉 +${REWARD} кредита`, "Приглашённый вами друг создал первую подпись."],
      }[lang.rows[0]?.app_language || "tr"] || [`🎉 +${REWARD} credits`, "A friend you invited created their first caption."];
      sendPushNotification(
        referrerId,
        msg[0],
        msg[1],
        { type: "referral_reward", screen: "invite" },
      ).catch(() => {});
    }
    return granted > 0;
  }

  async function onCaptionGenerated(userId, lang) {
    try {
      if (["tr", "en", "es", "pt", "fr", "ru"].includes(lang)) {
        await pool.query(
          "UPDATE profiles SET app_language = $2 WHERE id = $1 AND app_language IS DISTINCT FROM $2",
          [userId, lang],
        );
      }
      await rewardReferrer(userId);
    } catch (err) {
      console.error("[Referral] Üretim sonrası hata:", err.message);
    }
  }

  app.get("/api/referral", authenticateToken, async (req, res) => {
    try {
      const me = await pool.query(
        `SELECT is_guest, created_at > now() - ($2 || ' days')::interval AS is_new
           FROM profiles WHERE id = $1`,
        [req.userId, String(REDEEM_WINDOW_DAYS)],
      );
      if (!me.rowCount) return res.status(404).json({ error: "Kullanıcı bulunamadı." });
      if (me.rows[0].is_guest) {
        return res.json({ code: null, is_guest: true, invited: 0, rewarded: 0, reward: REWARD, can_redeem: false, redeemed: false });
      }
      const code = await ensureCode(req.userId);
      const stats = await pool.query(
        `SELECT count(*)::int AS invited, count(*) FILTER (WHERE referrer_credits > 0)::int AS rewarded
           FROM referrals WHERE referrer_id = $1`,
        [String(req.userId)],
      );
      const mine = await pool.query("SELECT 1 FROM referrals WHERE referee_id = $1", [String(req.userId)]);
      res.json({
        code,
        is_guest: false,
        invited: stats.rows[0].invited,
        rewarded: stats.rows[0].rewarded,
        reward: REWARD,
        cap: REFERRER_CAP,
        redeemed: mine.rowCount > 0,
        can_redeem: mine.rowCount === 0 && me.rows[0].is_new !== false,
      });
    } catch (err) {
      console.error("[Referral] GET hatası:", err.message);
      res.status(500).json({ error: "Sunucu hatası." });
    }
  });

  app.post("/api/referral/redeem", authenticateToken, async (req, res) => {
    const code = normalizeCode(req.body?.code);
    if (!CODE_RE.test(code)) return res.status(400).json({ error: "Davet kodu bulunamadı.", code: "NOT_FOUND" });

    const client = await pool.connect();
    let credits;
    try {
      await client.query("BEGIN");
      const me = await client.query(
        `SELECT is_guest, created_at > now() - ($2 || ' days')::interval AS is_new
           FROM profiles WHERE id = $1 FOR UPDATE`,
        [req.userId, String(REDEEM_WINDOW_DAYS)],
      );
      if (!me.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Kullanıcı bulunamadı." });
      }
      if (me.rows[0].is_guest) {
        await client.query("ROLLBACK");
        return res.status(403).json({ error: "Davet kodu için önce hesap oluştur.", code: "GUEST" });
      }
      if (me.rows[0].is_new === false) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Davet kodu yalnızca yeni hesaplarda kullanılabilir.", code: "TOO_OLD" });
      }
      const referrer = await client.query("SELECT id, is_guest FROM profiles WHERE referral_code = $1", [code]);
      if (!referrer.rowCount || referrer.rows[0].is_guest) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Davet kodu bulunamadı.", code: "NOT_FOUND" });
      }
      const referrerId = String(referrer.rows[0].id);
      if (referrerId === String(req.userId)) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Kendi davet kodunu kullanamazsın.", code: "OWN_CODE" });
      }
      const ins = await client.query(
        `INSERT INTO referrals (referee_id, referrer_id, code, referee_credits)
         VALUES ($1, $2, $3, $4) ON CONFLICT (referee_id) DO NOTHING RETURNING referee_id`,
        [String(req.userId), referrerId, code, REWARD],
      );
      if (!ins.rowCount) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "Zaten bir davet kodu kullandın.", code: "ALREADY" });
      }
      const upd = await client.query("UPDATE profiles SET credits = credits + $1 WHERE id = $2 RETURNING credits", [REWARD, req.userId]);
      credits = upd.rows[0].credits;
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      console.error("[Referral] redeem hatası:", err.message);
      return res.status(500).json({ error: "Sunucu hatası." });
    } finally {
      client.release();
    }

    // Kodu kullanmadan önce zaten başlık ürettiyse davet edenin ödülünü hemen ver
    try {
      const has = await pool.query("SELECT 1 FROM generated_captions WHERE user_id = $1 LIMIT 1", [req.userId]);
      if (has.rowCount) await rewardReferrer(req.userId);
    } catch (err) {
      console.error("[Referral] anında ödül hatası:", err.message);
    }

    res.json({ credits, reward: REWARD });
  });

  return { onCaptionGenerated, rewardReferrer };
}

module.exports = { registerReferralRoutes, _test: { normalizeCode, randomCode, REWARD, REFERRER_CAP } };

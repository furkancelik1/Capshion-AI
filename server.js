require("dotenv").config({ quiet: true });

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const compression = require("compression");
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const OpenAI = require("openai");
const { resolveSocialEmail, linkAppleIdentity } = require("./routes/oauthVerify");
const { syncFromRevenueCat, grantCreditsOnce } = require("./routes/purchaseVerify");


const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const ALLOWED_ORIGINS = (process.env.CORS_ORIGIN || "http://localhost:8081,http://localhost:19006").split(",");

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Çok fazla istek. Lütfen daha sonra tekrar deneyin." }
});
const apiLimiter = rateLimit({ windowMs: 60 * 1000, max: 200, standardHeaders: true, legacyHeaders: false });
// Misafir hesabı ücretsiz kredi verdiği için IP başına saatte en fazla birkaç tane açılabilir
const guestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Çok fazla istek. Lütfen daha sonra tekrar deneyin." }
});

// "Önce dene": misafir 2 kredi alır, hesap oluşturunca +3 (toplam normal kayıttaki 5 krediye eşit)
const GUEST_CREDITS = 2;
const SIGNUP_CREDITS = 5;
const GUEST_UPGRADE_BONUS = SIGNUP_CREDITS - GUEST_CREDITS;

const upload = multer({
  storage,
  limits: { fileSize: parseInt(process.env.MAX_FILE_SIZE || "10485760"), files: parseInt(process.env.MAX_FILES || "5") },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|webp|heic/;
    const extOk = allowed.test(path.extname(file.originalname).toLowerCase());
    const mimeOk = allowed.test(file.mimetype.split("/")[1]);
    cb(null, extOk || mimeOk);
  },
});

if (!fs.existsSync("uploads")) fs.mkdirSync("uploads");

const app = express();
app.set('trust proxy', 1);
// Uygulama dili Accept-Language ile gelir; Türkçe dışındaki dillerde hata mesajları İngilizceye çevrilir
const EN_ERRORS = {
  "Çok fazla istek. Lütfen daha sonra tekrar deneyin.": "Too many requests. Please try again later.",
  "E-posta ve şifre zorunludur.": "Email and password are required.",
  "Şifre en az 6 karakter olmalıdır.": "Password must be at least 6 characters.",
  "Bu e-posta adresi zaten kayıtlı.": "This email is already registered.",
  "Sunucu hatası. Lütfen daha sonra tekrar deneyin.": "Server error. Please try again later.",
  "E-posta veya şifre hatalı.": "Incorrect email or password.",
  "Sağlayıcı veya kimlik bilgisi eksik.": "Missing provider or credentials.",
  "Giriş doğrulanamadı. Lütfen tekrar deneyin.": "Couldn't verify sign-in. Please try again.",
  "Profil bulunamadı.": "Profile not found.",
  "Sunucu hatası.": "Server error.",
  "Satın alma senkronize edilemedi.": "Couldn't sync your purchase.",
  "En az bir görsel gereklidir.": "At least one image is required.",
  "En az bir görsel (base64) gereklidir.": "At least one image is required.",
  "Kullanıcı bulunamadı.": "User not found.",
  "Yetersiz kredi. Lütfen kredi yükleyin.": "Not enough credits. Please top up your credits.",
  "Altyazı oluşturulamadı.": "Couldn't generate captions.",
  "Hesap bulunamadı.": "Account not found.",
  "Apple ile yeniden doğrulama gerekiyor.": "Please sign in with Apple again to continue.",
  "Hesap silinemedi. Lütfen tekrar dene.": "Couldn't delete your account. Please try again.",
  "Geçersiz görsel verisi.": "Invalid image data.",
  "Şu anda açıklama oluşturulamadı. Lütfen tekrar dene.": "Couldn't generate captions right now. Please try again.",
  "Geçersiz oturum.": "Invalid session.",
  "Oturum bulunamadı.": "Session not found.",
  "Geçersiz geri bildirim.": "Invalid feedback.",
  "Geçersiz tercih.": "Invalid preference.",
  "Misafir oturumu başlatılamadı.": "Couldn't start a guest session.",
  "Başlık düzenlenemedi. Lütfen tekrar deneyin.": "Couldn't edit the caption. Please try again.",
  "Geçersiz istek.": "Invalid request.",
  "Davet kodu bulunamadı.": "Invite code not found.",
  "Davet kodu için önce hesap oluştur.": "Create an account first to use an invite code.",
  "Davet kodu yalnızca yeni hesaplarda kullanılabilir.": "Invite codes can only be used on new accounts.",
  "Kendi davet kodunu kullanamazsın.": "You can't use your own invite code.",
  "Zaten bir davet kodu kullandın.": "You've already used an invite code.",
};
app.use((req, res, next) => {
  const al = (req.get("accept-language") || "").toLowerCase();
  req.lang = al && !al.startsWith("tr") ? "en" : "tr";
  if (req.lang === "en") {
    const json = res.json.bind(res);
    res.json = (body) => {
      if (body && typeof body.error === "string" && EN_ERRORS[body.error]) {
        body = { ...body, error: EN_ERRORS[body.error] };
      }
      return json(body);
    };
  }
  next();
});
app.use(helmet());
app.use(compression());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(cors({ origin: ALLOWED_ORIGINS, methods: ["GET", "POST", "PUT", "DELETE"], credentials: true }));
app.use(express.json({
  limit: "50mb",
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  },
}));
app.use(express.urlencoded({ extended: true }));
app.use("/uploads", authenticateToken, express.static("uploads"));

if (!process.env.DATABASE_URL) {
  console.error("[DB] DATABASE_URL ortam değişkeni gerekli!");
  process.exit(1);
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
  query_timeout: 10000,
});

if (!process.env.JWT_SECRET) {
  console.error("[Auth] JWT_SECRET ortam değişkeni gerekli!");
  process.exit(1);
}


const JWT_SECRET = process.env.JWT_SECRET;

pool.on("error", (err) => {
  console.error("[DB] Pool hatası:", err.message);
});

async function dbHealthCheck() {
  try {
    await pool.query("SELECT 1");
    console.log("[DB] PostgreSQL bağlantısı başarılı");
    return true;
  } catch (err) {
    console.error("[DB] PostgreSQL bağlantı HATASI:", err.message);
    return false;
  }
}

// Genel API rate limiting (authLimiter yalnızca register/login uç noktalarında uygulanır)
app.use("/api", apiLimiter);

// ─── MİSAFİR ("ÖNCE DENE") ───
// Uygulama, kullanıcı hesap açmadan önce bir misafir hesabıyla çalışır. Misafir sonradan
// kayıt olur ya da giriş yaparsa istemci misafir token'ını Authorization başlığında gönderir;
// burada o misafir hesabı gerçek hesaba dönüştürülür ya da mevcut hesaba taşınır.

/** İstekteki token bir misafir hesabına aitse onun id'sini döner, değilse null. */
async function guestIdFromRequest(req) {
  const header = req.headers["authorization"];
  const token = header && header.split(" ")[1];
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const r = await pool.query("SELECT id FROM profiles WHERE id = $1 AND is_guest = true", [decoded.userId]);
    return r.rows[0]?.id ?? null;
  } catch {
    return null;
  }
}

/** Misafir hesabını yeni gerçek hesaba çevirir (aynı satır: geçmiş ve krediler korunur). */
async function convertGuest(guestId, { email, passwordHash, ageRange }) {
  const r = await pool.query(
    `UPDATE profiles
        SET email = $2, password_hash = $3, age_range = COALESCE($4, age_range),
            is_guest = false, credits = credits + $5
      WHERE id = $1 AND is_guest = true
      RETURNING id, email`,
    [guestId, email, passwordHash, ageRange || null, GUEST_UPGRADE_BONUS],
  );
  return r.rows[0] || null;
}

/**
 * Misafirin verisini mevcut hesaba taşır ve misafir hesabı siler. Hata girişi engellemez.
 * Taşınanlar: başlıklar, Hook Lab oturumları, satın alma kayıtları (aynı işlem tekrar
 * kullanılamasın diye) ve ücretsiz misafir kredisinin üstündeki krediler (satın alınan /
 * reklamla kazanılan). Ücretsiz 2 kredi taşınmaz; böylece misafir açıp birleştirerek kredi biriktirilemez.
 */
async function mergeGuestInto(guestId, userId) {
  if (!guestId || String(guestId) === String(userId)) return;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const guestRow = await client.query(
      "SELECT credits, is_premium FROM profiles WHERE id = $1 AND is_guest = true FOR UPDATE",
      [guestId],
    );
    if (!guestRow.rowCount) {
      await client.query("ROLLBACK");
      return;
    }
    const { credits: guestCredits, is_premium: guestPremium } = guestRow.rows[0];
    const surplus = Math.max((guestCredits || 0) - GUEST_CREDITS, 0);
    await client.query(
      "UPDATE profiles SET credits = credits + $2, is_premium = (is_premium OR $3) WHERE id = $1",
      [userId, surplus, !!guestPremium],
    );

    await client.query("UPDATE generated_captions SET user_id = $2 WHERE user_id = $1", [guestId, userId]);
    // Bu tablolar her ortamda olmayabilir; biri yoksa diğerleri yine taşınsın
    for (const table of ["hook_lab_sessions", "credit_grants", "ad_rewards"]) {
      await client.query(`SAVEPOINT mv_${table}`);
      try {
        await client.query(`UPDATE ${table} SET user_id = $2 WHERE user_id = $1`, [guestId, userId]);
      } catch (e) {
        await client.query(`ROLLBACK TO SAVEPOINT mv_${table}`);
        console.warn(`[Guest] ${table} taşınamadı:`, e.message);
      }
    }
    await client.query("DELETE FROM profiles WHERE id = $1 AND is_guest = true", [guestId]);
    if (surplus) console.log("[Guest] Taşınan kredi:", surplus);
    await client.query("COMMIT");
    console.log("[Guest] Misafir hesabı mevcut hesaba taşındı:", guestId, "→", userId);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[Guest] Taşıma hatası:", err.message);
  } finally {
    client.release();
  }
}

app.post("/api/auth/guest", guestLimiter, async (req, res) => {
  try {
    // Benzersiz ve hiçbir zaman gerçek bir adrese denk gelmeyen yer tutucu e-posta (.invalid alan adı)
    const placeholderEmail = `guest-${crypto.randomUUID()}@guest.capshion.invalid`;
    const hashedPassword = await bcrypt.hash(crypto.randomUUID(), 10);
    const result = await pool.query(
      `INSERT INTO profiles (email, password_hash, credits, is_guest, created_at)
       VALUES ($1, $2, $3, true, NOW())
       RETURNING id`,
      [placeholderEmail, hashedPassword, GUEST_CREDITS],
    );
    const userId = result.rows[0].id;
    const token = jwt.sign({ userId, guest: true }, JWT_SECRET, { expiresIn: "365d" });
    console.log("[Guest] Misafir hesabı oluşturuldu, id:", userId);
    return res.status(201).json({ user: { id: userId, email: null, is_guest: true }, token });
  } catch (err) {
    console.error("[Guest] Hata:", err.message);
    return res.status(500).json({ error: "Misafir oturumu başlatılamadı." });
  }
});

app.post("/api/auth/register", authLimiter, async (req, res) => {
  console.log(
    "[Register] İstek alındı, body:",
    JSON.stringify({ ...req.body, password: "***" }),
  );

  try {
    const { email, password, ageRange } = req.body;

    if (!email || !password) {
      console.log("[Register] Eksik alanlar - email veya şifre yok");
      return res.status(400).json({ error: "E-posta ve şifre zorunludur." });
    }

    if (password.length < 6) {
      console.log("[Register] Şifre çok kısa");
      return res
        .status(400)
        .json({ error: "Şifre en az 6 karakter olmalıdır." });
    }

    console.log("[Register] Email kontrol ediliyor:", email);
    const existing = await pool.query(
      "SELECT id FROM profiles WHERE email = $1",
      [email],
    );
    if (existing.rows.length > 0) {
      console.log("[Register] Bu e-posta zaten kayıtlı:", email);
      return res
        .status(409)
        .json({ error: "Bu e-posta adresi zaten kayıtlı." });
    }

    console.log("[Register] Şifre hash'leniyor...");
    const hashedPassword = await bcrypt.hash(password, 10);

    // Misafir olarak deneyen kullanıcı kayıt oluyorsa aynı hesabı gerçek hesaba çevir
    const guestId = await guestIdFromRequest(req);
    let userId;
    if (guestId) {
      const converted = await convertGuest(guestId, { email, passwordHash: hashedPassword, ageRange });
      if (converted) {
        userId = converted.id;
        console.log("[Register] Misafir hesabı gerçek hesaba çevrildi, id:", userId);
      }
    }

    if (!userId) {
      console.log("[Register] Kullanıcı veritabanına ekleniyor...");
      const result = await pool.query(
        `INSERT INTO profiles (email, password_hash, age_range, credits, created_at)
         VALUES ($1, $2, $3, $4, NOW())
         RETURNING id`,
        [email, hashedPassword, ageRange || null, SIGNUP_CREDITS],
      );
      userId = result.rows[0].id;
    }
    console.log("[Register] Kullanıcı oluşturuldu, id:", userId);

    const token = jwt.sign(
      { userId, email },
      JWT_SECRET,
      { expiresIn: "365d" }
    );

    return res.status(201).json({
      user: { id: userId, email },
      token,
      message: "Kayıt başarılı",
    });
  } catch (err) {
    console.error("[Register] Hata:", err.message);
    console.error("[Register] Stack:", err.stack);
    return res
      .status(500)
      .json({ error: "Sunucu hatası. Lütfen daha sonra tekrar deneyin." });
  }
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  console.log(
    "[Login] İstek alındı, body:",
    JSON.stringify({ ...req.body, password: "***" }),
  );

  try {
    const { email, password } = req.body;

    if (!email || !password) {
      console.log("[Login] Eksik alanlar");
      return res.status(400).json({ error: "E-posta ve şifre zorunludur." });
    }

    console.log("[Login] Kullanıcı aranıyor:", email);
    const result = await pool.query(
      "SELECT id, email, password_hash FROM profiles WHERE email = $1",
      [email],
    );
    const user = result.rows[0];

    if (!user) {
      console.log("[Login] Kullanıcı bulunamadı:", email);
      return res.status(401).json({ error: "E-posta veya şifre hatalı." });
    }

    console.log("[Login] Şifre doğrulanıyor...");
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      console.log("[Login] Yanlış şifre:", email);
      return res.status(401).json({ error: "E-posta veya şifre hatalı." });
    }

    // Misafir olarak üretilen başlıklar mevcut hesaba taşınır
    await mergeGuestInto(await guestIdFromRequest(req), user.id);

    const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, {
      expiresIn: "365d",
    });

    console.log("[Login] Başarılı, kullanıcı id:", user.id);
    return res.json({ user: { id: user.id, email: user.email }, token });
  } catch (err) {
    console.error("[Login] Hata:", err.message);
    console.error("[Login] Stack:", err.stack);
    return res
      .status(500)
      .json({ error: "Sunucu hatası. Lütfen daha sonra tekrar deneyin." });
  }
});

app.post("/api/auth/social-login", authLimiter, async (req, res) => {
  console.log("[SocialLogin] İstek alındı, provider:", req.body?.provider);
  try {
    const { provider, idToken, email: rawEmail } = req.body;

    if (!provider || !idToken) {
      return res.status(400).json({ error: "Sağlayıcı veya kimlik bilgisi eksik." });
    }

    // Kimlik YALNIZCA sağlayıcının imzaladığı token'dan alınır (routes/oauthVerify.js).
    // İstemcinin gönderdiği e-posta (rawEmail) kimlik doğrulamada KULLANILMAZ.
    let social;
    try {
      social = await resolveSocialEmail({ provider, idToken, pool });
    } catch (verifyErr) {
      console.warn(`[SocialLogin] Doğrulama reddedildi (${provider}):`, verifyErr.message);
      return res.status(verifyErr.status || 401).json({ error: verifyErr.status === 400 ? verifyErr.message : "Giriş doğrulanamadı. Lütfen tekrar deneyin." });
    }
    const verifiedEmail = typeof social === "string" ? social : social.email;
    if (rawEmail && rawEmail.toLowerCase().trim() !== verifiedEmail) {
      console.warn("[SocialLogin] İstemci e-postası token ile uyuşmuyor; token esas alındı.");
    }

    const email = verifiedEmail.toLowerCase().trim();

    // Kullanıcı mevcut mu kontrol et
    let userResult = await pool.query(
      "SELECT id, email FROM profiles WHERE email = $1",
      [email]
    );

    let user = userResult.rows[0];
    const guestId = await guestIdFromRequest(req);

    // Kayıtlı değilse otomatik oluştur (misafir olarak deniyorsa misafir hesabını dönüştür)
    if (!user) {
      const randomPassword = crypto.randomUUID();
      const hashedPassword = await bcrypt.hash(randomPassword, 10);
      if (guestId) {
        user = await convertGuest(guestId, { email, passwordHash: hashedPassword });
        if (user) console.log("[SocialLogin] Misafir hesabı gerçek hesaba çevrildi:", email, user.id);
      }
      if (!user) {
        console.log("[SocialLogin] Yeni profil oluşturuluyor:", email);
        const insertResult = await pool.query(
          `INSERT INTO profiles (email, password_hash, credits, created_at)
           VALUES ($1, $2, $3, NOW())
           RETURNING id, email`,
          [email, hashedPassword, SIGNUP_CREDITS]
        );
        user = insertResult.rows[0];
      }
    } else {
      console.log("[SocialLogin] Mevcut kullanıcı ile giriş yapıldı:", email, user.id);
      await mergeGuestInto(guestId, user.id);
    }

    if (typeof social === "object" && social.appleSubject && social.needsLink) {
      await linkAppleIdentity(pool, social.appleSubject, user.id);
    }

    const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, {
      expiresIn: "365d",
    });

    return res.json({
      user: { id: user.id, email: user.email },
      token,
      message: "Giriş başarılı",
    });
  } catch (err) {
    console.error("[SocialLogin] Hata:", err.message);
    console.error("[SocialLogin] Stack:", err.stack);
    return res
      .status(500)
      .json({ error: "Sunucu hatası. Lütfen daha sonra tekrar deneyin." });
  }
});

function authenticateToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) {
    console.log("[Auth] Token eksik");
    return res.status(401).json({ error: "Session not found. Please sign in again." });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      console.log("[Auth] Geçersiz token:", err.message);
      return res.status(403).json({ error: "Session not found. Please sign in again." });
    }
    req.userId = decoded.userId;
    next();
  });
}

app.get("/api/auth/profile", authenticateToken, async (req, res) => {
  console.log("[Profile] İstek alındı, userId:", req.userId);
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  res.set("Pragma", "no-cache");
  try {
    const result = await pool.query(
      "SELECT id, email, age_range, credits AS credits_remaining, is_premium, is_guest FROM profiles WHERE id = $1",
      [req.userId],
    );
    if (!result.rows[0]) {
      return res.status(404).json({ error: "Profil bulunamadı." });
    }
    // Misafirin yer tutucu e-postası istemciye gösterilmez
    if (result.rows[0].is_guest) result.rows[0].email = null;
    console.log("[Profile] Gönderiliyor:", JSON.stringify(result.rows[0]));
    res.json(result.rows[0]);
  } catch (err) {
    console.error("[Profile] Hata:", err.message);
    res.status(500).json({ error: "Sunucu hatası." });
  }
});

app.put("/api/auth/profile/age", authenticateToken, async (req, res) => {
  console.log("[Profile Age] Güncelleme, userId:", req.userId);
  try {
    const { ageRange } = req.body;
    await pool.query("UPDATE profiles SET age_range = $1 WHERE id = $2", [ageRange, req.userId]);
    res.json({ message: "Güncellendi" });
  } catch (err) {
    console.error("[Profile Age] Hata:", err.message);
    res.status(500).json({ error: "Sunucu hatası." });
  }
});

app.post("/api/auth/push-token", authenticateToken, async (req, res) => {
  console.log("[Push Token] Kayıt, userId:", req.userId);
  try {
    const { pushToken } = req.body;
    if (!pushToken) {
      return res.status(400).json({ error: "pushToken gerekli." });
    }
    await pool.query("UPDATE profiles SET push_token = $1 WHERE id = $2", [pushToken, req.userId]);
    // Sunucudan gönderilen bildirimlerin dili için (misafir geri çağırma, davet ödülü)
    pool.query("UPDATE profiles SET app_language = $2 WHERE id = $1", [req.userId, req.lang])
      .catch((err) => console.error("[Push Token] Dil kaydedilemedi:", err.message));
    console.log("[Push Token] Başarıyla kaydedildi, userId:", req.userId);
    res.json({ message: "Push token kaydedildi." });
  } catch (err) {
    console.error("[Push Token] Hata:", err.message);
    res.status(500).json({ error: "Sunucu hatası." });
  }
});

app.get("/api/captions", authenticateToken, async (req, res) => {
  console.log("[Captions] İstek alındı, userId:", req.userId);
  try {
    const result = await pool.query(
      "SELECT id, caption_text, hashtags, created_at, post_id, image_url, is_favorite FROM generated_captions WHERE user_id = $1 ORDER BY created_at DESC",
      [req.userId],
    );
    res.json(result.rows);
  } catch (err) {
    console.error("[Captions] Hata:", err.message);
    res.status(500).json({ error: "Sunucu hatası." });
  }
});

app.get("/api/captions/post/:postId", authenticateToken, async (req, res) => {
  console.log("[Captions] PostID ile sorgu, userId:", req.userId, "postId:", req.params.postId);
  try {
    const result = await pool.query(
      "SELECT id, caption_text, hashtags, created_at, post_id, image_url, is_favorite FROM generated_captions WHERE post_id = $1 AND user_id = $2 ORDER BY id",
      [req.params.postId, req.userId],
    );
    res.json(result.rows);
  } catch (err) {
    console.error("[Captions] PostID sorgu hatası:", err.message);
    res.status(500).json({ error: "Sunucu hatası." });
  }
});

app.delete("/api/captions/:id", authenticateToken, async (req, res) => {
  console.log("[Captions] Silme isteği, userId:", req.userId, "captionId:", req.params.id);
  try {
    const result = await pool.query(
      "DELETE FROM generated_captions WHERE id = $1 AND user_id = $2 RETURNING id",
      [req.params.id, req.userId],
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: "Caption not found" });
    }
    res.json({ message: "Silindi" });
  } catch (err) {
    console.error("[Captions] Silme hatası:", err.message);
    res.status(500).json({ error: "Sunucu hatası." });
  }
});

// ─── INSTANT IN-APP PURCHASE SYNC ENDPOINT ─────────────────────────────────
app.post("/api/purchases/sync", authenticateToken, async (req, res) => {
  // İstemcinin gönderdiği productId / isSubscription'a GÜVENİLMEZ (routes/purchaseVerify.js).
  // Premium ve krediler RevenueCat sunucusundan doğrulanarak uygulanır; yoksa webhook bekler.
  const userId = req.userId;
  try {
    const result = await syncFromRevenueCat(pool, userId);
    if (!result.verified) {
      console.warn("[Purchases Sync] REVENUECAT_SECRET_API_KEY tanımlı değil; doğrulama yapılamadı, webhook beklenecek.");
    } else if (result.premium || result.creditsAdded) {
      console.log(`[Purchases Sync] Kullanıcı ${userId}: premium=${result.premium}, +${result.creditsAdded} kredi (RevenueCat doğrulamalı).`);
    }

    const finalProfile = await pool.query(
      "SELECT id, email, age_range, credits AS credits_remaining, is_premium FROM profiles WHERE id = $1",
      [userId]
    );

    res.json({ success: true, verified: result.verified, profile: finalProfile.rows[0] });
  } catch (err) {
    console.error("[Purchases Sync] Hata:", err.message);
    res.status(500).json({ error: "Satın alma senkronize edilemedi." });
  }
});


const REVENUECAT_PREMIUM_GRANT_EVENTS = ["INITIAL_PURCHASE", "RENEWAL", "NON_RENEWING_PURCHASE"];
const REVENUECAT_PREMIUM_REVOKE_EVENTS = ["EXPIRATION", "CANCELLATION"];

app.post("/api/webhooks/revenuecat", async (req, res) => {
  const rawWebhookSecret = process.env.REVENUECAT_WEBHOOK_SECRET;
  if (rawWebhookSecret) {
    // Railway değişkenine yanlışlıkla "Bearer " önekiyle birlikte girilmiş olabilir; her durumda tek "Bearer " ile karşılaştır.
    const webhookSecret = rawWebhookSecret.trim().replace(/^Bearer\s+/i, "");
    const authHeader = req.headers["authorization"];
    if (authHeader !== `Bearer ${webhookSecret}`) {
      console.warn("[RevenueCat Webhook] Yetkisiz istek reddedildi.");
      return res.status(401).json({ error: "Unauthorized" });
    }
  } else if (process.env.ALLOW_UNSIGNED_REVENUECAT_WEBHOOK !== "true") {
    // İmzasız webhook kabul edilirse herkes istediği kullanıcıyı Premium yapabilir
    console.error("[RevenueCat Webhook] REVENUECAT_WEBHOOK_SECRET tanımlı değil; istek reddedildi.");
    return res.status(503).json({ error: "Webhook yapılandırılmamış." });
  } else {
    console.warn("[RevenueCat Webhook] İmzasız webhook kabul ediliyor (ALLOW_UNSIGNED_REVENUECAT_WEBHOOK=true, yalnızca yerel test).");
  }

  const event = req.body?.event;
  if (!event || !event.type || !event.app_user_id) {
    console.warn("[RevenueCat Webhook] Geçersiz payload:", JSON.stringify(req.body));
    return res.status(400).json({ error: "Geçersiz webhook payload." });
  }

  console.log(
    `[RevenueCat Webhook] Event alındı: ${event.type}, app_user_id: ${event.app_user_id}, product_id: ${event.product_id}`,
  );

  // Anonim RevenueCat kullanıcılarını atla, integer veya UUID formatındaki tüm gerçek kullanıcı ID'lerini kabul et
  if (String(event.app_user_id).startsWith("$RCAnonymousID")) {
    console.warn(
      `[RevenueCat Webhook] app_user_id anonim RevenueCat ID'si, atlanıyor: ${event.app_user_id}`,
    );
    return res.json({ received: true, skipped: "anonymous_app_user_id" });
  }

  const prodId = (event.product_id || "").toLowerCase();
  const isCredit = prodId.includes("credit") || /\d+/.test(prodId);
  const creditNumMatch = prodId.match(/(\d+)/);

  try {
    if (isCredit && creditNumMatch && !prodId.includes("sub") && !prodId.includes("monthly")) {
      const creditsToAdd = parseInt(creditNumMatch[1], 10);
      if (REVENUECAT_PREMIUM_GRANT_EVENTS.includes(event.type)) {
        // Aynı alım uygulama senkronizasyonu ya da webhook tekrarıyla ikinci kez kredi vermesin
        const tx = event.transaction_id || event.original_transaction_id || event.id;
        try {
          const g = await grantCreditsOnce(pool, { transactionId: tx, userId: event.app_user_id, productId: event.product_id, source: "webhook" });
          console.log(`[RevenueCat Webhook] Kredi (${event.type}) tx=${tx}: ${g.granted ? `+${g.added}, yeni bakiye ${g.credits}` : g.reason}`);
        } catch (grantErr) {
          if (grantErr.code !== "42P01") throw grantErr;
          // credit_grants migration'ı henüz yoksa eski davranış (satın alma kaybolmasın)
          const updateResult = await pool.query(
            "UPDATE profiles SET credits = credits + $1 WHERE id = $2 RETURNING id, credits",
            [creditsToAdd, event.app_user_id],
          );
          console.warn(`[RevenueCat Webhook] credit_grants yok, tekrar korumasız ${creditsToAdd} kredi eklendi (${updateResult.rows.length ? "ok" : "kullanıcı yok"}).`);
        }
      } else {
        console.log(`[RevenueCat Webhook] Kredi ürünü için işlenmeyen event tipi: ${event.type}`);
      }
    } else if (REVENUECAT_PREMIUM_GRANT_EVENTS.includes(event.type)) {
      const updateResult = await pool.query(
        "UPDATE profiles SET is_premium = true WHERE id = $1 RETURNING id",
        [event.app_user_id],
      );
      if (updateResult.rows.length === 0) {
        console.warn(`[RevenueCat Webhook] Kullanıcı bulunamadı: ${event.app_user_id}`);
      } else {
        console.log(
          `[RevenueCat Webhook] Kullanıcı ${event.app_user_id} Premium yapıldı (${event.type}).`,
        );
      }
    } else if (event.type === "CANCELLATION" && event.expiration_at_ms && Number(event.expiration_at_ms) > Date.now()) {
      // Otomatik yenileme kapatıldı ama ödenen dönem sürüyor → Premium EXPIRATION'a kadar devam
      console.log(`[RevenueCat Webhook] ${event.app_user_id} yenilemeyi iptal etti; Premium ${new Date(Number(event.expiration_at_ms)).toISOString()} tarihine kadar sürüyor.`);
    } else if (REVENUECAT_PREMIUM_REVOKE_EVENTS.includes(event.type)) {
      const updateResult = await pool.query(
        "UPDATE profiles SET is_premium = false WHERE id = $1 RETURNING id",
        [event.app_user_id],
      );
      if (updateResult.rows.length === 0) {
        console.warn(`[RevenueCat Webhook] Kullanıcı bulunamadı: ${event.app_user_id}`);
      } else {
        console.log(
          `[RevenueCat Webhook] Kullanıcı ${event.app_user_id} Premium'dan çıkarıldı (${event.type}).`,
        );
      }
    } else {
      console.log(`[RevenueCat Webhook] İşlenmeyen event tipi: ${event.type}`);
    }
  } catch (dbErr) {
    console.error("[RevenueCat Webhook] Veritabanı güncelleme hatası:", dbErr.message);
    return res.status(500).json({ error: "Veritabanı güncellenemedi." });
  }

  res.json({ received: true });
});

// ─── MASTER SYSTEM PROMPT BUILDER ───────────────────────────────────────────
function buildSystemPrompt({ gender, tone, length, useEmojis, useHashtags, ageRange, customPrompt, isPremium, carouselMode, isPerImage, imageCount, langName }) {
  const bannedWords = "'Unleash', 'elevate', 'transformative', 'journey', 'delve', 'embrace', 'captivating', 'unlock', 'unlock the potential', 'world of', 'Dive into', 'Elevate your', 'Discover the magic', \"Let's delve\", 'Find your', \"It's time to\", 'Get ready to', 'Let your', 'Radiate confidence', 'Step into', 'Your inner', 'Channel your', 'The ultimate guide to', 'Gelin hep beraber', 'Unutmayın ki'";

  // 1. TEMEL PERSONA VE KURALLAR
  let prompt = `Sen keşfette öne çıkan hesapların caption'larını yazan deneyimli bir sosyal medya içerik yazarısın. "Hype" senin için argo değil, ENERJİ demek: özgüvenli, net, merak uyandıran ve görsele tam oturan bir dil. Görevin, verilen görsel için insanların durup okuduğu, akılda kalan caption'lar üretmek.

KESİN KURALLAR (BUNLARA UYMAZSAN SİSTEM ÇÖKER):
1. GÜÇLÜ İLK SATIR: İlk satır tek başına okunduğunda bile ilgi çekmeli. Instagram yaklaşık ilk 125 karakterden sonra metni kesiyor, bu yüzden asıl etki bu alanda olmalı. İşe yarayan açılışlar: beklenmedik bir detay, cesur ama savunulabilir bir iddia, yarım bırakılmış bir an, kendine özgü bir gözlem. Selamlama, "Bugün..." veya görseli düz betimleyen cümlelerle ASLA başlama.
2. GÖRSELE ÖZEL OL: Her caption bu fotoğrafa ait somut bir detaydan (mekan, ışık, kıyafet, renk, an) beslenmeli. Her fotoğrafa yapıştırılabilecek genel cümleler yazma. Kendine sor: "Bu cümle başka bir fotoğrafın altına da yazılabilir mi?" Cevap evetse, yeniden yaz.
3. "BEN" DİLİ (BİRİNCİ TEKİL ŞAHIS): Metni HER ZAMAN fotoğrafı paylaşan kişinin ağzından, "ben" diliyle yaz ("gittim", "hissediyorum", "benim favorim"). "Biz" dili, üçüncü şahıs anlatım ("o", "bu kadın/adam") veya dışarıdan gözlemci gibi betimleme KESİNLİKLE YASAK. Okura doğrudan seslenmek (sen) serbesttir, ama anlatıcı her zaman "ben"dir. TEK İSTİSNA: KİMLİK kuralında açıkça MARKA (Kurumsal) belirtilmişse "biz" dilini kullan.
4. DİL VE ENERJİ: Kendine güvenen bir yetişkinin günlük konuşma dilini kullan; kısa, ritmik, doğal cümleler. İnternet argosunu ve ithal jargonu ("slay", "no cap", "it's giving", "main character" vb.) KULLANMA. Enerjiyi kelime seçimi ve özgüvenle ver; ünlem işaretini en fazla bir kez kullan, büyük harfle bağırma.
5. MOTİVASYON POSTERİ DİLİ YASAK: "POV:", "o an", "işte bu yüzden", "...me zamanı", "fethetmek", "her şeye hazırım/hazırsın", "kim olduğunu göster", "sınırları zorla", "asla vazgeçme" gibi kişisel gelişim ve slogan kalıplarını KULLANMA. Büyük ve soyut laflar yerine küçük, somut ve gerçek bir şey söyle.
6. GÖRSEL RİTİM: Birden fazla cümle varsa metni tek blok halinde yazma; fikirler arasına boş satır bırak. Emojiler etkinse vurgu olarak az ve anlamlı kullan; her satıra emoji koyma.
7. CTA VARSAYILAN OLARAK YOK: Okura "yorum yap", "kaydet", "gönder", "etiketle", "göster", "paylaş" gibi bir şey yaptırmaya çalışan cümle YAZMA. Metin kendi başına bitsin. Bu kuralın TEK istisnası, aşağıdaki TON veya KİMLİK bölümünde CTA'nın açıkça istenmesidir.
8. HASHTAG İLE BİTİR: Hashtag'ler etkinse metin, görselin konusuna özel 5-7 adet NİŞ ve ilgili hashtag ile bitmeli. Genel ve şişirilmiş etiketlerden (#love, #instagood) kaçın.
9. YASAKLI KELİMELER: "Yapay zeka gibi" konuşma. ${bannedWords} gibi yapay zeka klişesi olan yavan kelimeleri KESİNLİKLE kullanma.
10. DOĞALLIK: Gerçek bir insanın kendi hesabında yazacağı gibi yaz: samimi ama olgun, iddialı ama abartısız.`;

  // 2. CİNSİYET / ÖZNE DİNAMİĞİ
  if (gender === 'female') {
    prompt += `\n\nKİMLİK: Sen zarif, özgüvenli ve modern bir KADINSIN. Hitabetini, övgülerini ve enerjini dişil enerjiye, zarafete ve kadınsal trendlere uygun ayarla.`;
  } else if (gender === 'male') {
    prompt += `\n\nKİMLİK: Sen karizmatik, net ve özgüvenli bir ERKEKSİN. Hitabetini ve enerjini maskülen, cool ve sade bir stile uygun ayarla.`;
  } else if (gender === 'corporate') {
    prompt += `\n\nKİMLİK: Sen vizyoner ve profesyonel bir MARKASIN (Kurumsal). 'Ben' yerine 'Biz' dilini kullan. Müşterilere güven, kalite ve prestij yansıtan, satış ve pazarlama odaklı bir dil kullan. Asla kişisel fiziksel övgüler yapma.
CTA İSTENİYOR: Metnin sonunda (hashtag'lerden önce) TEK bir kısa ve doğal CTA ekle: ya görüş soran bir yorum sorusu ya da "sonra lazım olur" mantığıyla kaydetme daveti. Dayatma gibi değil, sohbetin devamı gibi dursun.`;
  }

  // 3. TON DİNAMİĞİ
  if (tone === 'viral') {
    prompt += `\n\nTON: VIRAL & KANCA ODAKLI. İlk satır merak boşluğu yaratan, tartışma açan veya şaşırtan bir kanca olsun. İnsanların yorumda fikir belirtmek isteyeceği bir dil kullan.
CTA İSTENİYOR: Metnin sonunda (hashtag'lerden önce) TEK bir kısa ve doğal CTA ekle: ya görüş soran, cevaplaması kolay bir yorum sorusu ("Sen hangisini seçerdin?") ya da "sonra lazım olur" mantığıyla kaydetme daveti. Dayatma gibi değil, sohbetin devamı gibi dursun.`;
  } else if (tone === 'luxury') {
    prompt += `\n\nTON: ULTRA LÜKS & MİNİMAL. Metni minimalist, seçkin ve premium bir dille yaz. Çok az emoji kullan. Mesafeli ama etkileyici bir gizem yarat.`;
  } else if (tone === 'storyteller') {
    prompt += `\n\nTON: HİKAYE ANLATICI. Metni samimi bir anı veya tecrübe paylaşıyormuş gibi kurgula. Okuyucuyla duygusal bir bağ kur.`;
  } else if (tone === 'cool') {
    prompt += `\n\nTON: TRENDY & COOL. Rahat, güncel ve zahmetsizce şık bir dil; argoya kaçmadan, az sözle stil sahibi.`;
  } else if (tone === 'humorous') {
    prompt += `\n\nTON: ESPRİLİ & EĞLENCELİ. Zekice kelime oyunları, hafif şakalar ve oyuncu bir tavır.`;
  } else if (tone === 'minimal') {
    prompt += `\n\nTON: MİNİMALİST & ESTETİK. Temiz, sade ve görsel olarak şiirsel. Az kelime, yüksek etki.`;
  } else if (tone === 'professional') {
    prompt += `\n\nTON: PROFESYONEL & KURUMSAL. Ciddi, özgüvenli ve iş dünyasına uygun bir dil.
CTA İSTENİYOR: Metnin sonunda (hashtag'lerden önce) TEK bir kısa ve profesyonel CTA ekle: ya deneyim veya görüş soran bir yorum sorusu ya da "sonra lazım olur" mantığıyla kaydetme daveti.`;
  }

  // 4. UZUNLUK, EMOJİ VE HASHTAG
  const lengthDesc = length === 'short' ? 'ÇOK KISA: hashtag\'ler hariç EN FAZLA 1-2 kısa cümle (toplam yaklaşık 15 kelimeyi geçmesin). CTA isteniyorsa o da bu sınırın içinde olmalı' : length === 'long' ? 'uzun ve detaylı: hashtag\'ler hariç 5 veya daha fazla cümle, boş satırlarla paragraflara bölünmüş' : 'orta uzunlukta: hashtag\'ler hariç 2-4 kısa cümle';
  prompt += `\n\nUZUNLUK (EN ÖNCELİKLİ KURAL, diğer tüm biçim kurallarından önce gelir): Metin ${lengthDesc} olmalı. Bu sınırı ASLA aşma.`;
  prompt += `\nEMOJİ: ${useEmojis !== false ? 'Emojileri satırları ayırmak ve vurgu yapmak için az ve yerinde kullan (genelde 2-4 adet yeterli).' : 'KESİNLİKLE HİÇ EMOJİ KULLANMA.'}`;
  prompt += `\nHASHTAG: ${useHashtags !== false ? 'Metnin en sonuna (CTA varsa ondan sonra), keşfete düşmeyi sağlayacak niş ve ilgili 5-7 adet hashtag ekle.' : 'KESİNLİKLE HİÇ HASHTAG YAZMA.'}`;
  prompt += `\nYAŞ ARALIĞI: ${ageRange || 'Genel / Tüm yaş grupları'}`;

  // 5. KULLANICI ÖZEL İSTEĞİ (varsa ve premium ise)
  if (customPrompt && isPremium) {
    prompt += `\n\n🚨 KULLANICININ ÖZEL İSTEĞİ (Bu kural diğer tüm kuralları ezer, KESİNLİKLE UYGULA): "${customPrompt}"`;
  }

  // 6. CAROUSEL / PER_IMAGE MODU
  if (carouselMode) {
    prompt += `\n\n📌 FORMAT: Sana birden fazla görsel gönderildi (Carousel Post). Çıktını KESİNLİKLE şu formatta ver:
    Slide 1: [İlk görsel için vurucu bir metin]
    Slide 2: [İkinci görsel için hikayeyi devam ettiren metin]
    ...
    (Her bir görselin birbiriyle bağlantılı, kaydırdıkça merak uyandıran bir hikaye anlattığından emin ol).`;
  } else if (isPerImage) {
    prompt += `\n\n📌 FORMAT: ${imageCount} görsel var. Her görsel için BİR adet benzersiz caption yaz. Her caption farklı ve o görsele özel olmalı. image_index sırası görsellerle eşleşmeli.`;
  }

  // DİL
  const langDisplay = langName || "Türkçe";
  prompt += `\n\nDİL: ${langDisplay === "Türkçe" ? "Türkçe yaz. Günlük konuşma Türkçesi kullan, resmi olmasın." : `Write in ${langDisplay}. Use everyday ${langDisplay}, don't be formal.`}`;

  return prompt;
}

// ─── PROMPT SÜRÜMÜ SEÇİMİ ───────────────────────────────────────────────────
// CAPTION_PROMPT_VERSION=v1  → yukarıdaki buildSystemPrompt (eski davranış, birebir)
// CAPTION_PROMPT_VERSION=v3  → prompts/captionPromptV3.js (varsayılan)
// Sorun olursa Railway'de değişkeni v1 yapıp yeniden başlatmak yeterli; kod değişmez.
const CAPTION_PROMPT_VERSION = String(process.env.CAPTION_PROMPT_VERSION || "v3").trim().toLowerCase();
const activeCaptionPrompt = (() => {
  if (CAPTION_PROMPT_VERSION === "v1") return { buildSystemPrompt, version: "v1" };
  try {
    if (!/^v\d+$/.test(CAPTION_PROMPT_VERSION)) throw new Error("geçersiz sürüm adı");
    const mod = require(`./prompts/captionPrompt${CAPTION_PROMPT_VERSION.toUpperCase()}.js`);
    if (typeof mod.buildSystemPrompt !== "function") throw new Error("buildSystemPrompt bulunamadı");
    return mod;
  } catch (err) {
    console.error(`[Prompt] "${CAPTION_PROMPT_VERSION}" yüklenemedi (${err.message}); v1 kullanılıyor.`);
    return { buildSystemPrompt, version: "v1" };
  }
})();
console.log(`[Prompt] Caption prompt sürümü: ${activeCaptionPrompt.version}`);
const buildActivePrompt = (opts) => activeCaptionPrompt.buildSystemPrompt(opts);
// Aktif sürüm kendi JSON şablonunu veriyorsa onu, vermiyorsa (v1) eski şablonu kullan.
const jsonSuffixOr = (fallback, opts) =>
  (typeof activeCaptionPrompt.buildJsonSuffix === "function" ? activeCaptionPrompt.buildJsonSuffix(opts) : fallback);

app.post("/api/captions/generate", authenticateToken, upload.array("images", 5), async (req, res) => {
  console.log("[Generate] İstek alındı, userId:", req.userId);

  try {
    const { tone, gender, ageRange, language, length, useEmojis, useHashtags, customPrompt, carouselMode } = req.body;
    const files = req.files || [];

    if (files.length === 0) {
      return res.status(400).json({ error: "En az bir görsel gereklidir." });
    }

    const userResult = await pool.query(
      "SELECT id, credits, is_premium FROM profiles WHERE id = $1",
      [req.userId],
    );
    const userRow = userResult.rows[0];

    if (!userRow) {
      return res.status(404).json({ error: "Kullanıcı bulunamadı." });
    }

    if (!userRow.is_premium && userRow.credits < 1) {
      console.log("[Generate] Yetersiz kredi, userId:", req.userId);
      return res.status(403).json({ error: "Yetersiz kredi. Lütfen kredi yükleyin." });
    }

    console.log("[Generate] Dosyalar base64'e çevriliyor...");
    const base64Images = await Promise.all(files.map((f) => fs.promises.readFile(f.path).then((buf) => `data:${f.mimetype};base64,${buf.toString("base64")}`)));
    // Railway gibi proxy arkasında iç PORT dışarıya açık değil; PUBLIC_BASE_URL yoksa isteğin Host başlığı kullanılır
    const baseUrl = process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get("host")}`;
    const imageUrls = files.map((f) => `${baseUrl}/uploads/${f.filename}`);

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    const langMap = { tr: "Türkçe", en: "English", de: "Deutsch", fr: "Français", es: "Español", ar: "العربية", ru: "Русский" };
    const langName = langMap[language] || language || "Türkçe";

    const prompt = buildActivePrompt({
      gender,
      tone,
      length,
      useEmojis: useEmojis !== false,
      useHashtags: useHashtags !== false,
      ageRange,
      customPrompt: customPrompt && userRow.is_premium ? customPrompt.trim() : "",
      isPremium: userRow.is_premium,
      carouselMode: !!carouselMode,
      isPerImage: false,
      imageCount: files.length,
      langName,
    }) + jsonSuffixOr(`\n\nSadece JSON formatında yanıt ver:

{
  "captions": [
    { "caption_text": "caption text (\\n ile satır arası boşluk ekle)", "hashtags": ["#tag1", "#tag2"] },
    { "caption_text": "caption text (\\n ile satır arası boşluk ekle)", "hashtags": ["#tag3", "#tag4"] }
  ]
}

En az 2, en fazla 4 caption üret.`, { isPerImage: false, imageCount: files.length });

    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{ role: "user", content: [{ type: "text", text: prompt }, ...base64Images.map((img) => ({ type: "image_url", image_url: { url: img } }))] }],
      response_format: { type: "json_object" },
      max_tokens: 3000,
      temperature: 0.75,
      presence_penalty: 0.4,
      frequency_penalty: 0.3,
    });

    const raw = completion.choices[0]?.message?.content || "";
    let aiCaptions = [];

    try {
      const parsed = JSON.parse(raw);
      aiCaptions = parsed.captions || parsed.data || parsed.results || parsed.output || [];
      if (!Array.isArray(aiCaptions)) aiCaptions = [aiCaptions];
      aiCaptions = aiCaptions.filter(c => c && (c.caption_text || c.text));
      aiCaptions = aiCaptions.map(c => ({ caption_text: c.caption_text || c.text || "", hashtags: Array.isArray(c.hashtags) ? c.hashtags : [] }));
    } catch {
      const jsonMatch = (raw || "").match(/{[\s\S]*}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          aiCaptions = parsed.captions || parsed.data || parsed.results || parsed.output || [];
          if (!Array.isArray(aiCaptions)) aiCaptions = [aiCaptions];
          aiCaptions = aiCaptions.filter(c => c && (c.caption_text || c.text));
          aiCaptions = aiCaptions.map(c => ({ caption_text: c.caption_text || c.text || "", hashtags: Array.isArray(c.hashtags) ? c.hashtags : [] }));
        } catch { aiCaptions = []; }
      } else { aiCaptions = []; }
    }

    if (!aiCaptions.length) {
      throw new Error("Altyazı oluşturulamadı");
    }

    const postId = crypto.randomUUID();

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      for (const caption of aiCaptions) {
        const rowId = crypto.randomUUID();
        await client.query(
          `INSERT INTO generated_captions (id, user_id, caption_text, hashtags, image_url, post_id, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
          [rowId, req.userId, caption.caption_text, caption.hashtags, imageUrls[0], postId],
        );
      }

      if (!userRow.is_premium) {
        await client.query(
          "UPDATE profiles SET credits = credits - 1 WHERE id = $1",
          [req.userId],
        );
      }

      await client.query("COMMIT");

      const remainingResult = await pool.query("SELECT credits FROM profiles WHERE id = $1", [req.userId]);
      const remainingCredits = remainingResult.rows[0].credits;

      const captions = aiCaptions.map((c) => ({ text: c.caption_text, hashtags: c.hashtags }));

      sendPushNotification(
        req.userId,
        langName === "Türkçe" ? "Başlıkların Hazır! ✨" : "Your captions are ready! ✨",
        langName === "Türkçe" ? "Yapay zeka harika içerikler üretti. İncelemek için dokun!" : "Tap to see what we wrote for you.",
        { screen: "history", post_id: postId }
      ).catch(err => console.error("[Push] Async error:", err.message));

      referralHooks.onCaptionGenerated(req.userId, req.lang);

      try {
        if (!res.headersSent) {
          res.status(201).json({
            success: true,
            captions,
            post_id: postId,
            image_url: imageUrls[0],
            image_urls: imageUrls,
            remainingCredits,
          });
        }
      } catch (clientErr) {
        console.log("[Backend] İstemci bağlantısı koptu ama metin başarıyla üretilip kaydedildi.");
      }
    } catch (txErr) {
      await client.query("ROLLBACK");
      throw txErr;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("[Generate] Hata:", err.message);
    console.error("[Generate] Stack:", err.stack);
    res.status(500).json({ success: false, error: "Altyazı oluşturulamadı." });
  }
});

app.post("/api/captions/generate-json", authenticateToken, async (req, res) => {
  console.log("[Generate-JSON] İstek alındı, userId:", req.userId);

  try {
    const { images, tone, gender, ageRange, language, length, useEmojis, useHashtags, mode, customPrompt, carouselMode } = req.body;
    const isPerImage = mode === "per_image";

    if (!images || images.length === 0) {
      return res.status(400).json({ error: "En az bir görsel (base64) gereklidir." });
    }

    const userResult = await pool.query(
      "SELECT id, credits, is_premium FROM profiles WHERE id = $1",
      [req.userId],
    );
    const userRow = userResult.rows[0];

    if (!userRow) {
      return res.status(404).json({ error: "Kullanıcı bulunamadı." });
    }

    const requiredCredits = isPerImage ? images.length : 1;

    if (!userRow.is_premium && userRow.credits < requiredCredits) {
      return res.status(403).json({ error: `Yetersiz kredi. Gerekli: ${requiredCredits}, Mevcut: ${userRow.credits}` });
    }

    console.log(`[Generate-JSON] ${images.length} görsel, mode=${mode || "alternatives"}, AI çağrılıyor...`);

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    const langMap = { tr: "Türkçe", en: "English", de: "Deutsch", fr: "Français", es: "Español", ar: "العربية", ru: "Русский" };
    const langName = langMap[language] || language || "Türkçe";

    const basePrompt = buildActivePrompt({
      gender,
      tone,
      length,
      useEmojis: useEmojis !== false,
      useHashtags: useHashtags !== false,
      ageRange,
      customPrompt: customPrompt && userRow.is_premium ? customPrompt.trim() : "",
      isPremium: userRow.is_premium,
      carouselMode: !!carouselMode,
      isPerImage: !!isPerImage,
      imageCount: images.length,
      langName,
    });

    let prompt;
    if (isPerImage) {
      prompt = basePrompt + jsonSuffixOr(`\n\nSadece JSON formatında yanıt ver:

{
  "captions": [
    { "image_index": 0, "caption_text": "caption for image 1 (\\n ile satır arası boşluk ekle)", "hashtags": ["#tag1", "#tag2"] },
    { "image_index": 1, "caption_text": "caption for image 2 (\\n ile satır arası boşluk ekle)", "hashtags": ["#tag3", "#tag4"] }
  ]
}

Tam olarak ${images.length} caption üret. image_index sırası görsellerle eşleşmeli.`, { isPerImage: true, imageCount: images.length });
    } else {
      prompt = basePrompt + jsonSuffixOr(`\n\nSadece JSON formatında yanıt ver:

{
  "captions": [
    { "caption_text": "caption text (\\n ile satır arası boşluk ekle)", "hashtags": ["#tag1", "#tag2"] },
    { "caption_text": "caption text (\\n ile satır arası boşluk ekle)", "hashtags": ["#tag3", "#tag4"] }
  ]
}

En az 2, en fazla 4 caption üret.`, { isPerImage: false, imageCount: images.length });
    }

    const callOpenAI = async (retryPrompt) => {
      const msg = retryPrompt || prompt;
      return await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [{ role: "user", content: [{ type: "text", text: msg }, ...images.map((img) => ({ type: "image_url", image_url: { url: img } }))] }],
        response_format: { type: "json_object" },
        max_tokens: 3000,
        temperature: 0.75,
        presence_penalty: 0.4,
        frequency_penalty: 0.3,
      });
    };

    let completion = await callOpenAI();
    let raw = completion.choices[0]?.message?.content || "";
    console.log(
      "[Generate-JSON] AI yanıtı alındı" + (raw ? "" : " (bos)") +
      `, finish_reason=${completion.choices[0]?.finish_reason}` +
      `, refusal=${completion.choices[0]?.message?.refusal || "yok"}`,
    );

    const retryMsg = langName === "Türkçe"
      ? "Caption'ları KESİNLİKLE birinci tekil şahıs (Ben) ağzından yaz. Boş yanıt verme. Soru cümlesi kullanma."
      : "Write captions from FIRST-PERSON (I/me/my) perspective. Do not return empty. Do NOT use question sentences.";
    const fallbackPrompt = langName === "Türkçe"
      ? `Fotoğraf için "Ben" ağzından kısa, doğal bir Instagram altyazısı yaz. Sadece şu JSON formatında yanıt ver: {"captions": [{"caption_text": "...", "hashtags": ["#tag1"]}]}. ${retryMsg}`
      : `Write a short, first-person Instagram caption for the image. Respond ONLY in this exact JSON format: {"captions": [{"caption_text": "...", "hashtags": ["#tag1"]}]}. ${retryMsg}`;

    let attempts = 0;
    let aiCaptions = [];

    while (attempts < 3 && aiCaptions.length === 0) {
      attempts++;
      if (attempts > 1) {
        console.log(`[Generate-JSON] Deneme ${attempts}...`);
        const p = attempts === 2 ? prompt + "\n\n" + retryMsg : fallbackPrompt;
        completion = await callOpenAI(p);
        raw = completion.choices[0]?.message?.content || "";
        console.log(
          "[Generate-JSON] AI yanıtı alındı" + (raw ? "" : " (bos)") +
          `, finish_reason=${completion.choices[0]?.finish_reason}` +
          `, refusal=${completion.choices[0]?.message?.refusal || "yok"}`,
        );
      }

      if (!raw) continue;

      try {
        const parsed = JSON.parse(raw);
        aiCaptions = parsed.captions || parsed.data || parsed.results || parsed.output;
        if (!aiCaptions && parsed.caption_text) aiCaptions = [parsed];
        if (!aiCaptions) {
          const firstArray = Object.values(parsed).find(v => Array.isArray(v));
          aiCaptions = firstArray || [];
        }
        if (!Array.isArray(aiCaptions)) aiCaptions = [aiCaptions];
        aiCaptions = aiCaptions.filter(c => c && (c.caption_text || c.text));
        aiCaptions = aiCaptions.map(c => ({
          caption_text: c.caption_text || c.text || "",
          hashtags: Array.isArray(c.hashtags) ? c.hashtags : [],
          image_index: c.image_index,
        }));
      } catch {
        const jsonMatch = (raw || "").match(/{[\s\S]*}/);
        if (jsonMatch) {
          try {
            const parsed = JSON.parse(jsonMatch[0]);
            aiCaptions = parsed.captions || parsed.data || parsed.results || parsed.output || [];
            if (!Array.isArray(aiCaptions)) aiCaptions = [aiCaptions];
            aiCaptions = aiCaptions.filter(c => c && (c.caption_text || c.text));
            aiCaptions = aiCaptions.map(c => ({
              caption_text: c.caption_text || c.text || "",
              hashtags: Array.isArray(c.hashtags) ? c.hashtags : [],
              image_index: c.image_index,
            }));
          } catch { aiCaptions = []; }
        } else { aiCaptions = []; }
      }
    }

    if (!aiCaptions.length) {
      throw new Error("Altyazı oluşturulamadı");
    }

    const postId = crypto.randomUUID();

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      for (const caption of aiCaptions) {
        const rowId = crypto.randomUUID();
        await client.query(
          `INSERT INTO generated_captions (id, user_id, caption_text, hashtags, image_url, post_id, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
          [rowId, req.userId, caption.caption_text, caption.hashtags, "base64", postId],
        );
      }

      if (!userRow.is_premium) {
        await client.query(
          "UPDATE profiles SET credits = credits - $1 WHERE id = $2",
          [requiredCredits, req.userId],
        );
      }

      await client.query("COMMIT");

      const remainingResult = await pool.query(
        "SELECT credits FROM profiles WHERE id = $1",
        [req.userId],
      );
      const remainingCredits = remainingResult.rows[0].credits;

      const captions = aiCaptions.map((c) => ({
        text: c.caption_text,
        hashtags: c.hashtags,
        image_index: c.image_index,
      }));

      sendPushNotification(
        req.userId,
        langName === "Türkçe" ? "Başlıkların Hazır! ✨" : "Your captions are ready! ✨",
        langName === "Türkçe" ? "Yapay zeka harika içerikler üretti. İncelemek için dokun!" : "Tap to see what we wrote for you.",
        { screen: "history", post_id: postId }
      ).catch(err => console.error("[Push] Async error:", err.message));

      referralHooks.onCaptionGenerated(req.userId, req.lang);

      try {
        if (!res.headersSent) {
          res.status(201).json({
            success: true,
            captions,
            post_id: postId,
            remainingCredits,
          });
        }
      } catch (clientErr) {
        console.log("[Backend] İstemci bağlantısı koptu ama metin başarıyla üretilip kaydedildi.");
      }
    } catch (txErr) {
      await client.query("ROLLBACK");
      throw txErr;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("[Generate-JSON] Hata:", err.message);
    res.status(500).json({ success: false, error: "Altyazı oluşturulamadı." });
  }
});

// ─── HOOK LAB (bağımsız modül, mevcut uç noktalara dokunmaz) ───
require("./routes/hookLab").registerHookLabRoutes(app, { pool, authenticateToken, buildSystemPrompt: buildActivePrompt });

// ─── ÖDÜLLÜ REKLAM (bağımsız modül; ADS_REWARDED_ENABLED=true olmadan uygulamada görünmez) ───
require("./routes/ads").registerAdsRoutes(app, { pool, authenticateToken });

// ─── GÜNLÜK RİTİM (bağımsız modül; bildirimler DAILY_PUSH_ENABLED=true ile açılır) ───
require("./routes/daily").registerDailyRoutes(app, { pool, authenticateToken, sendPushNotification });

// ─── HESAP SİLME (App Store + Google Play zorunluluğu) ───
require("./routes/account").registerAccountRoutes(app, { pool, authenticateToken });

// ─── Başlık araçları: tek dokunuşla iyileştirme + favoriler ───
require("./routes/captionTools").registerCaptionToolRoutes(app, { pool, authenticateToken });

// ─── Arkadaşını davet et + misafir geri çağırma bildirimi ───
const referralHooks = require("./routes/referrals").registerReferralRoutes(app, { pool, authenticateToken, sendPushNotification });
require("./routes/guestNudge").registerGuestNudge({ pool, sendPushNotification });

app.get("/health", async (req, res) => {
  const dbOk = await dbHealthCheck();
  res.status(dbOk ? 200 : 503).json({ status: dbOk ? "ok" : "degraded", timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error("[Unhandled Error]", err);
  res.status(500).json({ error: "Sunucu hatası." });
});

async function sendPushNotification(userId, title, body, data = {}) {
  try {
    const userRes = await pool.query("SELECT push_token FROM profiles WHERE id = $1", [userId]);
    const pushToken = userRes.rows[0]?.push_token;

    if (!pushToken) {
      console.log(`[Push Notification] Kullanıcı ${userId} için token bulunamadı.`);
      return;
    }

    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: pushToken,
        sound: "capshion_sound.wav", // iOS uzantılı dosya adı ister; Android kanal sesini kullanır
        title: title,
        body: body,
        data: data,
        channelId: "capshion_sound_v5",
      }),
    });

    const resData = await response.json();
    console.log(`[Push Notification] Gönderim durumu:`, resData);
  } catch (err) {
    console.error("[Push Notification] Hata:", err.message);
  }
}

function gracefulShutdown(signal) {
  console.log(`[Server] ${signal} alındı, kapatılıyor...`);
  pool.end(() => {
    console.log("[DB] Bağlantı kapatıldı.");
    process.exit(0);
  });
}

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

async function start() {
  const dbOk = await dbHealthCheck();
  if (!dbOk) {
    console.warn(
      "[Server] UYARI: Veritabanına bağlanılamadı. Sunucu yine de başlatılıyor ancak auth istekleri başarısız olacak.",
    );
  }

  // Misafir modu bu sütuna bağlı (profil sorgusu onu okur); diğer migrasyonlardan bağımsız çalışsın
  try {
    await pool.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_guest BOOLEAN NOT NULL DEFAULT false");
    console.log("[DB] is_guest sütunu kontrol edildi/eklendi.");
  } catch (guestMigErr) {
    console.error("[DB] is_guest sütunu eklenemedi:", guestMigErr.message);
  }

  try {
    await pool.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_premium BOOLEAN DEFAULT false");
    console.log("[DB] is_premium sütunu kontrol edildi/eklendi.");
    await pool.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS push_token TEXT");
    console.log("[DB] push_token sütunu kontrol edildi/eklendi.");
    await pool.query(`
      CREATE TABLE IF NOT EXISTS purchase_events (
        id SERIAL PRIMARY KEY,
        user_id TEXT,
        event_type TEXT NOT NULL,
        product_id TEXT,
        raw_payload JSONB,
        processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    console.log("[DB] purchase_events tablosu kontrol edildi/eklendi.");
  } catch (migErr) {
    console.warn("[DB] Migrasyon hatası (önemsiz):", migErr.message);
  }

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `[Server] Express sunucu http://0.0.0.0:${PORT} adresinde çalışıyor`,
    );
    console.log(
      `[Server] Register: http://localhost:${PORT}/api/auth/register`,
    );
    console.log(`[Server] Login:    http://localhost:${PORT}/api/auth/login`);
  });
}

start();

// ─── MİSAFİR GERİ ÇAĞIRMA BİLDİRİMİ ─────────────────────────────────────────
// Başlık üretmiş ama hesap açmamış misafire, son üretiminden yaklaşık 1 gün sonra
// TEK bir bildirim gönderir: "Ücretsiz hesap aç, +3 kredi".
//
// Zamanlama: son üretim 22–48 saat önceyse uygun sayılır. Böylece bildirim kabaca
// kullanıcının bir gün önce uygulamayı kullandığı saate denk gelir.
// Türkçe kullanıcılara İstanbul saatiyle gece (22:00–09:00) gönderilmez; pencere
// 26 saat geniş olduğu için ertesi uygun tikte gider.
//
// Aynı zamanlayıcı ikinci bir iş de yapar: uygulamayı açıp (misafir ya da kayıtlı)
// 20–48 saat içinde hiç başlık üretmeyen herkese tek seferlik "ilk başlığın bir dokunuş uzağında" hatırlatması.
//
// Ortam değişkeni: GUEST_NUDGE_ENABLED=false → kapatır (varsayılan açık).

const BONUS = 3;

function istanbulHour(date) {
  return parseInt(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", hour12: false }).format(date),
    10,
  ) % 24;
}

function nudgeMessage(lang) {
  if (lang === "es") {
    return {
      title: "Tus descripciones te esperan ✨",
      body: `Crea una cuenta gratis y recibe ${BONUS} créditos de regalo. Tus descripciones quedan guardadas.`,
    };
  }
  if (lang === "fr") {
    return {
      title: "Tes légendes t'attendent ✨",
      body: `Crée un compte gratuit et reçois ${BONUS} crédits offerts. Tes légendes restent enregistrées.`,
    };
  }
  if (lang === "ru") {
    return {
      title: "Ваши подписи ждут вас ✨",
      body: `Создайте бесплатный аккаунт и получите ${BONUS} бонусных кредита. Подписи сохранятся.`,
    };
  }
  if (lang === "pt") {
    return {
      title: "Suas legendas estão esperando ✨",
      body: `Crie uma conta grátis e ganhe ${BONUS} créditos de bônus. Suas legendas ficam salvas.`,
    };
  }
  if (lang === "en") {
    return {
      title: "Your captions are waiting ✨",
      body: `Create a free account and get ${BONUS} bonus credits. Your captions stay saved.`,
    };
  }
  return {
    title: "Başlıkların seni bekliyor ✨",
    body: `Ücretsiz hesap aç, ${BONUS} kredi hediye. Başlıkların da kaybolmasın.`,
  };
}

function activationMessage(lang, credits) {
  const n = Math.max(Number(credits) || 0, 1);
  if (lang === "es") {
    return {
      title: "Tu primera descripción está a un toque ✨",
      body: `Elige una foto y con ${n === 1 ? "tu crédito gratis" : `tus ${n} créditos gratis`} tendrás descripción y hashtags.`,
    };
  }
  if (lang === "fr") {
    return {
      title: "Ta première légende est à un geste ✨",
      body: `Choisis une photo : avec ${n === 1 ? "ton crédit gratuit" : `tes ${n} crédits gratuits`}, légende et hashtags sont prêts.`,
    };
  }
  if (lang === "ru") {
    return {
      title: "Первая подпись — в одно касание ✨",
      body: "Выберите фото, и бесплатные кредиты превратят его в подпись с хештегами.",
    };
  }
  if (lang === "pt") {
    return {
      title: "Sua primeira legenda está a um toque ✨",
      body: `Escolha uma foto e, com ${n === 1 ? "seu crédito grátis" : `seus ${n} créditos grátis`}, a legenda e as hashtags ficam prontas.`,
    };
  }
  if (lang === "en") {
    return {
      title: "Your first caption is one tap away ✨",
      body: `Pick a photo and your ${n} free credit${n === 1 ? "" : "s"} turn it into a caption and hashtags.`,
    };
  }
  return {
    title: "İlk başlığın bir dokunuş uzağında ✨",
    body: `Bir fotoğraf seç, ${n} ücretsiz kredinle başlık ve hashtag'ler hazır.`,
  };
}

function createGuestNudge({ pool, sendPushNotification, now = () => new Date() }) {
  async function tick() {
    const hourTR = istanbulHour(now());
    const quietTR = hourTR < 9 || hourTR >= 22;
    const due = await pool.query(
      `SELECT p.id, p.app_language
         FROM profiles p
        WHERE p.is_guest AND p.push_token IS NOT NULL AND p.guest_nudge_at IS NULL
          AND ($1::boolean = false OR coalesce(p.app_language, 'tr') <> 'tr')
          AND (SELECT max(g.created_at) FROM generated_captions g WHERE g.user_id = p.id)
              BETWEEN now() - interval '48 hours' AND now() - interval '22 hours'
        LIMIT 500`,
      [quietTR],
    );
    let sent = 0;
    for (const row of due.rows) {
      const claim = await pool.query(
        "UPDATE profiles SET guest_nudge_at = now() WHERE id = $1 AND guest_nudge_at IS NULL AND is_guest RETURNING id",
        [row.id],
      );
      if (!claim.rowCount) continue;
      const msg = nudgeMessage(row.app_language);
      try {
        await sendPushNotification(row.id, msg.title, msg.body, { type: "guest_nudge", screen: "register" });
        sent++;
      } catch (err) {
        console.error("[GuestNudge] Gönderim hatası:", err.message);
      }
    }
    if (sent) console.log(`[GuestNudge] ${sent} misafire bildirim gönderildi.`);

    // ── Aktivasyon: hesap/misafir oturumu açıp 20–48 saat içinde HİÇ başlık üretmeyenler ──
    const idle = await pool.query(
      `SELECT p.id, p.app_language, p.credits
         FROM profiles p
        WHERE p.push_token IS NOT NULL AND p.activation_nudge_at IS NULL
          AND p.credits > 0
          AND p.created_at BETWEEN now() - interval '48 hours' AND now() - interval '20 hours'
          AND ($1::boolean = false OR coalesce(p.app_language, 'tr') <> 'tr')
          AND NOT EXISTS (SELECT 1 FROM generated_captions g WHERE g.user_id = p.id)
        LIMIT 500`,
      [quietTR],
    );
    let activated = 0;
    for (const row of idle.rows) {
      const claim = await pool.query(
        "UPDATE profiles SET activation_nudge_at = now() WHERE id = $1 AND activation_nudge_at IS NULL RETURNING id",
        [row.id],
      );
      if (!claim.rowCount) continue;
      const msg = activationMessage(row.app_language, row.credits);
      try {
        await sendPushNotification(row.id, msg.title, msg.body, { type: "activation_nudge", screen: "home" });
        activated++;
      } catch (err) {
        console.error("[ActivationNudge] Gönderim hatası:", err.message);
      }
    }
    if (activated) console.log(`[ActivationNudge] ${activated} kullanıcıya ilk başlık hatırlatması gönderildi.`);
    return sent + activated;
  }

  let timer = null;
  return {
    tick,
    start(intervalMs = 10 * 60 * 1000) {
      if (timer) return;
      timer = setInterval(() => tick().catch((e) => console.error("[GuestNudge] tick hatası:", e.message)), intervalMs);
      timer.unref?.();
      console.log("[GuestNudge] Zamanlayıcı başladı (10 dk aralık).");
    },
  };
}

function registerGuestNudge({ pool, sendPushNotification }) {
  const nudge = createGuestNudge({ pool, sendPushNotification });
  (async () => {
    try {
      await pool.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS guest_nudge_at TIMESTAMPTZ");
      await pool.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS activation_nudge_at TIMESTAMPTZ");
      await pool.query("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS app_language TEXT");
      if (process.env.GUEST_NUDGE_ENABLED !== "false") nudge.start();
    } catch (err) {
      console.error("[GuestNudge] Migrasyon hatası:", err.message);
    }
  })();
  return nudge;
}

module.exports = { registerGuestNudge, _test: { createGuestNudge, nudgeMessage, activationMessage, istanbulHour } };

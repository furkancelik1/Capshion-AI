import AsyncStorage from "@react-native-async-storage/async-storage";
import { logAppEvent } from "@/utils/analytics";

/**
 * Apple ve Google'ın kendi puanlama penceresini (StoreKit / In-App Review)
 * kullanıcının memnun olduğu bir anda gösterir: bir başlığı kopyaladığında ya da paylaştığında.
 *
 * Kurallar:
 * - İlk pencere 3. olumlu eylemden sonra.
 * - Sonraki pencereler en az 120 gün ve 10 yeni olumlu eylem sonra.
 * - Apple zaten yılda en fazla 3 kez gösterir; biz daha da seyrek tutuyoruz.
 * - Özel "beğendin mi?" ön soru penceresi yok: App Store kuralları (5.6.1)
 *   sadece sistem penceresinin kullanılmasını istiyor.
 */

const KEY_COUNT = "review.positiveCount";
const KEY_LAST_AT = "review.lastPromptAt";
const KEY_LAST_COUNT = "review.lastPromptCount";

const FIRST_PROMPT_AFTER = 3;
const NEXT_PROMPT_EVERY = 10;
const MIN_DAYS_BETWEEN = 120;
const DELAY_MS = 1200;

let inFlight = false;

async function readNumber(key: string): Promise<number> {
  const raw = await AsyncStorage.getItem(key);
  const n = raw ? Number(raw) : 0;
  return Number.isFinite(n) ? n : 0;
}

export async function recordPositiveAction(source: string): Promise<void> {
  if (inFlight) return;
  inFlight = true;
  try {
    const count = (await readNumber(KEY_COUNT)) + 1;
    await AsyncStorage.setItem(KEY_COUNT, String(count));

    const lastAt = await readNumber(KEY_LAST_AT);
    const lastCount = await readNumber(KEY_LAST_COUNT);

    const firstTime = lastAt === 0 && count >= FIRST_PROMPT_AFTER;
    const daysSince = (Date.now() - lastAt) / 86_400_000;
    const again =
      lastAt > 0 &&
      daysSince >= MIN_DAYS_BETWEEN &&
      count - lastCount >= NEXT_PROMPT_EVERY;

    if (!firstTime && !again) return;

    const StoreReview = await import("expo-store-review");
    if (!(await StoreReview.isAvailableAsync())) return;
    if (!(await StoreReview.hasAction())) return;

    // Kopyalandı bildirimi görünsün, sonra sistem penceresi gelsin
    await new Promise((r) => setTimeout(r, DELAY_MS));
    await StoreReview.requestReview();

    await AsyncStorage.multiSet([
      [KEY_LAST_AT, String(Date.now())],
      [KEY_LAST_COUNT, String(count)],
    ]);
    logAppEvent("review_prompt_requested", { source, count });
  } catch (err) {
    console.log("[Review] İstek gösterilemedi:", err);
  } finally {
    inFlight = false;
  }
}

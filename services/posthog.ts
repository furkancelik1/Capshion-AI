import { PostHog } from "posthog-react-native";

const API_KEY = process.env.EXPO_PUBLIC_POSTHOG_API_KEY;
const HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST;

/**
 * Uygulama genelinde tek PostHog istemcisi. Anahtar yoksa (yerel geliştirme, eksik EAS
 * ortam değişkeni) null kalır; tüm çağrılar sessizce atlanır.
 * Hem PostHogProvider'a hem de logAppEvent'e verilir, böylece Firebase'e giden her olay
 * PostHog'a da gider.
 */
export const posthogClient: PostHog | null = API_KEY
  ? new PostHog(API_KEY, {
      host: HOST || "https://eu.i.posthog.com",
      flushAt: __DEV__ ? 1 : 20,
    })
  : null;

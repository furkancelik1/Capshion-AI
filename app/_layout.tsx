import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import * as Notifications from "expo-notifications";
import {
  DefaultTheme,
  Stack,
  ThemeProvider,
  useRouter,
  useSegments,
} from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { LogBox, Platform, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PostHogProvider } from "posthog-react-native";
import { posthogClient } from "../services/posthog";
import Purchases from "react-native-purchases";
import AnimatedBackground from "../components/AnimatedBackground";
import AnimatedSplashScreen from "../components/AnimatedSplashScreen";
import { ToastProvider } from "../context/ToastContext";
import { AuthProvider, useAuth } from "../hooks/useAuth";
import { usePushNotifications } from "../hooks/usePushNotifications";
import { initPromise } from "../i18n";
import {
  api, setLastNavigationTimestamp
} from "../services/api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

SplashScreen.preventAutoHideAsync();

LogBox.ignoreLogs([
  "Failed to ready ui_config before getOfferings",
  "PurchaseCancelledError",
  "BillingWrapper purchases failed to update",
]);

function installUnhandledRejectionGuard() {
  try {
    const proc = (globalThis as any).process as
      | { on?: (event: string, cb: (reason: unknown) => void) => void }
      | undefined;
    proc?.on?.("unhandledRejection", (reason) => {
      console.warn("[Capshion] Yakalanmamış Promise hatası göz ardı edildi:", reason);
    });
  } catch {
    // koruma kurulamazsa sessizce devam et
  }
}
installUnhandledRejectionGuard();

if (!__DEV__ && (globalThis as any).ErrorUtils) {
  const ErrorUtilsAny = (globalThis as any).ErrorUtils;
  const originalHandler = ErrorUtilsAny.getGlobalHandler?.();
  ErrorUtilsAny.setGlobalHandler((error: unknown, isFatal: boolean) => {
    console.error("[Capshion] Yakalanan JS hatası:", error);
    if (isFatal) {
      originalHandler?.(error, isFatal);
    }
  });
}

function RootLayoutNav() {
  const [i18nReady, setI18nReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  console.log("RootLayout: usePushNotifications tetiklendi...");
  const { expoPushToken } = usePushNotifications();
  console.log("RootLayout: Token Değeri:", expoPushToken);
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (expoPushToken) {
      console.log("Expo Push Token:", expoPushToken);
    }
  }, [expoPushToken]);

  const lastSavedPushTokenRef = useRef<string | null>(null);

  useEffect(() => {
    const saveTokenToDatabase = async () => {
      const key = `${user?.id}_${expoPushToken}`;
      if (user?.id && expoPushToken && lastSavedPushTokenRef.current !== key) {
        lastSavedPushTokenRef.current = key;
        try {
          await api.savePushToken(expoPushToken);
          console.log("PUSH_DEBUG: Token API ile başarıyla kaydedildi!");
        } catch (err) {
          lastSavedPushTokenRef.current = null;
          console.error(
            "PUSH_DEBUG: Token kaydedilemedi:",
            err instanceof Error ? err.message : err,
          );
        }
      }
    };

    saveTokenToDatabase();
  }, [user?.id, expoPushToken]);

  useEffect(() => {
    initPromise.then(() => setI18nReady(true));
  }, []);

  useEffect(() => {
    if (loading || !i18nReady) return;
    SplashScreen.hideAsync();
  }, [loading, i18nReady]);

  // Oturum ve dil hazır olunca uygulama splash'in arkasında yüklenir; splash ancak ondan sonra açılır.
  const appReady = !loading && i18nReady;

  useEffect(() => {
    if (!appReady) return;

    const inAuthGroup =
      segments[0] === "(auth)" || (segments[0] as string) === "(public)";

    // Oturumu olmayan kullanıcı önce tanıtımı görür; oradan hesap açmadan denemeye başlayabilir.
    // Misafirler giriş/kayıt ekranlarına girebilir (hesap oluşturmak için), gerçek hesaplar giremez.
    if (!user && !inAuthGroup) {
      router.replace("/(public)/onboarding");
    } else if (user && !user.is_guest && inAuthGroup) {
      router.replace("/(tabs)");
    }
  }, [appReady, user, segments]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(
      async (r) => {
        const data = r.notification.request.content.data as
          | Record<string, any>
          | undefined;
      if (data?.post_id) {
        setLastNavigationTimestamp(Date.now());
        await new Promise(resolve => setTimeout(resolve, 800));
        router.push(`/caption/${data.post_id}`);
      } else if (data?.screen === "history") {
        setLastNavigationTimestamp(Date.now());
        await new Promise((resolve) => setTimeout(resolve, 800));
        router.push("/(tabs)/history");
      } else if (data?.screen === "register" || data?.screen === "invite") {
        // Misafir geri çağırma → kayıt; davet ödülü → davet ekranı
        setLastNavigationTimestamp(Date.now());
        await new Promise((resolve) => setTimeout(resolve, 800));
        router.push(data.screen === "register" ? "/(auth)/register" : "/invite");
      }
      },
    );
    return () => sub.remove();
  }, [router]);

  const inAuth =
    segments[0] === "(auth)" || (segments[0] as string) === "(public)";

  const customTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      background: "transparent",
    },
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#F2F2F7" }}>
      <AnimatedBackground />
      {appReady && (
        <>
          <ThemeProvider value={customTheme}>
            <Stack
              screenOptions={{
                animation: "slide_from_right",
                contentStyle: { backgroundColor: "transparent" },
              }}
            >
              <Stack.Screen
                name="(public)/onboarding"
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="(auth)/login"
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="(auth)/register"
                options={{ headerShown: false }}
              />
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen
                name="hook-lab"
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="caption/[id]"
                options={{
                  headerShown: false,
                  presentation: "modal",
                  // iOS'ta modalın arkası siyah; şeffaf bırakılırsa koyu yazılar görünmez
                  contentStyle: { backgroundColor: "#F2F2F7" },
                }}
              />
            </Stack>
          </ThemeProvider>
          {splashDone && <StatusBar style="dark" />}
        </>
      )}
      {!splashDone && (
        <AnimatedSplashScreen ready={appReady} onAnimationFinish={() => setSplashDone(true)} />
      )}
    </View>
  );
}


export default function RootLayout() {
  useEffect(() => {
    const rcApiKey =
      Platform.OS === "ios"
        ? process.env.EXPO_PUBLIC_RC_APPLE_KEY
        : process.env.EXPO_PUBLIC_RC_GOOGLE_KEY;

    if (rcApiKey) {
      try {
        Purchases.configure({ apiKey: rcApiKey });
        // Apple Ads: hangi reklam kelimesinin abonelik/satın alma getirdiğini RevenueCat'te görmek için.
        // AdServices token'ı ATT izni gerektirmez.
        if (Platform.OS === "ios") {
          Purchases.enableAdServicesAttributionTokenCollection().catch(() => {});
        }
      } catch (err: unknown) {
        console.error(
          "[RevenueCat] Yapılandırma hatası:",
          err instanceof Error ? err.message : String(err),
        );
      }
    }
  }, []);

  const app = (
    <BottomSheetModalProvider>
      <ToastProvider>
        <AuthProvider>
          <RootLayoutNav />
        </AuthProvider>
      </ToastProvider>
    </BottomSheetModalProvider>
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* PostHog boş anahtarla fırlatır; anahtar yoksa provider atlanır, usePostHog() undefined döner */}
      {posthogClient ? (
        <PostHogProvider client={posthogClient} debug={__DEV__}>
          {app}
        </PostHogProvider>
      ) : (
        app
      )}
    </GestureHandlerRootView>
  );
}

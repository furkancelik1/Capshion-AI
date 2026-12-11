import { useState } from "react";
import { ActivityIndicator, Alert, Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, Stack } from "expo-router";
import Animated, { FadeInDown, FadeInUp } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { GlassTheme } from "@/constants/LiquidGlass";
import HapticButton from "@/components/HapticButton";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/useAuth";
import { logAppEvent } from "@/utils/analytics";

/**
 * İlk açılış: tek ekran. Ürünün ne yaptığını örnekle gösterir (fotoğraf → başlık),
 * tek ana eylem "Hemen dene" misafir oturumu açar; geri dönenler sağ üstten giriş yapar.
 */
export default function OnboardingScreen() {
  const { t } = useTranslation();
  const { startGuest } = useAuth();
  const insets = useSafeAreaInsets();
  const [starting, setStarting] = useState(false);

  // Hesap istemeden misafir olarak başlat; kayıt, kullanıcı değeri gördükten sonra istenir
  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    const { error } = await startGuest();
    setStarting(false);
    if (error) {
      Alert.alert(t("home.alertError"), error);
      return;
    }
    logAppEvent("guest_started");
    router.replace("/(tabs)");
  };

  const bullets = [t("onboarding.bullet1"), t("onboarding.bullet2"), t("onboarding.bullet3")];

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 },
        ]}
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <View style={styles.brand}>
            <Image source={require("../../assets/images/icon.png")} style={styles.brandLogo} />
            <Text style={styles.brandText}>Capshion AI</Text>
          </View>
          <HapticButton style={styles.loginPill} onPress={() => router.push("/(auth)/login")}>
            <Text style={styles.loginPillText}>{t("auth.signIn")}</Text>
          </HapticButton>
        </View>

        <Animated.View entering={FadeInDown.duration(500)} style={styles.demoCard}>
          <Image
            source={require("../../assets/images/onboarding-sunset.jpg")}
            style={styles.demoImage}
            resizeMode="cover"
            accessibilityLabel={t("onboarding.demoImageLabel")}
          />
          <View style={styles.demoBody}>
            <Text style={styles.demoCaption}>{t("onboarding.demoCaption")}</Text>
            <View style={styles.tagRow}>
              {["demoTag1", "demoTag2", "demoTag3"].map((k) => (
                <View key={k} style={styles.tag}>
                  <Text style={styles.tagText}>{t(`onboarding.${k}`)}</Text>
                </View>
              ))}
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(150).duration(500)}>
          <Text style={styles.title}>{t("onboarding.title")}</Text>
          <View style={styles.bullets}>
            {bullets.map((b) => (
              <View key={b} style={styles.bulletRow}>
                <Ionicons name="checkmark" size={20} color={GlassTheme.primary} />
                <Text style={styles.bulletText}>{b}</Text>
              </View>
            ))}
          </View>
        </Animated.View>

        <View style={styles.spacer} />

        <HapticButton style={styles.startButton} onPress={handleStart} activeOpacity={0.85} disabled={starting}>
          {starting ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.startButtonText}>{t("onboarding.start")}</Text>
          )}
        </HapticButton>
        <Text style={styles.note}>{t("onboarding.freeNote")}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GlassTheme.background,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  brandLogo: {
    width: 30,
    height: 30,
    borderRadius: 8,
  },
  brandText: {
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.3,
    color: GlassTheme.textMain,
  },
  loginPill: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.1)",
    justifyContent: "center",
  },
  loginPillText: {
    fontSize: 14,
    fontWeight: "700",
    color: GlassTheme.textMain,
  },
  demoCard: {
    marginTop: 28,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 12,
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  demoImage: {
    width: "100%",
    height: 190,
    borderRadius: 16,
  },
  demoBody: {
    paddingHorizontal: 6,
    paddingBottom: 6,
    gap: 8,
  },
  demoCaption: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "600",
    color: GlassTheme.textMain,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(52,199,89,0.12)",
  },
  tagText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1E7F3A",
  },
  title: {
    marginTop: 28,
    fontSize: 30,
    lineHeight: 34,
    fontWeight: "800",
    letterSpacing: -0.7,
    color: GlassTheme.textMain,
  },
  bullets: {
    marginTop: 16,
    gap: 10,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  bulletText: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    color: GlassTheme.textMain,
  },
  spacer: {
    flex: 1,
    minHeight: 24,
  },
  startButton: {
    height: 56,
    borderRadius: 16,
    backgroundColor: GlassTheme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  startButtonText: {
    fontSize: 17,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  note: {
    marginTop: 12,
    textAlign: "center",
    fontSize: 13,
    color: GlassTheme.textMuted,
  },
});

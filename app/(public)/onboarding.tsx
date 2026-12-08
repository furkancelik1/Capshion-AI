import { useState } from "react";
import { ActivityIndicator, Alert, Dimensions, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, Stack } from "expo-router";
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  interpolate,
  Extrapolation,
  type SharedValue,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { GlassTheme } from "@/constants/LiquidGlass";
import AmbientGlow from "@/components/AmbientGlow";
import GlassPanel from "@/components/GlassPanel";
import HapticButton from "@/components/HapticButton";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/hooks/useAuth";
import { logAppEvent } from "@/utils/analytics";

const { height, width } = Dimensions.get("window");

const PAGES = [
  {
    title: "onboarding.p1Title",
    subtitle: "onboarding.p1Sub",
    icon: "sparkles" as const,
  },
  {
    title: "onboarding.p2Title",
    subtitle: "onboarding.p2Sub",
    icon: "bulb" as const,
  },
  {
    title: "onboarding.p3Title",
    subtitle: "onboarding.p3Sub",
    icon: "color-palette" as const,
  },
];

function PageDot({ index, scrollY }: { index: number; scrollY: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const input = [(index - 1) * height, index * height, (index + 1) * height];
    const opacity = interpolate(scrollY.value, input, [0.3, 1, 0.3], Extrapolation.CLAMP);
    const scale = interpolate(scrollY.value, input, [0.8, 1.3, 0.8], Extrapolation.CLAMP);
    return { opacity, transform: [{ scale }] };
  });

  return (
    <Animated.View
      style={[
        {
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: GlassTheme.neonPlatinum,
        },
        style,
      ]}
    />
  );
}

function Section({
  index,
  scrollY,
  title,
  subtitle,
  icon,
}: {
  index: number;
  scrollY: SharedValue<number>;
  title: string;
  subtitle: string;
  icon: "sparkles" | "bulb" | "color-palette";
}) {
  const animatedStyle = useAnimatedStyle(() => {
    const input = [(index - 1) * height, index * height, (index + 1) * height];
    const opacity = interpolate(scrollY.value, input, [0, 1, 0], Extrapolation.CLAMP);
    const translateY = interpolate(scrollY.value, input, [50, 0, -50], Extrapolation.CLAMP);
    const scale = interpolate(scrollY.value, input, [0.9, 1, 1.1], Extrapolation.CLAMP);
    return { opacity, transform: [{ translateY }, { scale }] };
  });

  return (
    <View style={styles.page}>
      {index === 0 ? (
        <Animated.View style={[styles.centerContent, animatedStyle]}>
          <Animated.Image
            source={require("@/assets/images/logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </Animated.View>
      ) : (
        <Animated.View style={[styles.centerContent, animatedStyle]}>
          <GlassPanel style={styles.iconCard}>
            <Ionicons name={icon} size={40} color={GlassTheme.primary} />
          </GlassPanel>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </Animated.View>
      )}
    </View>
  );
}

export default function OnboardingScreen() {
  const { t } = useTranslation();
  const { startGuest } = useAuth();
  const insets = useSafeAreaInsets();
  const [starting, setStarting] = useState(false);
  const scrollY = useSharedValue(0);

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

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  return (
    <View style={styles.container}>
      <AmbientGlow />
      <Stack.Screen options={{ headerShown: false }} />
      <Animated.ScrollView
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={height}
        decelerationRate="fast"
        bounces={false}
      >
        {PAGES.map((page, i) => (
          <Section
            key={i}
            index={i}
            scrollY={scrollY}
            title={t(page.title)}
            subtitle={t(page.subtitle)}
            icon={page.icon}
          />
        ))}
        <View style={styles.page}>
          <Animated.View style={styles.centerContent}>
            <GlassPanel style={styles.lastCard}>
              <Ionicons name="rocket" size={44} color={GlassTheme.neonPlatinum} />
              <Text style={styles.lastTitle}>{t("onboarding.readyTitle")}</Text>
              <Text style={styles.lastSubtitle}>
                {t("onboarding.readySub")}
              </Text>
              <HapticButton
                style={styles.startButton}
                onPress={handleStart}
                activeOpacity={0.85}
                disabled={starting}
              >
                {starting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.startButtonText}>{t("onboarding.start")}</Text>
                )}
              </HapticButton>
              <Text style={styles.noSignupNote}>{t("guest.noSignupNote")}</Text>
              <HapticButton onPress={() => router.push("/(auth)/login")}>
                <Text style={styles.loginLink}>{t("guest.haveAccount")}</Text>
              </HapticButton>
            </GlassPanel>
          </Animated.View>
        </View>
      </Animated.ScrollView>

      {/* Geri dönen kullanıcılar sayfaları kaydırmadan giriş yapabilsin */}
      <HapticButton
        style={[styles.topLogin, { top: insets.top + 12 }]}
        onPress={() => router.push("/(auth)/login")}
      >
        <Text style={styles.topLoginText}>{t("auth.signIn")}</Text>
      </HapticButton>

      <View style={styles.dots}>
        {[0, 1, 2].map((i) => (
          <PageDot key={i} index={i} scrollY={scrollY} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  page: {
    width,
    height,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  centerContent: {
    alignItems: "center",
    gap: 20,
  },
  logo: {
    width: 100,
    height: 100,
  },
  title: {
    fontSize: 26,
    fontWeight: "800",
    color: GlassTheme.neonPlatinum,
    letterSpacing: 3,
    textAlign: "center",
    textTransform: "uppercase",
  },
  subtitle: {
    fontSize: 15,
    fontWeight: "500",
    color: GlassTheme.textMuted,
    textAlign: "center",
    lineHeight: 22,
    paddingHorizontal: 10,
  },
  iconCard: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: GlassTheme.border,
  },
  lastCard: {
    alignItems: "center",
    gap: 16,
    padding: 32,
    borderRadius: GlassTheme.radiusLg,
    borderWidth: 1,
    borderColor: GlassTheme.border,
  },
  lastTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: GlassTheme.neonPlatinum,
    letterSpacing: 4,
    textTransform: "uppercase",
  },
  lastSubtitle: {
    fontSize: 14,
    fontWeight: "500",
    color: GlassTheme.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
  startButton: {
    marginTop: 8,
    paddingVertical: 16,
    paddingHorizontal: 40,
    borderRadius: 14,
    backgroundColor: GlassTheme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  startButtonText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  noSignupNote: {
    fontSize: 12,
    fontWeight: "500",
    color: GlassTheme.textMuted,
    textAlign: "center",
  },
  loginLink: {
    fontSize: 14,
    fontWeight: "700",
    color: GlassTheme.neonPlatinum,
    paddingVertical: 6,
  },
  topLogin: {
    position: "absolute",
    right: 20,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: GlassTheme.border,
  },
  topLoginText: {
    fontSize: 13,
    fontWeight: "700",
    color: GlassTheme.textMain,
  },
  dots: {
    position: "absolute",
    bottom: 60,
    flexDirection: "row",
    alignSelf: "center",
    gap: 10,
  },
});

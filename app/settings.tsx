import AmbientGlow from "@/components/AmbientGlow";
import FeedbackModal from "@/components/FeedbackModal";
import HapticButton from "@/components/HapticButton";
import { GlassTheme } from "@/constants/LiquidGlass";
import { PRIVACY_URL, STORE_REVIEW_URL, TERMS_URL } from "@/constants/links";
import { useAuth } from "@/hooks/useAuth";
import { DAILY_RITUAL_ENABLED, useDailyRitual } from "@/hooks/useDailyRitual";
import { SUPPORTED_LANGUAGES } from "@/i18n";
import { api } from "@/services/api";
import { logAppEvent } from "@/utils/analytics";
import { hasPremiumEntitlement } from "@/utils/revenueCat";
import { Ionicons } from "@expo/vector-icons";
import * as Application from "expo-application";
import { BlurView } from "expo-blur";
import * as Notifications from "expo-notifications";
import { router, Stack, useFocusEffect } from "expo-router";
import { ReactNode, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Purchases from "react-native-purchases";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { upper } from "@/utils/upper";

/** Her dil kendi adıyla gösterilir */
const LANGUAGE_NAMES: Record<string, string> = {
  tr: "Türkçe",
  en: "English",
  es: "Español",
  pt: "Português",
  fr: "Français",
  ru: "Русский",
};

function SectionHeader({ title }: { title: string }) {
  return <Text style={styles.sectionHeader}>{upper(title)}</Text>;
}

function Section({ children }: { children: ReactNode }) {
  return (
    <BlurView intensity={50} tint="systemThinMaterialLight" style={styles.section}>
      {children}
    </BlurView>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

function Row({
  icon,
  label,
  onPress,
  right,
  external,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress?: () => void;
  right?: ReactNode;
  external?: boolean;
}) {
  const content = (
    <>
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={18} color={GlassTheme.primary} />
      </View>
      <Text style={styles.rowLabel}>{label}</Text>
      {right}
      {onPress && !right && (
        <Ionicons
          name={external ? "open-outline" : "chevron-forward"}
          size={16}
          color="#C7C7CC"
        />
      )}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <HapticButton style={styles.row} onPress={onPress} activeOpacity={0.5}>
      {content}
    </HapticButton>
  );
}

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { user, setPremiumStatus } = useAuth();
  const { data: daily, savePreferences } = useDailyRitual();

  const [showFeedback, setShowFeedback] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [savingNotif, setSavingNotif] = useState(false);
  const [notifPermission, setNotifPermission] = useState<"granted" | "denied" | "undetermined">("undetermined");

  // Kullanıcı sistem ayarlarından dönünce izin durumu güncel görünsün
  useFocusEffect(
    useCallback(() => {
      Notifications.getPermissionsAsync()
        .then(({ status }) => setNotifPermission(status as typeof notifPermission))
        .catch(() => {});
    }, []),
  );

  const dailyOn = !!daily?.preferences.optedIn && !!daily?.preferences.enabled;

  const toggleDaily = async (next: boolean) => {
    if (!daily || savingNotif) return;
    if (next && notifPermission !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      setNotifPermission(status as typeof notifPermission);
      if (status !== "granted") {
        Alert.alert(t("appSettings.notifDeniedTitle"), t("appSettings.notifDeniedBody"), [
          { text: t("common.cancel"), style: "cancel" },
          { text: t("appSettings.openSystemSettings"), onPress: () => Linking.openSettings() },
        ]);
        return;
      }
    }
    setSavingNotif(true);
    try {
      await savePreferences({
        niche: daily.preferences.niche,
        notifyHour: daily.preferences.notifyHour,
        enabled: next,
      });
      logAppEvent("settings_daily_notification", { enabled: next });
    } catch {
      Alert.alert(t("home.alertError"), t("errors.generic"));
    } finally {
      setSavingNotif(false);
    }
  };

  const handleRestore = async () => {
    if (restoring) return;
    setRestoring(true);
    try {
      const customerInfo = await Purchases.restorePurchases();
      if (hasPremiumEntitlement(customerInfo)) {
        setPremiumStatus(true);
        api.syncPurchase({ isSubscription: true }).catch(() => {});
        Alert.alert(t("paywall.restoreDoneTitle"), t("appSettings.restoreSuccess"));
      } else {
        Alert.alert(t("paywall.restoreDoneTitle"), t("paywall.restoreNothing"));
      }
      logAppEvent("settings_restore", { premium: hasPremiumEntitlement(customerInfo) });
    } catch (err: any) {
      Alert.alert(t("paywall.restoreFailedTitle"), err?.message || t("paywall.restoreFailedBody"));
    } finally {
      setRestoring(false);
    }
  };

  const openUrl = (url: string) => {
    Linking.openURL(url).catch(() => Alert.alert(t("home.alertError"), t("errors.generic")));
  };

  const version = Application.nativeApplicationVersion ?? "";
  const build = Application.nativeBuildVersion ?? "";
  const currentLang = (i18n.language || "en").slice(0, 2);

  return (
    <View style={styles.container}>
      <AmbientGlow />
      <Stack.Screen options={{ headerShown: false }} />

      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
        >
          <Ionicons name="chevron-back" size={26} color={GlassTheme.textMain} />
        </TouchableOpacity>
        <Text style={styles.title}>{t("appSettings.title")}</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Genel ── */}
        <SectionHeader title={t("appSettings.general")} />
        <Section>
          <Row
            icon="language-outline"
            label={t("profile.language")}
            onPress={() => setLangOpen((v) => !v)}
            right={
              <View style={styles.langValue}>
                <Text style={styles.langValueText}>{LANGUAGE_NAMES[currentLang] ?? currentLang}</Text>
                <Ionicons name={langOpen ? "chevron-up" : "chevron-down"} size={16} color="#C7C7CC" />
              </View>
            }
          />
          {langOpen &&
            SUPPORTED_LANGUAGES.map((lng) => {
              const active = currentLang === lng;
              return (
                <TouchableOpacity
                  key={lng}
                  style={styles.langOption}
                  onPress={() => {
                    i18n.changeLanguage(lng);
                    setLangOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.langOptionText, active && styles.langOptionTextActive]}>
                    {LANGUAGE_NAMES[lng]}
                  </Text>
                  {active && <Ionicons name="checkmark" size={18} color={GlassTheme.primary} />}
                </TouchableOpacity>
              );
            })}
          {DAILY_RITUAL_ENABLED && daily && (
            <>
              <Separator />
              <Row
                icon="notifications-outline"
                label={t("appSettings.dailyIdeaNotif")}
                right={
                  savingNotif ? (
                    <ActivityIndicator color={GlassTheme.primary} />
                  ) : (
                    <Switch
                      value={dailyOn}
                      onValueChange={toggleDaily}
                      trackColor={{ true: GlassTheme.primary, false: "#E5E5EA" }}
                      ios_backgroundColor="#E5E5EA"
                    />
                  )
                }
              />
            </>
          )}
          {notifPermission === "denied" && (
            <>
              <Separator />
              <Row
                icon="alert-circle-outline"
                label={t("appSettings.notifPermissionOff")}
                onPress={() => Linking.openSettings()}
                external
              />
            </>
          )}
        </Section>

        {/* ── Satın alımlar ── */}
        <SectionHeader title={t("appSettings.purchases")} />
        <Section>
          <Row
            icon="refresh-outline"
            label={t("appSettings.restorePurchases")}
            onPress={handleRestore}
            right={restoring ? <ActivityIndicator color={GlassTheme.primary} /> : undefined}
          />
        </Section>
        {user?.is_guest && <Text style={styles.footnote}>{t("appSettings.restoreGuestNote")}</Text>}

        {/* ── Destek ── */}
        <SectionHeader title={t("appSettings.support")} />
        <Section>
          <Row
            icon="chatbubble-ellipses-outline"
            label={t("appSettings.contactUs")}
            onPress={() => setShowFeedback(true)}
          />
          <Separator />
          <Row
            icon="star-outline"
            label={t("appSettings.rateApp")}
            onPress={() => {
              logAppEvent("settings_rate_tapped");
              if (STORE_REVIEW_URL) openUrl(STORE_REVIEW_URL);
            }}
            external
          />
        </Section>

        {/* ── Yasal ── */}
        <SectionHeader title={t("appSettings.legal")} />
        <Section>
          <Row
            icon="shield-checkmark-outline"
            label={t("paywall.privacy")}
            onPress={() => openUrl(PRIVACY_URL)}
            external
          />
          <Separator />
          <Row
            icon="document-text-outline"
            label={t("paywall.terms")}
            onPress={() => openUrl(TERMS_URL)}
            external
          />
        </Section>

        <Text style={styles.version}>
          Capshion {version}
          {build ? ` (${build})` : ""}
        </Text>
      </ScrollView>

      <FeedbackModal visible={showFeedback} onClose={() => setShowFeedback(false)} userId={user?.id} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F2F2F7",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: GlassTheme.textMain,
  },
  scroll: {
    paddingHorizontal: 16,
  },
  sectionHeader: {
    fontSize: 13,
    fontWeight: "600",
    color: GlassTheme.textMuted,
    letterSpacing: 0.5,
    paddingHorizontal: 4,
    paddingTop: 24,
    paddingBottom: 8,
  },
  section: {
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 0.5,
    borderColor: "rgba(0,0,0,0.06)",
  },
  separator: {
    height: 0.5,
    backgroundColor: "rgba(0,0,0,0.06)",
    marginLeft: 60,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    paddingVertical: 11,
    paddingHorizontal: 16,
    gap: 14,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(52,199,89,0.15)",
  },
  rowLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    color: GlassTheme.textMain,
  },
  langValue: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  langValueText: {
    fontSize: 15,
    color: GlassTheme.textMuted,
  },
  langOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingLeft: 60,
    paddingRight: 16,
  },
  langOptionText: {
    fontSize: 16,
    color: GlassTheme.textMain,
  },
  langOptionTextActive: {
    fontWeight: "600",
    color: GlassTheme.primary,
  },
  footnote: {
    fontSize: 12,
    lineHeight: 16,
    color: GlassTheme.textMuted,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  version: {
    textAlign: "center",
    fontSize: 12,
    color: GlassTheme.textMuted,
    marginTop: 32,
  },
});

import AmbientGlow from "@/components/AmbientGlow";
import HapticButton from "@/components/HapticButton";
import { GlassTheme } from "@/constants/LiquidGlass";
import { STORE_PAGE_URL } from "@/constants/links";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/hooks/useAuth";
import { api, ReferralInfo } from "@/services/api";
import { logAppEvent } from "@/utils/analytics";
import { upper } from "@/utils/upper";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const GUEST_SIGNUP_BONUS = 3;

export default function InviteScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [info, setInfo] = useState<ReferralInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [code, setCode] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);

  const isGuest = !!user?.is_guest;

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      setInfo(await api.getReferral());
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, user?.is_guest]),
  );

  const reward = info?.reward ?? 3;

  const handleCopy = async () => {
    if (!info?.code) return;
    await Clipboard.setStringAsync(info.code);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    showToast(t("invite.copied"), "success");
  };

  const handleShare = async () => {
    if (!info?.code) return;
    const message = t("invite.shareMessage", { code: info.code, count: reward, url: STORE_PAGE_URL });
    try {
      const result = await Share.share({ message });
      const completed = result.action === Share.sharedAction;
      logAppEvent("referral_shared", { completed });
    } catch {
      // kullanıcı paylaşım menüsünü kapattı ya da paylaşım kullanılamıyor
    }
  };

  const handleRedeem = async () => {
    const trimmed = code.trim();
    if (!trimmed || redeeming) return;
    setRedeeming(true);
    setRedeemError(null);
    try {
      const res = await api.redeemReferral(trimmed);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast(t("invite.redeemed", { count: res.reward }), "success");
      logAppEvent("referral_redeemed");
      setCode("");
      load();
    } catch (err) {
      setRedeemError(err instanceof Error ? err.message : t("errors.generic"));
    } finally {
      setRedeeming(false);
    }
  };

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
        <Text style={styles.title}>{t("invite.title")}</Text>
        <View style={styles.backBtn} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Tanıtım ── */}
          <View style={styles.hero}>
            <View style={styles.heroIcon}>
              <Ionicons name="gift" size={30} color={GlassTheme.primary} />
            </View>
            <Text style={styles.heroTitle}>
              {isGuest ? t("invite.guestTitle") : t("invite.heroTitle")}
            </Text>
            <Text style={styles.heroBody}>
              {isGuest
                ? t("invite.guestBody", { bonus: GUEST_SIGNUP_BONUS })
                : t("invite.heroBody", { count: reward })}
            </Text>
          </View>

          {isGuest ? (
            <HapticButton style={styles.primaryBtn} onPress={() => router.push("/(auth)/register")}>
              <Text style={styles.primaryBtnText}>{t("invite.guestCta")}</Text>
            </HapticButton>
          ) : loading ? (
            <ActivityIndicator color={GlassTheme.primary} style={{ marginTop: 24 }} />
          ) : loadFailed || !info?.code ? (
            <TouchableOpacity onPress={load} style={styles.errorBox}>
              <Text style={styles.errorText}>{t("invite.loadError")}</Text>
              <Ionicons name="refresh" size={18} color={GlassTheme.textMuted} />
            </TouchableOpacity>
          ) : (
            <>
              {/* ── Kod kartı ── */}
              <BlurView intensity={50} tint="systemThinMaterialLight" style={styles.codeCard}>
                <Text style={styles.codeLabel}>{upper(t("invite.yourCode"))}</Text>
                <View style={styles.codeRow}>
                  <Text style={styles.codeText} selectable accessibilityLabel={info.code.split("").join(" ")}>
                    {info.code}
                  </Text>
                  <TouchableOpacity
                    style={styles.copyBtn}
                    onPress={handleCopy}
                    accessibilityRole="button"
                    accessibilityLabel={t("invite.copy")}
                  >
                    <Ionicons name="copy-outline" size={16} color={GlassTheme.primary} />
                    <Text style={styles.copyText}>{t("invite.copy")}</Text>
                  </TouchableOpacity>
                </View>
              </BlurView>

              <HapticButton style={styles.primaryBtn} onPress={handleShare}>
                <Ionicons name="share-outline" size={19} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>{t("invite.share")}</Text>
              </HapticButton>

              {/* ── İstatistik ── */}
              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statValue}>{info.invited}</Text>
                  <Text style={styles.statLabel}>{t("invite.statsInvited")}</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statValue}>{info.rewarded * reward}</Text>
                  <Text style={styles.statLabel}>{t("invite.statsEarned")}</Text>
                </View>
              </View>

              {/* ── Nasıl çalışır ── */}
              <Text style={styles.sectionHeader}>{upper(t("invite.howTitle"))}</Text>
              <BlurView intensity={50} tint="systemThinMaterialLight" style={styles.section}>
                {[t("invite.how1"), t("invite.how2", { count: reward }), t("invite.how3", { count: reward })].map(
                  (line, i) => (
                    <View key={i} style={styles.howRow}>
                      <View style={styles.howNum}>
                        <Text style={styles.howNumText}>{i + 1}</Text>
                      </View>
                      <Text style={styles.howText}>{line}</Text>
                    </View>
                  ),
                )}
              </BlurView>
              {!!info.cap && <Text style={styles.note}>{t("invite.capNote", { count: info.cap })}</Text>}

              {/* ── Kod kullan (yalnızca yeni hesaplar) ── */}
              {info.can_redeem && (
                <>
                  <Text style={styles.sectionHeader}>{upper(t("invite.haveCode"))}</Text>
                  <BlurView intensity={50} tint="systemThinMaterialLight" style={styles.redeemCard}>
                    <TextInput
                      style={styles.input}
                      value={code}
                      onChangeText={(v) => {
                        setCode(v.toUpperCase());
                        if (redeemError) setRedeemError(null);
                      }}
                      placeholder={t("invite.codePlaceholder")}
                      placeholderTextColor="#AEAEB2"
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={12}
                      returnKeyType="done"
                      onSubmitEditing={handleRedeem}
                    />
                    <HapticButton
                      style={[styles.applyBtn, (!code.trim() || redeeming) && styles.applyBtnDisabled]}
                      onPress={handleRedeem}
                      disabled={!code.trim() || redeeming}
                    >
                      {redeeming ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text style={styles.applyText}>{t("invite.apply")}</Text>
                      )}
                    </HapticButton>
                  </BlurView>
                  {redeemError ? (
                    <Text style={styles.redeemError}>{redeemError}</Text>
                  ) : (
                    <Text style={styles.note}>{t("invite.redeemHint")}</Text>
                  )}
                </>
              )}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F2F2F7" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  backBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 17, fontWeight: "700", color: GlassTheme.textMain },
  scroll: { paddingHorizontal: 16 },

  hero: { alignItems: "center", paddingTop: 16, paddingBottom: 24, paddingHorizontal: 12 },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(52,199,89,0.14)",
    marginBottom: 16,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: GlassTheme.textMain,
    textAlign: "center",
    letterSpacing: -0.4,
  },
  heroBody: {
    fontSize: 15,
    lineHeight: 21,
    color: GlassTheme.textMuted,
    textAlign: "center",
    marginTop: 8,
  },

  codeCard: {
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: "rgba(52,199,89,0.35)",
    borderStyle: "dashed",
    paddingVertical: 16,
    paddingHorizontal: 18,
    backgroundColor: "rgba(255,255,255,0.6)",
  },
  codeLabel: { fontSize: 12, fontWeight: "600", color: GlassTheme.textMuted, letterSpacing: 0.5 },
  codeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  codeText: {
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: 4,
    color: GlassTheme.textMain,
    fontVariant: ["tabular-nums"],
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(52,199,89,0.12)",
  },
  copyText: { fontSize: 14, fontWeight: "600", color: GlassTheme.primary },

  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 54,
    borderRadius: 16,
    backgroundColor: GlassTheme.primary,
    marginTop: 14,
  },
  primaryBtnText: { fontSize: 17, fontWeight: "700", color: "#FFFFFF" },

  statsRow: { flexDirection: "row", gap: 12, marginTop: 14 },
  statBox: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 0.5,
    borderColor: "rgba(0,0,0,0.06)",
  },
  statValue: { fontSize: 22, fontWeight: "800", color: GlassTheme.textMain, fontVariant: ["tabular-nums"] },
  statLabel: { fontSize: 13, color: GlassTheme.textMuted, marginTop: 2 },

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
    paddingVertical: 6,
  },
  howRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 16 },
  howNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(52,199,89,0.15)",
  },
  howNumText: { fontSize: 13, fontWeight: "700", color: GlassTheme.primary },
  howText: { flex: 1, fontSize: 15, lineHeight: 20, color: GlassTheme.textMain },
  note: { fontSize: 13, color: GlassTheme.textMuted, paddingHorizontal: 4, marginTop: 8 },

  redeemCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 0.5,
    borderColor: "rgba(0,0,0,0.06)",
    padding: 8,
    paddingLeft: 16,
  },
  input: {
    flex: 1,
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: 2,
    color: GlassTheme.textMain,
    paddingVertical: 10,
  },
  applyBtn: {
    paddingHorizontal: 18,
    height: 42,
    minWidth: 84,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: GlassTheme.primary,
  },
  applyBtnDisabled: { opacity: 0.4 },
  applyText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
  redeemError: { fontSize: 13, color: "#FF3B30", paddingHorizontal: 4, marginTop: 8 },

  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 16,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
  },
  errorText: { fontSize: 15, color: GlassTheme.textMuted },
});

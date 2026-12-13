import AgeRangeSelector from "@/components/AgeRangeSelector";
import AmbientGlow from "@/components/AmbientGlow";
import { LogOutIcon } from "@/components/GlassIcons";
import GlassPanel from "@/components/GlassPanel";
import HapticButton from "@/components/HapticButton";
import { logAppEvent } from "@/utils/analytics";
import PremiumBadge from "@/components/PremiumBadge";
import { GlassTheme } from "@/constants/LiquidGlass";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/hooks/useAuth";
import { api, ApiError } from "@/services/api";
import { firebaseDeleteCurrentUser } from "@/services/firebase";
import { hasPremiumEntitlement } from "@/utils/revenueCat";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Purchases, { PRODUCT_CATEGORY } from "react-native-purchases";
import { upper } from "@/utils/upper";

interface UserProfile {
  email: string | null;
  credits_remaining: number;
  age_range: string | null;
  is_premium: boolean;
}

function SectionHeader({ title }: { title: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionHeaderText}>{upper(title)}</Text>
    </View>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

function RowItem({
  icon,
  label,
  value,
  onPress,
  tint,
  destructive,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  tint?: string;
  destructive?: boolean;
}) {
  const Container = onPress ? HapticButton : View;

  return (
    <Container style={styles.row} onPress={onPress} activeOpacity={0.5}>
      <View
        style={[
          styles.iconWrap,
          { backgroundColor: tint || "rgba(52,199,89,0.15)" },
        ]}
      >
        <Ionicons name={icon} size={18} color={GlassTheme.primary} />
      </View>
      <Text style={[styles.rowLabel, destructive && { color: "#FF3B30" }]}>
        {label}
      </Text>
      {value && <Text style={styles.rowValue}>{value}</Text>}
      {onPress && !destructive && (
        <Ionicons
          name="chevron-forward"
          size={16}
          color="#C7C7CC"
        />
      )}
    </Container>
  );
}

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { user, signOut, setPremiumStatus } = useAuth();
  const { showToast } = useToast();
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [editingAge, setEditingAge] = useState(false);
  const [ageRange, setAgeRange] = useState<string | null>(null);

  // RevenueCat States
  const [isPremium, setIsPremium] = useState(false);
  const [rcPackages, setRcPackages] = useState<any[]>([]);
  const [rcLoaded, setRcLoaded] = useState(false);
  // Satın alma sürerken tekrar basılmasın (aynı anda birden fazla StoreKit isteği takılmaya yol açıyordu)
  const [purchasingId, setPurchasingId] = useState<string | null>(null);

  // Backend (is_premium) veya RevenueCat entitlement'ından biri premium diyorsa premium say.
  const isUserPremium = isPremium || !!profile?.is_premium;

  // Fiyatlar her odaklanışta yenilenir: ilk açılışta kalan eski (ör. sandbox/dolar) fiyatlar ekranda takılı kalmasın
  useFocusEffect(useCallback(() => {
    let mounted = true;
    const initRevenueCat = async () => {
      try {
        // 1. Kullanıcı premium mu kontrolü
        const customerInfo = await Purchases.getCustomerInfo();
        if (mounted) {
          setIsPremium(hasPremiumEntitlement(customerInfo));
        }

        // 2. Kredi paketlerini (default teklifini) çekme
        const offerings = await Purchases.getOfferings();
        if (mounted && offerings.current !== null) {
          // Aylık abonelik paketi kredi paketi değildir; "Kredi Takviyesi"
          // listesine karışmaması için burada ayıklanır (satın alma Paywall'da yapılır).
          const creditsOnly = offerings.current.availablePackages.filter(
            (pkg) => pkg.product?.productCategory !== PRODUCT_CATEGORY.SUBSCRIPTION,
          );
          setRcPackages(creditsOnly);
        }
      } catch (err: any) {
        console.error(
          "[Profile] RevenueCat verileri alınamadı:",
          err?.message ?? err,
        );
      } finally {
        if (mounted) setRcLoaded(true);
      }
    };
    initRevenueCat();
    return () => {
      mounted = false;
    };
  }, []));

  const fetchProfile = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      if (!user?.id) return;
      if (!opts?.silent) setLoadingProfile(true);
      const data = await api.getProfile();
      if (data) {
        setProfile(data);
        setAgeRange(data.age_range);
        setPremiumStatus(!!data.is_premium);
      }
    } catch {
      console.log("Profil yüklenirken hata");
    } finally {
      // Sessiz yenilemede de ilk yükleme durumunu kapat (aksi halde kredi "..." kalır)
      setLoadingProfile(false);
    }
  }, [user?.id, setPremiumStatus]);

  // Ekrana her odaklanıldığında (ilk açılış dahil) kredi/premium bilgisini sessizce günceller
  useFocusEffect(
    useCallback(() => {
      if (!user?.id) return;
      fetchProfile({ silent: true });

      // RevenueCat'teki aktif abonelik durumunu da kontrol et
      Purchases.getCustomerInfo()
        .then((info) => {
          const prem = hasPremiumEntitlement(info);
          setIsPremium(prem);
          if (prem) {
            setPremiumStatus(true);
            api.syncPurchase({ isSubscription: true }).catch(() => {});
          }
        })
        .catch(() => {});
    }, [user, fetchProfile, setPremiumStatus]),
  );

  const handleSaveAgeRange = async () => {
    if (!user || !ageRange) return;
    try {
      await api.updateAgeRange(ageRange);
      setEditingAge(false);
      setProfile((prev) => (prev ? { ...prev, age_range: ageRange } : prev));
    } catch {
      Alert.alert(t("common.error"), t("profile.ageUpdateFailed"));
    }
  };

  const handleSignOut = () => {
    // Misafir çıkış yaparsa ürettiği başlıklara bir daha ulaşamaz; bunu açıkça söyle
    Alert.alert(t("profile.signOut"), user?.is_guest ? t("guest.signOutConfirm") : t("profile.signOutConfirm"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("common.yes"), style: "destructive", onPress: signOut },
    ]);
  };

  const runDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      try {
        await api.deleteAccount();
      } catch (err) {
        // Apple ile bağlı hesap: Apple token'larını iptal edebilmek için yeniden doğrulama
        if (err instanceof ApiError && err.status === 409 && Platform.OS === "ios") {
          const AppleAuthentication = require("expo-apple-authentication");
          const cred = await AppleAuthentication.signInAsync({ requestedScopes: [] });
          if (!cred?.authorizationCode) throw err;
          await api.deleteAccount(cred.authorizationCode);
        } else {
          throw err;
        }
      }
      await firebaseDeleteCurrentUser();
      await signOut();
      showToast(t("profile.deleteAccountDone"), "success");
    } catch (err: any) {
      if (err?.code === "ERR_REQUEST_CANCELED") return; // Apple penceresi kapatıldı
      showToast(err?.message || t("profile.deleteAccountFailed"), "error");
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(t("profile.deleteAccount"), t("profile.deleteAccountConfirm"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("profile.deleteAccountAction"), style: "destructive", onPress: runDeleteAccount },
    ]);
  };

  // Google Play Satın Alma Tetikleyicisi
  const handlePurchase = async (pack: any) => {
    // Misafir önce hesap oluşturur: satın alınan krediler kalıcı bir hesaba bağlansın
    if (user?.is_guest) {
      logAppEvent("guest_signup_prompt_tapped", { source: "profile_credit_pack" });
      router.push("/paywall");
      return;
    }
    if (purchasingId) return;
    setPurchasingId(pack.identifier);
    try {
      // 1. Google Play penceresini açar ve ödemeyi bekler
      const { customerInfo } = await Purchases.purchasePackage(pack);

      const isPrem = hasPremiumEntitlement(customerInfo);
      if (isPrem) {
        setIsPremium(true);
        setPremiumStatus(true);
      }

      // 2. Satın almayı backend ile anında doğrula ve bakiyeyi güncelle
      const latestTx = customerInfo.nonSubscriptionTransactions?.slice(-1)[0];
      try {
        const syncRes = await api.syncPurchase({
          productId: pack.product.identifier,
          isSubscription: isPrem,
          transactionId: latestTx?.transactionIdentifier,
        });
        if (syncRes?.profile) {
          setProfile(syncRes.profile);
        }
      } catch (syncErr) {
        console.warn("[Profile] Satın alma sync uyarısı:", syncErr);
      }

      // 3. Başarılı olursa kullanıcıya bilgi ver
      Alert.alert(
        t("profile.purchaseDoneTitle"),
        t("profile.purchaseDoneBody"),
      );

      fetchProfile({ silent: true });
    } catch (e: any) {
      // Kullanıcı kendi isteğiyle pencereyi kapatmadıysa hatayı göster
      if (!e.userCancelled) {
        Alert.alert(t("profile.purchaseErrorTitle"), e.message);
      }
    } finally {
      setPurchasingId(null);
    }
  };

  return (
    <View style={styles.container}>
      <AmbientGlow />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.pageTitle}>{t("tabs.profile")}</Text>

        {/* ── Hesap kartı ── */}
        <View style={styles.accountCard}>
          <View style={[styles.avatar, isUserPremium && styles.avatarPremium]}>
            <Text style={styles.avatarLetter}>
              {user?.is_guest ? t("guest.guestLabel")[0] : (profile?.email || user?.email || "C")[0].toUpperCase()}
            </Text>
          </View>
          <View style={styles.accountText}>
            <Text style={styles.accountName} numberOfLines={1}>
              {user?.is_guest ? t("guest.guestName") : profile?.email || user?.email}
            </Text>
            <Text style={styles.accountSub} numberOfLines={2}>
              {user?.is_guest ? t("guest.guestSub") : isUserPremium ? t("profile.premiumMember") : t("profile.freePlan")}
            </Text>
          </View>
          {user?.is_guest && (
            <HapticButton
              style={styles.accountCta}
              onPress={() => {
                logAppEvent("guest_signup_prompt_tapped", { source: "profile" });
                router.push("/(auth)/register");
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.accountCtaText}>{t("guest.openAccountShort")}</Text>
            </HapticButton>
          )}
        </View>

        {/* ── Kredi bakiyesi ── */}
        {!isUserPremium && (
          <View style={styles.balanceCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.balanceLabel}>{t("profile.yourCredits")}</Text>
              <View style={styles.balanceRow}>
                <Text style={styles.balanceValue}>{loadingProfile ? "…" : profile?.credits_remaining ?? 0}</Text>
                <Text style={styles.balanceUnit}>{t("profile.creditUnit")}</Text>
              </View>
              <Text style={styles.balanceNote}>{t("profile.creditNote")}</Text>
            </View>
            <HapticButton style={styles.buyBtn} onPress={() => router.push("/paywall")} activeOpacity={0.85}>
              <Text style={styles.buyBtnText}>{t("profile.buyCredits")}</Text>
            </HapticButton>
          </View>
        )}

        {/* ── Premium ── */}
        {!loadingProfile && !isUserPremium && (
          <View style={styles.premiumBox}>
            <View style={styles.premiumHead}>
              <Ionicons name="diamond" size={18} color={GlassTheme.primary} />
              <Text style={styles.premiumTitle}>Premium</Text>
            </View>
            {(["feature1", "feature2", "feature3"] as const).map((k) => (
              <View key={k} style={styles.premiumRow}>
                <Ionicons name="checkmark" size={16} color={GlassTheme.primary} />
                <Text style={styles.premiumText}>{t(`paywall.${k}`)}</Text>
              </View>
            ))}
            <HapticButton style={styles.premiumCta} onPress={() => router.push("/paywall")} activeOpacity={0.85}>
              <Text style={styles.premiumCtaText}>{t("profile.goPremium")}</Text>
            </HapticButton>
          </View>
        )}
        {isUserPremium && (
          <View style={styles.badgeWrap}>
            <PremiumBadge isPremium />
          </View>
        )}

        {/* ── Kredi paketleri: okunur liste ── */}
        {!isUserPremium && (!rcLoaded || rcPackages.length > 0) && (
          <>
            <SectionHeader title={t("profile.creditPacks")} />
            <View style={styles.packList}>
              {rcPackages.length === 0 ? (
                <View style={{ padding: 20, alignItems: "center" }}>
                  <ActivityIndicator color={GlassTheme.primary} />
                </View>
              ) : (
                rcPackages.map((pkg, idx) => {
                  // Ürün kimliğinden (örn: "30_credits") rakamı ayıkla
                  const match = pkg.product.identifier.match(/\d+/);
                  const credits = match ? parseInt(match[0], 10) : 0;
                  const isPopular = credits === 30;
                  return (
                    <View key={pkg.identifier}>
                      {idx > 0 && <View style={styles.packSep} />}
                      <HapticButton
                        style={[styles.packRow, isPopular && styles.packRowPopular]}
                        onPress={() => handlePurchase(pkg)}
                        disabled={!!purchasingId}
                      >
                        <View style={styles.packLeft}>
                          <Text style={styles.packCredits}>{t("profile.packCredits", { count: credits })}</Text>
                          {isPopular && (
                            <View style={styles.popularBadge}>
                              <Text style={styles.popularText}>{t("profile.popular")}</Text>
                            </View>
                          )}
                        </View>
                        {purchasingId === pkg.identifier ? (
                          <ActivityIndicator color={GlassTheme.primary} />
                        ) : (
                          <Text style={styles.packPriceText}>{pkg.product.priceString}</Text>
                        )}
                      </HapticButton>
                    </View>
                  );
                })
              )}
            </View>
          </>
        )}

        {/* ── Yaş Düzenleme ── */}
        {editingAge && (
          <GlassPanel style={styles.agePanel}>
            <AgeRangeSelector value={ageRange} onChange={setAgeRange} />
            <View style={styles.ageActions}>
              <HapticButton
                style={styles.ageSaveBtn}
                onPress={handleSaveAgeRange}
              >
                <Text style={styles.ageSaveText}>{t("common.save")}</Text>
              </HapticButton>
              <HapticButton
                style={styles.ageCancelBtn}
                onPress={() => {
                  setEditingAge(false);
                  setAgeRange(profile?.age_range || null);
                }}
              >
                <Text style={styles.ageCancelText}>{t("common.cancel")}</Text>
              </HapticButton>
            </View>
          </GlassPanel>
        )}

        {/* ── Ayarlar (dil, bildirimler, destek, yasal) ayrı ekranda ── */}
        <SectionHeader title={t("profile.accountSection")} />
        <BlurView
          intensity={50}
          tint="systemThinMaterialLight"
          style={styles.section}
        >
          <RowItem
            icon="gift-outline"
            label={t("profile.inviteRow")}
            value={t("profile.inviteBadge", { count: 3 })}
            onPress={() => router.push("/invite")}
          />
          <Separator />
          <RowItem
            icon="person-outline"
            label={t("profile.ageRange")}
            value={profile?.age_range || t("profile.ageNotSet")}
            onPress={() => setEditingAge(true)}
          />
          <Separator />
          <RowItem
            icon="settings-outline"
            label={t("appSettings.title")}
            onPress={() => router.push("/settings")}
          />
        </BlurView>

        {/* ── Section: Çıkış ── */}
        <View style={styles.signOutSection}>
          <BlurView
            intensity={50}
            tint="systemThinMaterialLight"
            style={styles.section}
          >
            <HapticButton style={styles.signOutRow} onPress={handleSignOut}>
              <LogOutIcon size={18} />
              <Text style={styles.signOutText}>{t("profile.signOut")}</Text>
            </HapticButton>
          </BlurView>
        </View>

        {/* ── Hesabı sil (App Store / Google Play zorunluluğu) ── */}
        <TouchableOpacity
          style={styles.deleteAccountRow}
          onPress={handleDeleteAccount}
          disabled={deletingAccount}
          accessibilityRole="button"
          accessibilityLabel={t("profile.deleteAccount")}
        >
          {deletingAccount ? (
            <ActivityIndicator size="small" color="rgba(255,59,48,0.8)" />
          ) : (
            <Text style={styles.deleteAccountText}>{t("profile.deleteAccount")}</Text>
          )}
        </TouchableOpacity>
      </ScrollView>

    </View>
  );
}

const styles = StyleSheet.create({
  pageTitle: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.6,
    color: GlassTheme.textMain,
    marginTop: 8,
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  accountCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(52,199,89,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarPremium: {
    borderWidth: 2,
    borderColor: "#D4AF37",
  },
  avatarLetter: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1E7F3A",
  },
  accountText: {
    flex: 1,
    minWidth: 0,
  },
  accountName: {
    fontSize: 16,
    fontWeight: "700",
    color: GlassTheme.textMain,
  },
  accountSub: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 17,
    color: GlassTheme.textMuted,
  },
  accountCta: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: GlassTheme.primary,
    justifyContent: "center",
  },
  accountCtaText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  balanceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
    padding: 18,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
  },
  balanceLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: GlassTheme.textMuted,
    letterSpacing: 0.4,
  },
  balanceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    marginTop: 4,
  },
  balanceValue: {
    fontSize: 40,
    fontWeight: "800",
    letterSpacing: -1,
    color: GlassTheme.textMain,
  },
  balanceUnit: {
    fontSize: 15,
    fontWeight: "600",
    color: GlassTheme.textMuted,
  },
  balanceNote: {
    marginTop: 4,
    fontSize: 12,
    color: GlassTheme.textMuted,
  },
  buyBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: GlassTheme.primary,
    justifyContent: "center",
  },
  buyBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1E7F3A",
  },
  premiumBox: {
    marginTop: 14,
    padding: 18,
    borderRadius: 20,
    backgroundColor: "rgba(52,199,89,0.08)",
    borderWidth: 1,
    borderColor: "rgba(52,199,89,0.3)",
    gap: 10,
  },
  premiumHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  premiumTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: GlassTheme.textMain,
  },
  premiumRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  premiumText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
    color: GlassTheme.textMain,
  },
  premiumCta: {
    marginTop: 4,
    height: 48,
    borderRadius: 14,
    backgroundColor: GlassTheme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  premiumCtaText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  packList: {
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    overflow: "hidden",
  },
  packSep: {
    height: 1,
    backgroundColor: "rgba(0,0,0,0.06)",
    marginLeft: 16,
  },
  packRow: {
    minHeight: 56,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  packRowPopular: {
    backgroundColor: "rgba(52,199,89,0.08)",
  },
  packLeft: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  packCredits: {
    fontSize: 16,
    fontWeight: "700",
    color: GlassTheme.textMain,
  },
  popularBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: GlassTheme.primary,
  },
  popularText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.3,
  },
  packPriceText: {
    fontSize: 15,
    fontWeight: "700",
    color: GlassTheme.textMain,
  },
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  scrollContent: {
    paddingTop: 100,
    paddingBottom: 170,
    paddingHorizontal: 16,
  },

  /* ── Header ── */
  header: {
    alignItems: "center",
    paddingTop: 40,
    paddingBottom: 28,
  },
  avatarRing: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: GlassTheme.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
    backgroundColor: "rgba(52,199,89,0.12)",
  },
  avatarInner: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarRingPremium: {
    borderWidth: 3,
    borderColor: "#D4AF37",
    backgroundColor: "rgba(212,175,55,0.12)",
  },
  avatarText: {
    color: GlassTheme.textMain,
    fontSize: 28,
    fontWeight: "700",
  },
  guestCreateBtn: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: GlassTheme.primary,
  },
  guestCreateText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
  },
  emailText: {
    fontSize: 16,
    fontWeight: "700",
    color: GlassTheme.neonPlatinum,
    letterSpacing: 1.5,
  },
  badgeWrap: {
    marginTop: 10,
  },

  /* ── Premium ── */
  premiumCard: {
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 0.5,
    borderColor: "rgba(0,0,0,0.06)",
    padding: 14,
    marginTop: 4,
  },
  upgradeButton: {
    borderRadius: 16,
    overflow: "hidden",
    ...GlassTheme.cardShadow,
  },
  upgradeGradient: {
    paddingVertical: 15,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  upgradeText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },

  /* ── Inset Grouped Section ── */
  sectionHeader: {
    paddingHorizontal: 4,
    paddingTop: 24,
    paddingBottom: 8,
  },
  sectionHeaderText: {
    fontSize: 13,
    fontWeight: "600",
    color: GlassTheme.textMuted,
    letterSpacing: 0.5,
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
    marginLeft: 52,
  },

  /* ── Row Items ── */
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    paddingHorizontal: 16,
    gap: 14,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    color: GlassTheme.textMain,
  },
  rowValue: {
    fontSize: 14,
    fontWeight: "400",
    color: "#8E8E93",
  },

  /* ── Age Edit Panel ── */
  agePanel: {
    padding: 16,
    gap: 12,
    borderRadius: 16,
    marginTop: 12,
  },
  ageActions: {
    flexDirection: "row",
    gap: 10,
  },
  ageSaveBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    backgroundColor: GlassTheme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  ageSaveText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
  },
  ageCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    borderWidth: 0.5,
    borderColor: "rgba(0,0,0,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  ageCancelText: {
    fontSize: 14,
    fontWeight: "600",
    color: GlassTheme.textMuted,
  },

  /* ── Packages ── */
  packagesRow: {
    flexDirection: "row",
    gap: 12,
    paddingVertical: 4,
  },
  packageCard: {
    width: 120,
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: "rgba(0,0,0,0.06)",
    backgroundColor: "#FFFFFF",
    paddingVertical: 18,
    paddingHorizontal: 14,
    alignItems: "center",
    gap: 4,
  },
  packageCardPopular: {
    borderColor: GlassTheme.primary,
    borderWidth: 1,
  },
  packageCredits: {
    fontSize: 26,
    fontWeight: "800",
    color: GlassTheme.textMain,
    letterSpacing: 1,
  },
  packageLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: GlassTheme.textMuted,
  },
  packageDivider: {
    width: 28,
    height: 1,
    backgroundColor: "rgba(0,0,0,0.08)",
    marginVertical: 4,
  },
  packagePrice: {
    fontSize: 14,
    fontWeight: "700",
    color: GlassTheme.primary,
    letterSpacing: 0.5,
  },

  /* ── Language ── */
  langRowItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    paddingHorizontal: 16,
    gap: 14,
  },
  langInlineToggle: {
    flexDirection: "row",
    gap: 6,
  },
  langChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 0.5,
    borderColor: "rgba(0,0,0,0.08)",
    backgroundColor: "#FFFFFF",
  },
  langChipActive: {
    borderColor: GlassTheme.primary,
    backgroundColor: "rgba(52,199,89,0.12)",
  },
  langChipText: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: GlassTheme.textMuted,
  },
  langChipTextActive: {
    color: GlassTheme.primary,
  },

  /* ── Sign Out ── */
  signOutSection: {
    marginTop: 28,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 0.5,
    borderColor: "rgba(255,59,48,0.3)",
  },
  signOutRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 15,
  },
  signOutText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#FF3B30",
  },
  deleteAccountRow: {
    alignSelf: "center",
    marginTop: 18,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: "center",
  },
  deleteAccountText: {
    fontSize: 13,
    fontWeight: "500",
    color: "rgba(255,59,48,0.8)",
  },
});

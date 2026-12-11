import TypeWriterText from "@/components/TypeWriterText";
import GuestSaveBanner from "@/components/GuestSaveBanner";
import { recordPositiveAction } from "@/utils/reviewPrompt";
import GlassSkeleton from "@/components/GlassSkeleton";
import HapticButton from "@/components/HapticButton";
import { GlassTheme } from "@/constants/LiquidGlass";
import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import * as Clipboard from "expo-clipboard";
import { Image as ExpoImage } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCachedImageUris, getToken, api, ApiError, RefineAction } from "../../services/api";
import OutOfCreditsModal from "@/components/OutOfCreditsModal";
import { describeWatchOutcome, useRewardedCredits } from "@/hooks/useRewardedCredits";
import { sharePhotoWithCaption } from "@/utils/sharePhoto";
import { logAppEvent } from "@/utils/analytics";

// /uploads/ yolu sunucuda yetki istiyor; yerel dosya (file://, ph://) için başlık gerekmez
function imageSource(uri?: string | null) {
  const token = getToken();
  if (!uri) return { uri: "" };
  return uri.includes("/uploads/") && token
    ? { uri, headers: { Authorization: `Bearer ${token}` } }
    : { uri };
}
import { useTranslation } from "react-i18next";
import { useToast } from "../../context/ToastContext";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  InteractionManager,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Reanimated, {
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

interface CaptionItem {
  id?: string;
  is_favorite?: boolean;
  text?: string;
  hashtags?: string[];
  image_index?: number;
  image_url?: string;
}

interface DetailScreenData {
  captions: CaptionItem[];
  image_url: string;
  image_urls?: string[];
  credits_remaining: number;
}

function PerImageCard({
  caption,
  imageUri,
  index,
  onCopy,
  copiedIndex,
  t,
}: {
  caption: CaptionItem;
  imageUri: string;
  index: number;
  onCopy: (text: string, index: number) => void;
  copiedIndex: number | null;
  t: (key: string) => string;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const handlePressIn = useCallback(() => {
    scale.value = withSpring(0.96, { damping: 15, stiffness: 200 });
  }, [scale]);
  const handlePressOut = useCallback(() => {
    scale.value = withSpring(1, { damping: 15, stiffness: 200 });
  }, [scale]);

  return (
    <Reanimated.View
      entering={FadeInDown.delay(index * 150).springify().damping(14)}
      style={styles.perImageCard}
    >
      <Reanimated.View style={[animatedStyle, styles.cardShadow]}>
        <Pressable onPressIn={handlePressIn} onPressOut={handlePressOut}>
          <BlurView
            intensity={GlassTheme.blurIntensity}
            tint="systemThinMaterialLight"
            style={styles.cardBlur}
          >
            <View style={styles.cardInner}>
              <ExpoImage source={imageSource(imageUri)} style={styles.perImagePreview} contentFit="cover" cachePolicy="memory-disk" />
              <Text style={styles.perImageLabel}>{t("common.image")} {index + 1}</Text>
              <TypeWriterText text={caption.text ?? ''} delay={(index + 1) * 150 + 200} />
              {(caption.hashtags ?? []).length > 0 && (
                <View style={styles.hashtagRow}>
                  {(caption.hashtags ?? []).map((tag, tagIndex) => (
                    <View key={tagIndex} style={styles.hashtag}>
                      <Text style={styles.hashtagText}>{tag}</Text>
                    </View>
                  ))}
                </View>
              )}
              <HapticButton
                style={styles.perImageCopyButton}
                onPress={() => onCopy(caption.text ?? '', index)}
                activeOpacity={0.7}
              >
                <Text style={styles.copyButtonText}>
                  {copiedIndex === index ? t("common.copied") : t("common.copyLabel")}
                </Text>
              </HapticButton>
            </View>
          </BlurView>
        </Pressable>
      </Reanimated.View>
    </Reanimated.View>
  );
}

const REFINE_ACTIONS: { action: RefineAction; icon: keyof typeof Ionicons.glyphMap }[] = [
  { action: "shorter", icon: "contract-outline" },
  { action: "funnier", icon: "happy-outline" },
  { action: "rewrite", icon: "refresh-outline" },
];

function GlassCard({
  caption,
  index,
  onCopy,
  copiedIndex,
  t,
  onRefine,
  onFavorite,
  refining,
}: {
  caption: CaptionItem;
  index: number;
  onCopy: (text: string, index: number) => void;
  copiedIndex: number | null;
  t: (key: string) => string;
  onRefine?: (index: number, action: RefineAction) => void;
  onFavorite?: (index: number) => void;
  refining?: RefineAction | null;
}) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = useCallback(() => {
    scale.value = withSpring(0.96, { damping: 15, stiffness: 200 });
  }, [scale]);

  const handlePressOut = useCallback(() => {
    scale.value = withSpring(1, { damping: 15, stiffness: 200 });
  }, [scale]);

  return (
    <Reanimated.View
      entering={FadeInDown.delay(index * 150)
        .springify()
        .damping(14)}
    >
      <Reanimated.View style={[animatedStyle, styles.cardShadow]}>
        <Pressable onPressIn={handlePressIn} onPressOut={handlePressOut}>
          <BlurView
            intensity={GlassTheme.blurIntensity}
            tint="systemThinMaterialLight"
            style={styles.cardBlur}
          >
            <View style={styles.cardInner}>
              <View style={styles.cardTopRow}>
                <Text style={[styles.cardLabel, { marginBottom: 0 }]}>{t("common.alternative")} {index + 1}</Text>
                {onFavorite && caption.id && (
                  <TouchableOpacity
                    onPress={() => onFavorite(index)}
                    hitSlop={10}
                    style={styles.favBtn}
                    accessibilityRole="button"
                    accessibilityLabel={caption.is_favorite ? t("refine.unfavorite") : t("refine.favorite")}
                    accessibilityState={{ selected: !!caption.is_favorite }}
                  >
                    <Ionicons
                      name={caption.is_favorite ? "star" : "star-outline"}
                      size={22}
                      color={caption.is_favorite ? "#FFB300" : GlassTheme.textMuted}
                    />
                  </TouchableOpacity>
                )}
              </View>

              <View style={refining ? { opacity: 0.35 } : undefined}>
                <TypeWriterText key={caption.text} text={caption.text ?? ''} delay={(index + 1) * 150 + 200} />
              </View>

              {(caption.hashtags ?? []).length > 0 && (
                <View style={styles.hashtagRow}>
                  {(caption.hashtags ?? []).map((tag, tagIndex) => (
                    <View key={tagIndex} style={styles.hashtag}>
                      <Text style={styles.hashtagText}>{tag}</Text>
                    </View>
                  ))}
                </View>
              )}

              {onRefine && caption.id && (
                <View style={styles.refineRow}>
                  {REFINE_ACTIONS.map(({ action, icon }) => (
                    <TouchableOpacity
                      key={action}
                      style={styles.refineChip}
                      onPress={() => onRefine(index, action)}
                      disabled={!!refining}
                      accessibilityRole="button"
                    >
                      {refining === action ? (
                        <ActivityIndicator size="small" color={GlassTheme.primary} />
                      ) : (
                        <Ionicons name={icon} size={14} color={GlassTheme.primary} />
                      )}
                      <Text style={styles.refineChipText}>{t(`refine.${action}`)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <HapticButton
                style={styles.copyButton}
                onPress={() => onCopy(caption.text ?? '', index)}
                activeOpacity={0.7}
              >
                <Text style={styles.copyButtonText}>
                  {copiedIndex === index ? t("common.copied") : t("common.copyLabel")}
                </Text>
              </HapticButton>
            </View>
          </BlurView>
        </Pressable>
      </Reanimated.View>
    </Reanimated.View>
  );
}

export default function CaptionDetailScreen() {
  const { t } = useTranslation();
  const { id, data: dataParam } = useLocalSearchParams<{
    id: string;
    data?: string;
  }>();

  const inlineData: DetailScreenData | null = useMemo(() => {
    if (!dataParam || typeof dataParam !== "string") return null;
    try {
      return JSON.parse(dataParam) as DetailScreenData;
    } catch {
      return null;
    }
  }, [dataParam]);

  const [captions, setCaptions] = useState<CaptionItem[]>(
    (inlineData?.captions ?? []).map((item: any) =>
      typeof item === "string" ? { text: item, hashtags: [] } : item,
    ),
  );

  const isPerImage = captions.length > 0 && captions.some((c) => c.image_index !== undefined && c.image_index !== null);

  const [imageUrls, setImageUrls] = useState<string[]>(() => {
    const cached = getCachedImageUris(id);
    if (cached && cached.length > 0) return cached;
    return inlineData?.image_urls ??
      (inlineData?.image_url ? [inlineData.image_url] : []);
  });

  const [creditsRemaining, setCreditsRemaining] = useState<number | null>(
    inlineData?.credits_remaining ?? null,
  );

  const [loading, setLoading] = useState(!inlineData);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [localData, setLocalData] = useState<any[] | null>(null);
  const [isTransitionReady, setIsTransitionReady] = useState(false);

  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      setIsTransitionReady(true);
    });
    return () => task.cancel();
  }, []);

  useEffect(() => {
    InteractionManager.runAfterInteractions(() => {
      setIsReady(true);
    });
  }, []);

  // Kredi Modalı State'i
  const [showCreditModal, setShowCreditModal] = useState(false);

  const { showToast } = useToast();
  const rewarded = useRewardedCredits();
  const [refining, setRefining] = useState<{ index: number; action: RefineAction } | null>(null);
  // Paylaş/Instagram butonları kullanıcının en son etkileştiği başlığı kullanır (önceden hep ilki)
  const [activeIndex, setActiveIndex] = useState(0);

  const parseCaptionRows = (rows: any[]): CaptionItem[] => {
    return rows
      .map((row) => {
      let text = "";
      let hashtags: string[] = [];

      if (typeof row.caption_text === "string") {
        try {
          const parsed = JSON.parse(row.caption_text);
          if (Array.isArray(parsed)) {
            text = parsed.join(" ");
          } else if (typeof parsed === "string") {
            text = parsed;
          } else {
            text = row.caption_text;
          }
        } catch {
          text = row.caption_text;
        }
      } else if (row.caption_text && typeof row.caption_text === "object") {
        text = String(row.caption_text);
      }

      if (Array.isArray(row.hashtags)) {
        hashtags = row.hashtags;
      } else if (typeof row.hashtags === "string") {
        try {
          const parsed = JSON.parse(row.hashtags);
          hashtags = Array.isArray(parsed) ? parsed : [row.hashtags];
        } catch {
          hashtags = [row.hashtags];
        }
      }

      return { id: row.id, is_favorite: !!row.is_favorite, text, hashtags };
    })
    .filter((item) => item.text.trim().length > 0);
  };

  const fetchInProgressRef = useRef(false);

  // Üretimden hemen gelinen ekranda başlıkların veritabanı kimlikleri yok; favori ve
  // iyileştirme için bir kez sessizce çekip eşleştir (aynı sıra, aynı metin)
  useEffect(() => {
    if (!inlineData || !id) return;
    let cancelled = false;
    api.getCaptionByPostId(id)
      .then((rows) => {
        if (cancelled || !rows?.length) return;
        const parsed = parseCaptionRows(rows as any[]);
        setCaptions((prev) =>
          prev.map((c, i) => {
            const match = parsed.find((p) => p.text === c.text) ?? parsed[i];
            return match ? { ...c, id: match.id, is_favorite: match.is_favorite } : c;
          }),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id, inlineData]);

  useFocusEffect(
    useCallback(() => {
      if (inlineData) return;
      if (fetchInProgressRef.current) return;

      let isActive = true;

      const fetchLatestData = async (retries = 0) => {
        if (!id) {
          console.log("[Details] ID parametresi henüz gelmedi, bekleniyor...");
          return;
        }

        try {
          fetchInProgressRef.current = true;
          setIsRefreshing(true);

          const rows = await api.getCaptionByPostId(id);

          if (isActive && rows && rows.length > 0) {
            console.log("[Details Render Debug] API'den gelen raw veri (focus):", JSON.stringify(rows));
            setLocalData(rows);
            const first = rows[0];
            const imgUrl = first.image_url && first.image_url !== "base64" ? first.image_url : "";
            if (imgUrl) {
              setImageUrls((prev) => (prev.length > 0 && !prev[0].startsWith("http") ? prev : [imgUrl]));
            }
            setCaptions(parseCaptionRows(rows as any[]));
          } else if (isActive && retries < 2) {
            setTimeout(() => fetchLatestData(retries + 1), 1000);
            return;
          }
        } catch (error) {
          console.error("Veri yenileme hatası:", error);
          if (isActive && retries < 2) {
            setTimeout(() => fetchLatestData(retries + 1), 1000);
            return;
          }
        } finally {
          if (isActive) {
            fetchInProgressRef.current = false;
            setIsRefreshing(false);
            setLoading(false);
          }
        }
      };

      fetchLatestData();

      return () => {
        isActive = false;
      };
    }, [id, inlineData]),
  );

  const handleCopy = useCallback(
    async (text: string, index: number) => {
      try {
        await Clipboard.setStringAsync(text);
        setCopiedIndex(index);
        showToast(t("common.copiedDesc"), "success");
        setTimeout(() => setCopiedIndex(null), 2000);
        void recordPositiveAction("caption_copy");
      } catch {
        Alert.alert(t("home.alertError"), t("common.alertClipboardError"));
      }
    },
    [showToast],
  );

  const handleRefine = useCallback(async (index: number, action: RefineAction) => {
    const target = captions[index];
    if (!target?.id || refining) return;
    setActiveIndex(index);
    setRefining({ index, action });
    try {
      const res = await api.refineCaption(target.id, action);
      setCaptions((prev) => prev.map((c, i) => (i === index ? { ...c, text: res.caption.caption_text } : c)));
      setCreditsRemaining(res.credits_remaining);
      logAppEvent("caption_refined", { action, charged: res.charged });
      if (res.charged) {
        showToast(t("refine.chargedToast"), "info");
      } else if (res.free_refines_left === 0) {
        showToast(t("refine.lastFreeToast"), "info");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (err instanceof ApiError && err.status === 403 && /kredi|credit/i.test(msg)) {
        setShowCreditModal(true);
      } else {
        Alert.alert(t("home.alertError"), msg || t("errors.generic"));
      }
    } finally {
      setRefining(null);
    }
  }, [captions, refining, showToast, t]);

  const handleFavorite = useCallback(async (index: number) => {
    const target = captions[index];
    if (!target?.id) return;
    const next = !target.is_favorite;
    setCaptions((prev) => prev.map((c, i) => (i === index ? { ...c, is_favorite: next } : c)));
    try {
      await api.setCaptionFavorite(target.id, next);
      if (next) {
        showToast(t("refine.favoritedToast"), "success");
        void recordPositiveAction("caption_favorite");
      }
    } catch {
      setCaptions((prev) => prev.map((c, i) => (i === index ? { ...c, is_favorite: !next } : c)));
      Alert.alert(t("home.alertError"), t("errors.generic"));
    }
  }, [captions, showToast, t]);

  const handleWatchAd = async () => {
    const outcome = await rewarded.watch("refine_out_of_credits");
    const { message, type } = describeWatchOutcome(t, outcome, rewarded.rewardCredits);
    if (outcome.kind === "granted") {
      setCreditsRemaining(outcome.credits);
      setShowCreditModal(false);
    } else if (outcome.kind === "pending") {
      setShowCreditModal(false);
    }
    showToast(message, type);
  };

  useEffect(() => {
    if (showCreditModal) rewarded.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCreditModal]);

  const handleShare = useCallback(async (textToShare: string) => {
    if (!textToShare) {
      Alert.alert(t("common.error"), t("common.alertShareError"));
      return;
    }
    try {
      const result = await Share.share({ message: textToShare });
      if (result.action === Share.sharedAction) void recordPositiveAction("caption_share");
    } catch {
      Alert.alert(t("home.alertError"), t("common.alertShareError"));
    }
  }, [t]);

  const handleInstagram = useCallback(async (textToShare: string) => {
    if (!textToShare) return;
    // Önce fotoğrafı paylaşım ekranıyla aç (kullanıcı Instagram'ı seçer), başlık panoda bekler
    try {
      const shareImage = imageUrls[0] || localData?.[0]?.image_url;
      if (await sharePhotoWithCaption(shareImage, textToShare)) {
        showToast(t("refine.captionCopiedForShare"), "success");
        void recordPositiveAction("caption_share");
        logAppEvent("caption_photo_shared");
        return;
      }
    } catch (e) {
      console.warn("[Share] Fotoğraf paylaşılamadı, Instagram'a düşülüyor:", e);
    }
    await Clipboard.setStringAsync(textToShare);
    Alert.alert(
      t("common.copiedTitle"),
      t("common.copiedInstagramDesc"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.openInstagram"),
          onPress: async () => {
            try {
              const canOpen = await Linking.canOpenURL("instagram://app");
              if (canOpen) {
                await Linking.openURL("instagram://app");
              } else {
                Alert.alert(
                  t("common.alertInstagramNotFound"),
                  t("common.alertInstagramNotInstalled"),
                );
              }
            } catch {
              Alert.alert(t("home.alertError"), t("common.alertInstagramOpenError"));
            }
          },
        },
      ],
    );
  }, [t, imageUrls, localData, showToast]);

  // Kredi satın almak için RevenueCat paywall'a yönlendirme
  const goToPaywall = () => {
    setShowCreditModal(false);
    router.push("/paywall");
  };

  // Paywall'dan dönüşte güncel kredi bilgisini çek
  useFocusEffect(
    useCallback(() => {
      api.getProfile().then((data) => {
        if (data?.credits_remaining !== undefined) setCreditsRemaining(data.credits_remaining);
      }).catch(() => {});
    }, []),
  );

  console.log("[Caption] imageUrls.length:", imageUrls.length);
  console.log("[Caption] first imageUri (50 chars):", imageUrls[0]?.substring(0, 50));
  console.log("[Details Image Debug] localData:", localData);
  console.log("[Details Image Debug] inlineData?.image_urls:", inlineData?.image_urls);
  console.log("[Image Debug] Mevcut Obje:", captions?.[0] || localData);

  if (!isTransitionReady) {
    return <View style={styles.container} />;
  }

  if (!isReady) {
    return (
      <View style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <View style={styles.headerBtn} />
            <Text style={styles.headerTitle}>{t("common.details")}</Text>
            <View style={styles.headerBtn} />
          </View>
        </SafeAreaView>
        <View style={styles.content}>
          <GlassSkeleton width="100%" height={130} borderRadius={20} />
          <View style={{ height: 24 }} />
          <GlassSkeleton width={140} height={20} borderRadius={8} />
          <View style={{ height: 16 }} />
          <GlassSkeleton width="100%" height={200} borderRadius={20} />
          <View style={{ height: 16 }} />
          <GlassSkeleton width="100%" height={200} borderRadius={20} />
          <View style={{ height: 100 }} />
          <View style={{ flexDirection: "row", gap: 12 }}>
            <GlassSkeleton style={{ flex: 1 }} height={56} borderRadius={16} />
            <GlassSkeleton style={{ flex: 1 }} height={56} borderRadius={16} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.headerBtn}
          >
            <Ionicons name="arrow-back" size={24} color={GlassTheme.textMain} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t("common.details")}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            {creditsRemaining !== null && (
              <TouchableOpacity onPress={() => setShowCreditModal(true)} activeOpacity={0.7}>
                <Text style={styles.creditBadgeHeader}>
                  {`🔋${creditsRemaining}`}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={() => {}} style={styles.headerBtn}>
              <Ionicons
                name="settings-outline"
                size={24}
                color={GlassTheme.textMain}
              />
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        decelerationRate={0.99}
        bounces={true}
      >
        <GuestSaveBanner source="caption_result" />
        {!isPerImage && (
          <Reanimated.View
            entering={FadeInUp.springify().damping(14)}
            style={{ marginBottom: 24, paddingHorizontal: 20 }}
          >
            {(() => {
              const targetImageUrl = imageUrls[0] || captions?.[0]?.image_url || localData?.[0]?.image_url;

              return targetImageUrl && targetImageUrl !== "base64" ? (
                <ExpoImage
                  source={imageSource(targetImageUrl)}
                  style={{
                    width: 120,
                    height: 120,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: 'rgba(0,0,0,0.06)'
                  }}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={300}
                />
              ) : (
                <View style={{
                  width: 120,
                  height: 120,
                  borderRadius: 16,
                  backgroundColor: '#F2F2F7',
                  justifyContent: 'center',
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: 'rgba(0,0,0,0.06)'
                }}>
                  <Ionicons name="image-outline" size={32} color="#C7C7CC" />
                </View>
              );
            })()}
          </Reanimated.View>
        )}

        <Reanimated.Text
          entering={FadeInUp.springify().damping(14)}
          style={styles.sectionTitle}
        >
          {t("common.outputs")}
        </Reanimated.Text>

        {captions.length === 0 ? (
          <Reanimated.View entering={FadeInUp.delay(300).springify().damping(14)}>
            <BlurView
              intensity={GlassTheme.blurIntensity}
              tint="systemThinMaterialLight"
              style={styles.emptyCard}
            >
              <Text style={styles.emptyText}>
                {isRefreshing ? t("common.refreshing") : t("common.emptyTexts")}
              </Text>
            </BlurView>
          </Reanimated.View>
        ) : isPerImage ? (
          captions.map((caption, index) => (
            <PerImageCard
              key={index}
              caption={caption}
              imageUri={imageUrls[caption.image_index ?? index] ?? imageUrls[0]}
              index={index}
              onCopy={handleCopy}
              copiedIndex={copiedIndex}
              t={t}
            />
          ))
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cardsRow}
          >
            {captions.map((caption, index) => {
              console.log("GlassCard'a gelen veri:", JSON.stringify(caption, null, 2));
              return (
                <GlassCard
                  key={index}
                  caption={caption}
                  index={index}
                  onCopy={(text, i) => {
                    setActiveIndex(i);
                    handleCopy(text, i);
                  }}
                  copiedIndex={copiedIndex}
                  t={t}
                  onRefine={handleRefine}
                  onFavorite={handleFavorite}
                  refining={refining?.index === index ? refining.action : null}
                />
              );
            })}
          </ScrollView>
        )}

        <Reanimated.View style={styles.shareRow} entering={FadeInUp.delay(captions.length * 150 + 400).springify().damping(14)}>
          <HapticButton
            style={[styles.shareButton, styles.shareButtonHalf]}
            onPress={() => handleInstagram(captions[activeIndex]?.text ?? captions[0]?.text ?? '')}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={[...GlassTheme.gradient]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.shareGradient}
            >
              <Ionicons name="logo-instagram" size={18} color="#FFF" />
              <Text style={styles.shareButtonText}> {t("common.instagram")}</Text>
            </LinearGradient>
          </HapticButton>

          <HapticButton
            style={[styles.shareButton, styles.shareButtonHalf]}
            onPress={() => handleShare(captions[activeIndex]?.text ?? captions[0]?.text ?? '')}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={[...GlassTheme.gradient]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.shareGradient}
            >
              <Ionicons name="share-outline" size={18} color="#FFF" />
              <Text style={styles.shareButtonText}> {t("common.share")}</Text>
            </LinearGradient>
          </HapticButton>
        </Reanimated.View>
      </ScrollView>



      {/* Kredi bitti: satın al ya da reklam izleyip kredi kazan */}
      <OutOfCreditsModal
        visible={showCreditModal}
        onClose={() => setShowCreditModal(false)}
        onBuy={goToPaywall}
        onWatchAd={rewarded.available ? handleWatchAd : undefined}
        watchAdLoading={rewarded.watching}
        adRemainingToday={rewarded.remainingToday}
        adRewardCredits={rewarded.rewardCredits}
      />

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: 'transparent',
  },
  safeArea: {
    backgroundColor: 'transparent',
    zIndex: 10,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
    height: 60,
  },
  headerBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
    color: GlassTheme.textMain,
    textAlign: "center",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingTop: 18,
    paddingBottom: 48,
  },
  imageSection: {
    marginBottom: 24,
    marginTop: 8,
  },
  imageCarouselWrapper: {
    marginHorizontal: -20,
  },
  imageCarousel: {
    paddingHorizontal: 20,
    gap: 12,
  },
  imageBlurWrapper: {
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: GlassTheme.vibrantBorder,
  },
  previewImage: {
    width: 120,
    height: 120,
    borderRadius: 16,
    margin: 2,
    backgroundColor: GlassTheme.panelStrong,
  },
  creditBadge: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 10,
    color: GlassTheme.textMain,
    textAlign: "center",
    textDecorationLine: "underline",
  },
  creditBadgeHeader: {
    fontSize: 12,
    fontWeight: "700",
    color: GlassTheme.textMain,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  creditBadgePremium: {
    color: "#FBBF24",
    textShadowColor: "rgba(251,191,36,0.5)",
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 18,
    color: GlassTheme.textMain,
  },
  emptyCard: {
    borderRadius: GlassTheme.cardBorderRadius,
    padding: 32,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: GlassTheme.vibrantBorder,
    overflow: "hidden",
  },
  emptyText: {
    fontSize: 14,
    color: GlassTheme.textSub,
    textAlign: "center",
  },
  cardsRow: {
    gap: 16,
    paddingBottom: 8,
  },
  cardShadow: {
    ...GlassTheme.cardShadow,
  },
  cardBlur: {
    width: Dimensions.get("window").width * 0.85,
    borderRadius: GlassTheme.cardBorderRadius,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: GlassTheme.glassBorder,
  },
  cardInner: {
    padding: 24,
    backgroundColor: GlassTheme.cardBackground,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1.2,
    color: GlassTheme.textSub,
    marginBottom: 12,
  },
  cardText: {
    fontSize: 14,
    fontWeight: "400",
    lineHeight: 22,
    color: GlassTheme.textMain,
    marginBottom: 16,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  favBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  refineRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  refineChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: "rgba(52,199,89,0.1)",
    borderWidth: 1,
    borderColor: "rgba(52,199,89,0.25)",
  },
  refineChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1E7F3A",
  },
  hashtagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 18,
  },
  hashtag: {
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: GlassTheme.glassBg,
    borderWidth: 0.5,
    borderColor: GlassTheme.glassBorder,
  },
  hashtagText: {
    fontSize: 12,
    fontWeight: "400",
    color: GlassTheme.textMain,
  },
  copyButton: {
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: GlassTheme.vibrantBorder,
    alignItems: "center",
    backgroundColor: GlassTheme.glassBg,
    marginTop: 16,
  },
  perImageCopyButton: {
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: GlassTheme.vibrantBorder,
    alignItems: "center",
    backgroundColor: GlassTheme.glassBg,
    marginTop: 24,
  },
  copyButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: GlassTheme.textMain,
  },
  shareRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 28,
  },
  shareButton: {
    borderRadius: 16,
    overflow: "hidden",
    flex: 1,
    ...GlassTheme.cardShadow,
  },
  shareButtonHalf: {},
  shareGradient: {
    paddingVertical: 17,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  shareButtonText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  creditModalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 28,
    width: "100%",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(52, 199, 89, 0.2)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  creditIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(52, 199, 89, 0.1)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "rgba(52, 199, 89, 0.3)",
  },
  creditModalTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#1C1C1E",
    marginBottom: 12,
    textAlign: "center",
  },
  creditModalDesc: {
    fontSize: 14,
    color: "#8E8E93",
    textAlign: "center",
    marginBottom: 24,
    lineHeight: 22,
  },
  purchaseButton: {
    width: "100%",
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 16,
  },
  purchaseGradient: {
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  purchaseButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
  laterButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  laterButtonText: {
    color: "#8E8E93",
    fontSize: 14,
    fontWeight: "600",
  },
  perImageCard: {
    marginBottom: 24,
  },
  perImagePreview: {
    width: "100%",
    height: 180,
    borderRadius: 12,
    marginBottom: 12,
    backgroundColor: GlassTheme.panelStrong,
  },
  perImageLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 1.5,
    color: "#8E8E93",
    marginBottom: 12,
  },
  imageFallback: {
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F2F2F7",
  },
});

import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useFocusEffect } from "expo-router";
import {
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Swipeable } from "react-native-gesture-handler";
import AmbientGlow from "../../components/AmbientGlow";
import { ClockIcon } from "../../components/GlassIcons";
import GlassEmptyState from "../../components/GlassEmptyState";
import GlassPanel from "../../components/GlassPanel";
import { HistoryCardSkeleton } from "../../components/GlassSkeleton";
import { useToast } from "../../context/ToastContext";
import { GlassTheme } from "../../constants/LiquidGlass";
import { api, getToken } from "../../services/api";
import { router } from "expo-router";
import { recordPositiveAction } from "@/utils/reviewPrompt";

interface HistoryItem {
  id: string;
  caption_text: string;
  hashtags: string[];
  created_at: string;
  post_id: string;
  is_favorite?: boolean;
}

export default function HistoryScreen() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [data, setData] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "favorites">("all");
  const visible = filter === "favorites" ? data.filter((c) => c.is_favorite) : data;
  const swipeRefs = useRef<Record<string, Swipeable | null>>({});

  useFocusEffect(
    useCallback(() => {
      fetchHistory();
    }, []),
  );

  const fetchHistory = async () => {
    setLoading(true);
    setError(null);

    if (!getToken()) {
      setError(t("history.errorSession"));
      setLoading(false);
      return;
    }

    try {
      const captions = await api.getCaptions();
      setData(captions || []);
    } catch (err: any) {
      setError(err.message || t("history.errorSession"));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = useCallback(async (item: HistoryItem) => {
    Alert.alert(t("history.deleteTitle"), t("history.deleteMessage"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: async () => {
          try {
            await api.deleteCaption(item.id);
            setData((prev) => prev.filter((c) => c.id !== item.id));
            showToast(t("history.deleted"), "success");
          } catch {
            showToast(t("common.error"), "error");
          }
        },
      },
    ]);
  }, [t, showToast]);

  const toggleFavorite = useCallback(async (item: HistoryItem) => {
    const next = !item.is_favorite;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setData((prev) => prev.map((c) => (c.id === item.id ? { ...c, is_favorite: next } : c)));
    try {
      await api.setCaptionFavorite(item.id, next);
    } catch {
      setData((prev) => prev.map((c) => (c.id === item.id ? { ...c, is_favorite: !next } : c)));
      showToast(t("common.error"), "error");
    }
  }, [showToast, t]);

  const handleCopy = useCallback(async (item: HistoryItem) => {
    await Clipboard.setStringAsync(item.caption_text);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1800);
    void recordPositiveAction("history_copy");
  }, []);

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, "0");
    const minutes = String(d.getMinutes()).padStart(2, "0");
    return `${day}.${month}.${year} ${hours}:${minutes}`;
  };

  const renderRightActions = useCallback(
    (item: HistoryItem) => {
      const close = () => swipeRefs.current[item.id]?.close();

      return (
        <View style={styles.swipeActions}>
          <TouchableOpacity
            style={styles.swipeBtn}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              handleCopy(item);
              close();
            }}
          >
            <Ionicons name="copy-outline" size={22} color="#34C759" />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.swipeBtn, styles.swipeBtnDanger]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
              close();
              handleDelete(item);
            }}
          >
            <Ionicons name="trash-outline" size={22} color="#FF3B30" />
          </TouchableOpacity>
        </View>
      );
    },
    [handleCopy, handleDelete],
  );

  const renderItem = ({ item }: { item: HistoryItem }) => {
    const showCopied = copiedId === item.id;

    return (
      <Swipeable
        ref={(ref) => { swipeRefs.current[item.id] = ref; }}
        renderRightActions={() => renderRightActions(item)}
        overshootRight={false}
      >
        <TouchableOpacity activeOpacity={0.7} onPress={() => handleCopy(item)}>
          <GlassPanel style={styles.card}>
            <Text style={styles.captionText}>{item.caption_text}</Text>

            <View style={styles.chipsRow}>
              {(item.hashtags || []).map((tag, i) => (
                <View key={`${item.id}-tag-${i}`} style={styles.chip}>
                  <Text style={styles.chipText}>{tag}</Text>
                </View>
              ))}
            </View>

            <View style={styles.cardFooter}>
              <Text style={styles.dateText}>{formatDate(item.created_at)}</Text>
              {showCopied && <Text style={styles.copiedText}>{t("history.copied")}</Text>}
              <TouchableOpacity
                onPress={() => toggleFavorite(item)}
                hitSlop={10}
                style={styles.favBtn}
                accessibilityRole="button"
                accessibilityLabel={item.is_favorite ? t("refine.unfavorite") : t("refine.favorite")}
                accessibilityState={{ selected: !!item.is_favorite }}
              >
                <Ionicons
                  name={item.is_favorite ? "star" : "star-outline"}
                  size={20}
                  color={item.is_favorite ? "#FFB300" : GlassTheme.textMuted}
                />
              </TouchableOpacity>
            </View>
          </GlassPanel>
        </TouchableOpacity>
      </Swipeable>
    );
  };

  return (
    <View style={styles.container}>
      <AmbientGlow />

      <View style={styles.header}>
        <View style={styles.headerRow}>
          <ClockIcon size={22} />
          <Text style={styles.title}>{t("history.title")}</Text>
        </View>
        <Text style={styles.subtitle}>
          {t("history.subtitle")}
        </Text>
        {data.length > 0 && (
          <View style={styles.filterRow} accessibilityRole="tablist">
            {(["all", "favorites"] as const).map((f) => (
              <TouchableOpacity
                key={f}
                onPress={() => setFilter(f)}
                style={[styles.filterChip, filter === f && styles.filterChipActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: filter === f }}
              >
                {f === "favorites" && (
                  <Ionicons name="star" size={13} color={filter === f ? "#1E7F3A" : GlassTheme.textMuted} />
                )}
                <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
                  {t(f === "all" ? "history.filterAll" : "history.filterFavorites")}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {loading && (
        <ScrollView
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {Array.from({ length: 5 }).map((_, i) => (
            <HistoryCardSkeleton key={i} />
          ))}
        </ScrollView>
      )}

      {error && (
        <GlassPanel style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
        </GlassPanel>
      )}

      {!loading && !error && data.length === 0 && (
        <GlassEmptyState
          iconName="document-text-outline"
          title={t("history.emptyTitle")}
          description={t("history.emptyDescription")}
          buttonText={t("history.emptyAction")}
          onPress={() => router.push("/")}
        />
      )}

      {!loading && data.length > 0 && filter === "favorites" && visible.length === 0 && (
        <Text style={styles.emptyFavorites}>{t("history.emptyFavorites")}</Text>
      )}

      {!loading && data.length > 0 && (
        <FlatList
          data={visible}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
    padding: 20,
    paddingTop: 100,
  },
  header: {
    marginBottom: 24,
    gap: 8,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: GlassTheme.textMain,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: GlassTheme.textMuted,
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
  },
  filterChipActive: {
    backgroundColor: "rgba(52,199,89,0.12)",
    borderColor: GlassTheme.primary,
  },
  filterText: {
    fontSize: 14,
    fontWeight: "600",
    color: GlassTheme.textMuted,
  },
  filterTextActive: {
    color: "#1E7F3A",
  },
  favBtn: {
    marginLeft: "auto",
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyFavorites: {
    fontSize: 14,
    lineHeight: 20,
    color: GlassTheme.textMuted,
    textAlign: "center",
    marginTop: 24,
  },
  errorCard: {
    borderRadius: GlassTheme.radiusLg,
    padding: 20,
    alignItems: "center",
  },
  errorText: {
    fontSize: 14,
    fontWeight: "500",
    color: GlassTheme.dangerText,
    textAlign: "center",
  },
  listContent: {
    paddingBottom: 140,
    gap: 14,
  },
  card: {
    borderRadius: GlassTheme.radiusMd,
    padding: 16,
    gap: 12,
  },
  captionText: {
    fontSize: 14,
    fontWeight: "500",
    color: GlassTheme.textMain,
    lineHeight: 21,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    backgroundColor: GlassTheme.panelStrong,
    borderRadius: GlassTheme.radiusPill,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: GlassTheme.border,
  },
  chipText: {
    fontSize: 11,
    fontWeight: "600",
    color: GlassTheme.textMuted,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dateText: {
    fontSize: 11,
    fontWeight: "500",
    color: GlassTheme.textMuted,
  },
  copiedText: {
    fontSize: 11,
    fontWeight: "700",
    color: GlassTheme.primary,
  },
  swipeActions: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  swipeBtn: {
    width: 72,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(52, 199, 89, 0.12)",
    borderWidth: 0.5,
    borderColor: "#34C759",
    borderTopLeftRadius: GlassTheme.radiusMd,
    borderBottomLeftRadius: GlassTheme.radiusMd,
  },
  swipeBtnDanger: {
    backgroundColor: "rgba(255, 59, 48, 0.08)",
    borderColor: "#FF3B30",
    borderTopRightRadius: GlassTheme.radiusMd,
    borderBottomRightRadius: GlassTheme.radiusMd,
  },
});

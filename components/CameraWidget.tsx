import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import HapticButton from "../components/HapticButton";
import { GlassTheme } from "../constants/LiquidGlass";

interface CameraWidgetProps {
  selectedImages: string[];
  onImagesChange: (uris: string[]) => void;
}

export default function CameraWidget({
  selectedImages = [],
  onImagesChange,
}: CameraWidgetProps) {
  const { t } = useTranslation();

  const pickFromGallery = async () => {
    try {
      // Android sistem fotoğraf seçicisi izin gerektirmez; medya izinleri app.json'da engelli
      if (Platform.OS !== "android") {
        const permission =
          await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert(t("home.alertPermissionTitle"), t("home.alertPermissionGallery"));
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: false,
        allowsMultipleSelection: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const newUris = result.assets.map((asset) => asset.uri);
        onImagesChange([...selectedImages, ...newUris]);
      }
    } catch (error) {
      console.log("Galeri açılırken hata:", error);
    }
  };

  const takePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(t("home.alertPermissionTitle"), t("home.alertPermissionCamera"));
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        onImagesChange([...selectedImages, result.assets[0].uri]);
      }
    } catch (error) {
      console.log("Kamera açılırken hata:", error);
    }
  };

  const removePhoto = (indexToRemove: number) => {
    const newImages = selectedImages.filter(
      (_, index) => index !== indexToRemove,
    );
    onImagesChange(newImages);
  };

  return (
    <View style={styles.container}>
      <View style={styles.imageBlur}>
        {selectedImages.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.carouselContainer}
          >
            {selectedImages.map((uri, index) => (
              <View key={`${uri}-${index}`} style={styles.imageWrapper}>
                <Image source={{ uri }} style={styles.image} />
                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() => removePhoto(index)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="close" size={16} color="#fff" />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <Ionicons name="image-outline" size={28} color={GlassTheme.primary} />
            </View>
            <Text style={styles.emptyTitle}>{t("home.pickPhotoTitle")}</Text>
            <Text style={styles.emptyText}>
              {t("home.uploadPlaceholder")}
            </Text>
          </View>
        )}

        <View style={styles.buttonRow}>
          <ActionButton
            label={t("home.gallery")}
            icon="images-outline"
            onPress={pickFromGallery}
            primary
          />
          <ActionButton
            label={t("home.camera")}
            icon="camera-outline"
            onPress={takePhoto}
          />
        </View>
      </View>
    </View>
  );
}

function ActionButton({
  label,
  icon,
  onPress,
  primary,
}: {
  label: string;
  icon: string;
  onPress: () => void;
  primary?: boolean;
}) {
  const color = primary ? "#FFFFFF" : GlassTheme.textMain;
  return (
    <HapticButton
      style={[styles.actionButton, primary && styles.actionButtonPrimary]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Ionicons name={icon as any} size={18} color={color} />
      <Text style={[styles.actionLabel, { color }]}>
        {label}
      </Text>
    </HapticButton>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    alignItems: "center",
  },
  imageBlur: {
    width: "100%",
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: "rgba(0,0,0,0.08)",
    overflow: "hidden",
    alignItems: "center",
    paddingTop: 16,
    paddingBottom: 8,
    paddingHorizontal: 8,
    backgroundColor: "#FFFFFF",
    ...GlassTheme.cardShadow,
  },
  carouselContainer: {
    gap: 12,
    paddingHorizontal: 4,
    paddingBottom: 8,
  },
  imageWrapper: {
    position: "relative",
  },
  image: {
    width: 220,
    height: 220,
    borderRadius: GlassTheme.radiusLg,
    backgroundColor: GlassTheme.panelStrong,
  },
  removeButton: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.6)",
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
  },
  emptyState: {
    width: "100%",
    paddingVertical: 18,
    paddingHorizontal: 12,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "rgba(52,199,89,0.55)",
    borderRadius: GlassTheme.radiusMd,
    backgroundColor: "rgba(52,199,89,0.04)",
    gap: 6,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: "rgba(52,199,89,0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  emptyTitle: {
    color: GlassTheme.textMain,
    fontSize: 17,
    fontWeight: "700",
  },
  emptyText: {
    color: GlassTheme.textMuted,
    textAlign: "center",
    fontSize: 13,
    lineHeight: 18,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
    marginBottom: 8,
    alignSelf: "stretch",
    paddingHorizontal: 4,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
    backgroundColor: "#F2F2F7",
  },
  actionButtonPrimary: {
    backgroundColor: GlassTheme.primary,
    borderColor: GlassTheme.primary,
  },
  actionLabel: {
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: 0.5,
  },
});

import * as Clipboard from "expo-clipboard";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { getToken } from "@/services/api";

/**
 * Fotoğrafı sistemin paylaşım ekranıyla paylaşır (kullanıcı Instagram'ı seçer),
 * başlığı da önceden panoya kopyalar. Instagram, paylaşım ekranından gelen metni
 * almadığı için başlık yapıştırılmak üzere panoda bekler.
 *
 * Dönen değer: true = paylaşım ekranı açıldı; false = fotoğraf paylaşılamadı
 * (çağıran eski "Instagram'ı aç" akışına düşebilir).
 */
export async function sharePhotoWithCaption(imageUri: string | undefined | null, caption: string): Promise<boolean> {
  if (caption) await Clipboard.setStringAsync(caption);
  if (!imageUri || imageUri === "base64") return false;
  if (!(await Sharing.isAvailableAsync())) return false;

  let localUri = imageUri;
  if (/^https?:\/\//.test(imageUri)) {
    const token = getToken();
    const headers = imageUri.includes("/uploads/") && token ? { Authorization: `Bearer ${token}` } : undefined;
    const target = `${FileSystem.cacheDirectory}capshion-share-${Date.now()}.jpg`;
    const res = await FileSystem.downloadAsync(imageUri, target, headers ? { headers } : undefined);
    if (res.status !== 200) return false;
    localUri = res.uri;
  } else if (!imageUri.startsWith("file://")) {
    // ph:// gibi doğrudan paylaşılamayan adresler
    return false;
  }

  await Sharing.shareAsync(localUri, { mimeType: "image/jpeg", UTI: "public.jpeg" });
  return true;
}

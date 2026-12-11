import i18next from "i18next";

/**
 * Dile duyarlı büyük harf. React Native'in `textTransform: "uppercase"` stili Türkçe
 * kuralları uygulamıyor ("fikri" → "FIKRI" oluyor, doğrusu "FİKRİ"). Büyük harfle
 * gösterilecek metinleri bununla çevir ve stilde textTransform kullanma.
 */
export function upper(text: string | null | undefined): string {
  if (!text) return "";
  const lang = i18next.language || "";
  if (lang.startsWith("tr") || lang.startsWith("az")) {
    return text.replace(/i/g, "İ").replace(/ı/g, "I").toUpperCase();
  }
  return text.toUpperCase();
}

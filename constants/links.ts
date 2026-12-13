import { Platform } from "react-native";

export const PRIVACY_URL = "https://furkancelik1.github.io/capshion-policy/";
export const TERMS_URL = "https://furkancelik1.github.io/capshion-policy/terms.html";

const IOS_APP_ID = "6832606474";
const ANDROID_PACKAGE = "com.furkan.capshion";

/** Mağazada uygulamanın yorum yazma sayfası */
export const STORE_REVIEW_URL = Platform.select({
  ios: `itms-apps://apps.apple.com/app/id${IOS_APP_ID}?action=write-review`,
  android: `market://details?id=${ANDROID_PACKAGE}`,
  default: `https://apps.apple.com/app/id${IOS_APP_ID}`,
});

/** Davet mesajında paylaşılan herkese açık mağaza sayfası (paylaşanın platformuna göre) */
export const STORE_PAGE_URL = Platform.select({
  android: `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`,
  default: `https://apps.apple.com/app/id${IOS_APP_ID}`,
});

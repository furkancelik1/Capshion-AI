import AsyncStorage from "@react-native-async-storage/async-storage";
import * as expoLocalization from "expo-localization";
import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import es from "./es.json";
import fr from "./fr.json";
import pt from "./pt.json";
import ru from "./ru.json";
import tr from "./tr.json";

const resources = {
  en: { translation: en },
  tr: { translation: tr },
  es: { translation: es },
  pt: { translation: pt },
  fr: { translation: fr },
  ru: { translation: ru },
} as const;

/** Uygulamanın desteklediği diller (Ayarlar'daki sırayla). */
export const SUPPORTED_LANGUAGES = ["tr", "en", "es", "pt", "fr", "ru"] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];
const isSupported = (l: string): l is AppLanguage => (SUPPORTED_LANGUAGES as readonly string[]).includes(l);

const locales = expoLocalization.getLocales();
const systemLang = locales?.[0]?.languageCode ?? "";
const detected = isSupported(systemLang) ? systemLang : "en";

const initPromise = i18next.use(initReactI18next).init({
  resources,
  lng: detected,
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
  compatibilityJSON: "v4",
  react: {
    useSuspense: false,
  },
});

// Kullanıcının Ayarlar'dan seçtiği dil kalıcı olsun (yoksa her açılışta telefon diline dönüyordu)
export const LANGUAGE_STORAGE_KEY = "capshion_language";

initPromise
  .then(async () => {
    const saved = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && saved !== i18next.language && isSupported(saved)) {
      await i18next.changeLanguage(saved);
    }
  })
  .catch(() => {});

i18next.on("languageChanged", (lng) => {
  AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, lng).catch(() => {});
});

export { initPromise };
export default i18next;

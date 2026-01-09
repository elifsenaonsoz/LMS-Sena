import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import tr from "./locales/tr.json";
import de from "./locales/de.json";

const saved = typeof localStorage !== "undefined" ? localStorage.getItem("lang") : null;

const resources = {
  en: { translation: en },
  tr: { translation: tr },
  de: { translation: de },
};

i18n.use(initReactI18next).init({
  resources,
  lng: saved || "tr",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export default i18n;

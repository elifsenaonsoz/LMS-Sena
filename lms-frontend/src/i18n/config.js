import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const resources = {
    en: {
        translation: {
            "Welcome": "Welcome to LMS",
            "Dashboard": "Dashboard",
            "Courses": "Courses",
            "Users": "Users",
            "Settings": "Settings",
            "Logout": "Logout",
            "Theme": "Theme",
            "Language": "Language",
            "Loading": "Loading...",
            "Admin": "Admin",
            "Instructor": "Instructor",
            "Student": "Student"
        }
    },
    tr: {
        translation: {
            "Welcome": "LMS'e Hoşgeldiniz",
            "Dashboard": "Panel",
            "Courses": "Dersler",
            "Users": "Kullanıcılar",
            "Settings": "Ayarlar",
            "Logout": "Çıkış",
            "Theme": "Tema",
            "Language": "Dil",
            "Loading": "Yükleniyor...",
            "Admin": "Yönetici",
            "Instructor": "Eğitmen",
            "Student": "Öğrenci"
        }
    }
};

i18n
    .use(initReactI18next)
    .init({
        resources,
        lng: "en", // default language
        fallbackLng: "en",
        interpolation: {
            escapeValue: false
        }
    });

export default i18n;

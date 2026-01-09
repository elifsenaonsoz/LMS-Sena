import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Language = 'en' | 'tr' | 'de';

const translations = {
    en: {
        welcome: 'Welcome',
        login: 'Login',
        settings: 'Settings',
        theme: 'Theme',
        language: 'Language',
        biometrics: 'Biometric Login',
        notifications: 'Notifications',
        logout: 'Logout'
    },
    tr: {
        welcome: 'Hoşgeldiniz',
        login: 'Giriş',
        settings: 'Ayarlar',
        theme: 'Tema',
        language: 'Dil',
        biometrics: 'Biyometrik Giriş',
        notifications: 'Bildirimler',
        logout: 'Çıkış'
    },
    de: {
        welcome: 'Willkommen',
        login: 'Anmeldung',
        settings: 'Einstellungen',
        theme: 'Thema',
        language: 'Sprache',
        biometrics: 'Biometrischer Login',
        notifications: 'Benachrichtigungen',
        logout: 'Abmelden'
    }
};

interface LanguageContextType {
    language: Language;
    setLanguage: (lang: Language) => void;
    t: (key: keyof typeof translations['en']) => string;
}

const LanguageContext = createContext<LanguageContextType>({
    language: 'en',
    setLanguage: () => { },
    t: (key) => key,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
    const [language, setLanguageState] = useState<Language>('en');

    useEffect(() => {
        AsyncStorage.getItem('app_language').then(lang => {
            if (lang) setLanguageState(lang as Language);
        });
    }, []);

    const setLanguage = async (lang: Language) => {
        setLanguageState(lang);
        await AsyncStorage.setItem('app_language', lang);
    };

    const t = (key: string) => {
        return translations[language][key] || key;
    };

    return (
        <LanguageContext.Provider value={{ language, setLanguage, t }}>
            {children}
        </LanguageContext.Provider>
    );
}

export const useLanguage = () => useContext(LanguageContext);

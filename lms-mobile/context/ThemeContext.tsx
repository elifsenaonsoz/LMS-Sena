import React, { createContext, useContext, useState, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Theme = 'light' | 'dark' | 'system';

interface ThemeContextType {
    theme: Theme;
    activeTheme: 'light' | 'dark';
    setTheme: (theme: Theme) => void;
    colors: any;
}

const lightColors = {
    background: '#f5f5f5',
    card: '#ffffff',
    text: '#1a1a2e',
    textSub: '#6b7280',
    primary: '#4361ee',
    border: '#e0e0e0'
};

const darkColors = {
    background: '#1a1a2e',
    card: '#16213e',
    text: '#ffffff',
    textSub: '#a0a0a0',
    primary: '#4361ee',
    border: '#333'
};

const ThemeContext = createContext<ThemeContextType>({
    theme: 'system',
    activeTheme: 'light',
    setTheme: () => { },
    colors: lightColors
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const systemScheme = useColorScheme();
    const [theme, setThemeState] = useState<Theme>('system');

    useEffect(() => {
        AsyncStorage.getItem('app_theme').then(t => {
            if (t) setThemeState(t as Theme);
        });
    }, []);

    const setTheme = async (t: Theme) => {
        setThemeState(t);
        await AsyncStorage.setItem('app_theme', t);
    };

    const activeTheme = theme === 'system' ? (systemScheme || 'light') : theme;
    const colors = activeTheme === 'dark' ? darkColors : lightColors;

    return (
        <ThemeContext.Provider value={{ theme, activeTheme, setTheme, colors }}>
            {children}
        </ThemeContext.Provider>
    );
}

export const useTheme = () => useContext(ThemeContext);

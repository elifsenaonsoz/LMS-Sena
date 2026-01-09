import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, Alert, ScrollView } from 'react-native';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { notificationService } from '../services/NotificationService';

export default function SettingsScreen({ onBack }: { onBack: () => void }) {
    const { language, setLanguage, t } = useLanguage();
    const { theme, setTheme, colors, activeTheme } = useTheme();

    const styles = getStyles(colors);

    const testNotification = () => {
        notificationService.sendLocalNotification(t('notifications'), "This is a test notification!");
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={onBack}><Text style={styles.back}>← Back</Text></TouchableOpacity>
                <Text style={styles.title}>{t('settings')}</Text>
                <View style={{ width: 50 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                <Text style={styles.sectionTitle}>{t('language')}</Text>
                <View style={styles.row}>
                    <TouchableOpacity onPress={() => setLanguage('en')} style={[styles.option, language === 'en' && styles.activeOption]}>
                        <Text style={styles.optionText}>English</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setLanguage('tr')} style={[styles.option, language === 'tr' && styles.activeOption]}>
                        <Text style={styles.optionText}>Türkçe</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setLanguage('de')} style={[styles.option, language === 'de' && styles.activeOption]}>
                        <Text style={styles.optionText}>Deutsch</Text>
                    </TouchableOpacity>
                </View>

                <Text style={styles.sectionTitle}>{t('theme')}</Text>
                <View style={styles.row}>
                    <TouchableOpacity onPress={() => setTheme('light')} style={[styles.option, theme === 'light' && styles.activeOption]}>
                        <Text style={styles.optionText}>Light</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setTheme('dark')} style={[styles.option, theme === 'dark' && styles.activeOption]}>
                        <Text style={styles.optionText}>Dark</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setTheme('system')} style={[styles.option, theme === 'system' && styles.activeOption]}>
                        <Text style={styles.optionText}>System</Text>
                    </TouchableOpacity>
                </View>

                <Text style={styles.sectionTitle}>{t('notifications')}</Text>
                <TouchableOpacity style={styles.button} onPress={testNotification}>
                    <Text style={styles.buttonText}>Test Push Notification</Text>
                </TouchableOpacity>

                <View style={{ marginTop: 30 }}>
                    <Text style={{ textAlign: 'center', color: colors.textSub }}>App Version: 1.0.0 (Phase J)</Text>
                    <Text style={{ textAlign: 'center', color: colors.textSub }}>Active Theme: {activeTheme.toUpperCase()}</Text>
                </View>
            </ScrollView>
        </View>
    );
}

const getStyles = (colors: any) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, paddingTop: 50 },
    header: { flexDirection: 'row', justifyContent: 'space-between', padding: 20, alignItems: 'center' },
    title: { fontSize: 24, fontWeight: 'bold', color: colors.text },
    back: { fontSize: 18, color: colors.primary },
    content: { padding: 20 },
    sectionTitle: { fontSize: 18, fontWeight: '600', color: colors.text, marginTop: 20, marginBottom: 10 },
    row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
    option: { flex: 1, padding: 15, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center', backgroundColor: colors.card },
    activeOption: { borderColor: colors.primary, backgroundColor: colors.primary + '20' }, // 20% opacity primary
    optionText: { color: colors.text },
    button: { backgroundColor: colors.primary, padding: 15, borderRadius: 10, alignItems: 'center', marginTop: 10 },
    buttonText: { color: '#fff', fontWeight: 'bold' }
});

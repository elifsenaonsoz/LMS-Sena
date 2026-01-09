import React, { useEffect, useState, useContext } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';

export default function CourseModulesScreen({ courseId, onBack, onSelectItem }) {
    const [modules, setModules] = useState([]);
    const [loading, setLoading] = useState(true);
    const { t } = useLanguage();
    const { colors } = useTheme();

    // Ideally this should use a shared api helper or context
    // Copied helper for now as App.tsx is monolithic
    const api = async (path) => {
        const token = await AsyncStorage.getItem('token');
        const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL || 'http://localhost:3000'; // Fallback
        const res = await fetch(`${API_BASE}${path}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!res.ok) throw new Error('Failed to fetch content');
        return res.json();
    };

    useEffect(() => {
        api(`/courses/${courseId}/content`)
            .then(data => {
                setModules(data.modules || []);
            })
            .catch(err => {
                console.error(err);
                Alert.alert('Error', 'Could not load course content');
            })
            .finally(() => setLoading(false));
    }, [courseId]);

    if (loading) return <View style={styles.center}><ActivityIndicator size="large" /></View>;

    const renderItem = ({ item }) => {
        // This is a Module
        return (
            <View style={styles.moduleCard}>
                <Text style={styles.moduleTitle}>{item.title}</Text>
                {item.description ? <Text style={styles.moduleDesc}>{item.description}</Text> : null}

                <View style={styles.itemsList}>
                    {item.items.map((subItem, idx) => (
                        <TouchableOpacity
                            key={subItem.id}
                            style={styles.itemRow}
                            onPress={() => onSelectItem(subItem)}
                        >
                            <Text style={styles.itemIcon}>{getItemIcon(subItem.type)}</Text>
                            <Text style={styles.itemTitle}>{subItem.title}</Text>
                        </TouchableOpacity>
                    ))}
                    {(!item.items || item.items.length === 0) && (
                        <Text style={styles.emptyText}>No items</Text>
                    )}
                </View>
            </View>
        );
    };

    return (
        <View style={styles.container}>
            <TouchableOpacity onPress={onBack} style={styles.backBtn}>
                <Text style={styles.backText}>← Back to Course</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Course Content</Text>
            <FlatList
                data={modules}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderItem}
                contentContainerStyle={{ paddingBottom: 20 }}
            />
        </View>
    );
}

function getItemIcon(type) {
    switch (type) {
        case 'VIDEO_URL': return '🎥';
        case 'PDF_URL': return '📄';
        case 'RICH_TEXT': return '📝'; // Document
        case 'QUIZ': return '❓';
        default: return '📎';
    }
}

const styles = StyleSheet.create({
    container: { flex: 1, padding: 20, paddingTop: 50, backgroundColor: '#f5f5f5' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    backBtn: { marginBottom: 15 },
    backText: { color: '#4361ee', fontSize: 16 },
    headerTitle: { fontSize: 24, fontWeight: 'bold', marginBottom: 20, color: '#1a1a2e' },
    moduleCard: { backgroundColor: '#fff', borderRadius: 10, padding: 15, marginBottom: 15, borderWidth: 1, borderColor: '#e0e0e0' },
    moduleTitle: { fontSize: 18, fontWeight: 'bold', color: '#333' },
    moduleDesc: { fontSize: 14, color: '#666', marginBottom: 10 },
    itemsList: { marginTop: 10, borderTopWidth: 1, borderTopColor: '#eee', paddingTop: 10 },
    itemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
    itemIcon: { marginRight: 10, fontSize: 18 },
    itemTitle: { fontSize: 16, color: '#444' },
    emptyText: { fontSize: 14, color: '#999', fontStyle: 'italic', paddingVertical: 5 }
});

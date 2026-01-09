import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Dimensions } from 'react-native';
import { WebView } from 'react-native-webview';
import VideoPlayer from '../components/Course/VideoPlayer';
import PDFViewer from '../components/Course/PDFViewer';

export default function LessonDetailScreen({ item, onBack }) {

    const renderContent = () => {
        switch (item.type) {
            case 'VIDEO_URL':
                // item.content or item.url might hold the video link.
                // Backend returns `url` for external links or `content` for embedded? 
                // Controller seems to put URL in `url` field if verified.
                // Let's assume `url` is the source.
                const vidSource = item.url || item.content; // Fallback
                return <VideoPlayer source={{ uri: vidSource }} />;

            case 'PDF_URL':
                const pdfSource = item.url || item.content;
                return <PDFViewer source={{ uri: pdfSource }} />;

            case 'RICH_TEXT':
                // Render HTML
                return (
                    <WebView
                        originWhitelist={['*']}
                        source={{
                            html: `
              <html>
                <head>
                  <meta name="viewport" content="width=device-width, initial-scale=1.0">
                  <style>body { font-family: -apple-system, sans-serif; padding: 20px; font-size: 16px; line-height: 1.5; color: #333; } img { max-width: 100%; height: auto; }</style>
                </head>
                <body>${item.content}</body>
              </html>
            `}}
                        style={{ flex: 1, minHeight: 500 }}
                    />
                );

            default:
                return (
                    <View style={styles.center}>
                        <Text>Unsupported content type: {item.type}</Text>
                    </View>
                );
        }
    };

    return (
        <View style={styles.container}>
            <TouchableOpacity onPress={onBack} style={styles.backHeader}>
                <Text style={styles.backText}>← Back to Modules</Text>
            </TouchableOpacity>
            <Text style={styles.title}>{item.title}</Text>

            <View style={styles.contentArea}>
                {renderContent()}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#fff', paddingTop: 50 },
    backHeader: { paddingHorizontal: 20, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#eee' },
    backText: { color: '#4361ee', fontSize: 16 },
    title: { fontSize: 22, fontWeight: 'bold', padding: 20, paddingBottom: 10 },
    contentArea: { flex: 1, backgroundColor: '#f9f9f9' },
    center: { pading: 20, alignItems: 'center' }
});

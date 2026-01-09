import React from 'react';
import { View, StyleSheet, Text, ActivityIndicator } from 'react-native';
import { WebView } from 'react-native-webview';

interface PDFViewerProps {
    url: string;
    onError?: (error: string) => void;
}

export default function PDFViewer({ url, onError }: PDFViewerProps) {
    // Use Google Docs viewer as a fallback for pure webview or native PDF rendering
    // On iOS WebView handles PDF natively nicely.

    // For iOS, passing the PDF URL directly to WebView works perfectly.
    const isIOS = true; // Simplified for demo, use Platform.OS

    const source = isIOS ? { uri: url } : { uri: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}` };

    return (
        <View style={styles.container}>
            <WebView
                source={source}
                style={styles.webview}
                startInLoadingState={true}
                renderLoading={() => <ActivityIndicator size="large" color="#0000ff" />}
                onError={(e) => onError && onError(e.nativeEvent.description)}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
    },
    webview: {
        flex: 1,
    },
});

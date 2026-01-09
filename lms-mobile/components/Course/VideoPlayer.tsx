import React, { useRef, useState } from 'react';
import { View, StyleSheet, Button, Text } from 'react-native';
import { ResizeMode, Video } from 'expo-av';

interface VideoPlayerProps {
    sourceUrl: string;
    posterUrl?: string;
    onPlaybackStatusUpdate?: (status: any) => void;
}

export default function VideoPlayer({ sourceUrl, posterUrl, onPlaybackStatusUpdate }: VideoPlayerProps) {
    const video = useRef<Video>(null);
    const [status, setStatus] = useState<any>({});

    // Note: For HLS/DASH, Expo AV works well on iOS/Android natively.
    // Just pass the .m3u8 URL as source.

    const [error, setError] = useState<string | null>(null);

    if (error) {
        return (
            <View style={[styles.container, styles.center]}>
                <Text style={{ color: 'white' }}>Video yüklenemedi: {error}</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <Video
                ref={video}
                style={styles.video}
                source={{ uri: sourceUrl }}
                posterSource={posterUrl ? { uri: posterUrl } : undefined}
                useNativeControls
                resizeMode={ResizeMode.CONTAIN}
                isLooping={false}
                onError={(e) => setError(e || 'Unknown video error')}
                onPlaybackStatusUpdate={(s) => {
                    if (!s.isLoaded && s.error) {
                        setError(s.error);
                    } else {
                        setStatus(s);
                        if (onPlaybackStatusUpdate) onPlaybackStatusUpdate(s);
                    }
                }}
            />
            <View style={styles.controls}>
                <Button
                    title={status.isPlaying ? 'Pause' : 'Play'}
                    onPress={() =>
                        status.isPlaying ? video.current?.pauseAsync() : video.current?.playAsync()
                    }
                />
                <View style={styles.speedControls}>
                    <Button title="0.5x" onPress={() => video.current?.setRateAsync(0.5, true)} />
                    <Button title="1x" onPress={() => video.current?.setRateAsync(1.0, true)} />
                    <Button title="1.5x" onPress={() => video.current?.setRateAsync(1.5, true)} />
                    <Button title="2x" onPress={() => video.current?.setRateAsync(2.0, true)} />
                </View>
            </View>
            <Text style={styles.debugText}>Type: HLS/Native | Speed: {status.rate}x</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'center',
        backgroundColor: '#000',
    },
    video: {
        alignSelf: 'center',
        width: '100%',
        height: 300,
    },
    controls: {
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 10,
    },
    speedControls: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 5
    },
    debugText: {
        color: '#555',
        textAlign: 'center',
        fontSize: 10
    },
    center: {
        alignItems: 'center',
        padding: 20
    }
});

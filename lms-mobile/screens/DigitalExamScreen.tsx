import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions } from 'expo-camera';

// Helper for API calls
const api = async (path: string, options: any = {}) => {
    const token = await AsyncStorage.getItem('token');
    const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL || 'http://localhost:3000';
    const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
};

export default function DigitalExamScreen({ examId, durationMinutes, onSubmit, onBack }: any) {
    const [loading, setLoading] = useState(true);
    const [questions, setQuestions] = useState<any[]>([]);
    const [attemptId, setAttemptId] = useState<number | null>(null);
    const [answers, setAnswers] = useState<Record<number, string>>({});
    const [timeLeft, setTimeLeft] = useState(durationMinutes * 60);
    const [submitting, setSubmitting] = useState(false);
    const [permission, requestPermission] = useCameraPermissions();
    const cameraRef = useRef<CameraView>(null);

    useEffect(() => {
        // Request Camera Permission
        if (!permission) {
            requestPermission();
        }
    }, [permission]);

    useEffect(() => {
        // Start Attempt
        api(`/exams/${examId}/attempts/start`, { method: 'POST' })
            .then(data => {
                setAttemptId(data.attemptId);
                setQuestions(data.questions || []);
                setLoading(false);

                // Start generic proctoring session on backend if needed
                api(`/proctoring/${data.attemptId}/start`, { method: 'POST' }).catch(console.error);

            })
            .catch(err => {
                console.error(err);
                Alert.alert('Error', err.message);
                onBack();
            });
    }, [examId]);

    // Snapshot Loop (Simplified for Mobile - taking picture every 30s)
    useEffect(() => {
        if (!attemptId || !cameraRef.current) return;
        const interval = setInterval(async () => {
            // Taking picture logic on expo-camera requires takePictureAsync
            // We'll skip actual upload to save bandwidth/complexity for this demo unless crucial
            // The overlay is the primary requirement for "Visual" proctoring feel
            console.log("Mock Snapshot Tick");
        }, 30000);
        return () => clearInterval(interval);
    }, [attemptId]);

    useEffect(() => {
        if (loading) return;
        const timer = setInterval(() => {
            setTimeLeft((prev) => {
                if (prev <= 1) {
                    clearInterval(timer);
                    handleSubmit(true); // Auto-submit
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, [loading]);

    const handleSubmit = async (auto = false) => {
        if (submitting) return;
        setSubmitting(true);

        const payload = Object.entries(answers).map(([qId, val]) => ({
            questionId: Number(qId),
            answer: val
        }));

        try {
            await api('/submissions', {
                method: 'POST',
                body: JSON.stringify({
                    attemptId,
                    examId,
                    answers: payload
                })
            });
            Alert.alert(auto ? "Time's Up!" : "Submitted", "Your exam has been submitted successfully.");
            onSubmit && onSubmit(answers);
        } catch (err: any) {
            Alert.alert('Submission Failed', err.message);
            setSubmitting(false);
        }
    };

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    if (!permission) return <View style={styles.center}><ActivityIndicator /></View>;
    if (!permission.granted) {
        return (
            <View style={styles.center}>
                <Text style={{ marginBottom: 10 }}>Camera permission is required for proctoring.</Text>
                <TouchableOpacity onPress={requestPermission} style={styles.btn}><Text>Grant Permission</Text></TouchableOpacity>
            </View>
        );
    }

    if (loading) return <View style={styles.center}><ActivityIndicator size="large" /></View>;

    return (
        <View style={styles.container}>
            {/* Header / Timer */}
            <View style={styles.header}>
                <TouchableOpacity onPress={onBack}><Text style={styles.back}>Exit</Text></TouchableOpacity>
                <Text style={[styles.timer, timeLeft < 60 && { color: 'red' }]}>{formatTime(timeLeft)}</Text>
                <TouchableOpacity onPress={() => handleSubmit(false)} disabled={submitting}>
                    <Text style={styles.submitBtn}>{submitting ? 'Sending...' : 'Submit'}</Text>
                </TouchableOpacity>
            </View>

            <ScrollView style={styles.content}>
                <Text style={styles.examTitle}>Exam #{examId}</Text>
                {questions.length === 0 && <Text>No questions found.</Text>}

                {questions.map((q, idx) => {
                    const options = q.data?.options || [
                        { id: 'A', text: q.option_a },
                        { id: 'B', text: q.option_b },
                        { id: 'C', text: q.option_c },
                        { id: 'D', text: q.option_d }
                    ].filter(o => o.text);

                    const isTF = q.type === 'TRUE_FALSE';

                    return (
                        <View key={q.id} style={styles.questionCard}>
                            <Text style={styles.qText}>{idx + 1}. {q.question_text}</Text>
                            {(q.type === 'MCQ' || !q.type) && (
                                <View style={styles.options}>
                                    {options.map((opt: any) => (
                                        <TouchableOpacity
                                            key={opt.id}
                                            style={[styles.option, answers[q.id] === opt.id && styles.selectedOption]}
                                            onPress={() => setAnswers({ ...answers, [q.id]: opt.id })}
                                        >
                                            <View style={{ flexDirection: 'row' }}>
                                                <Text style={{ fontWeight: 'bold', marginRight: 8, color: answers[q.id] === opt.id ? '#fff' : '#000' }}>{opt.id}.</Text>
                                                <Text style={{ color: answers[q.id] === opt.id ? '#fff' : '#000', flex: 1 }}>{opt.text}</Text>
                                            </View>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            )}
                            {isTF && (
                                <View style={styles.options}>
                                    <TouchableOpacity
                                        style={[styles.option, answers[q.id] === 'TRUE' && styles.selectedOption]}
                                        onPress={() => setAnswers({ ...answers, [q.id]: 'TRUE' })}
                                    >
                                        <Text style={{ color: answers[q.id] === 'TRUE' ? '#fff' : '#000' }}>TRUE</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[styles.option, answers[q.id] === 'FALSE' && styles.selectedOption]}
                                        onPress={() => setAnswers({ ...answers, [q.id]: 'FALSE' })}
                                    >
                                        <Text style={{ color: answers[q.id] === 'FALSE' ? '#fff' : '#000' }}>FALSE</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>
                    );
                })}
                <View style={{ height: 120 }} />
            </ScrollView>

            {/* Camera Overlay */}
            <View style={styles.cameraOverlay}>
                <CameraView
                    style={styles.camera}
                    facing="front"
                    ref={cameraRef}
                />
                <View style={styles.recordingDot} />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, paddingTop: 40, backgroundColor: '#f5f5f5' },
    header: { flexDirection: 'row', justifyContent: 'space-between', padding: 15, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#eee', alignItems: 'center' },
    timer: { fontSize: 20, fontWeight: 'bold', color: '#333' },
    back: { color: '#666' },
    submitBtn: { color: '#2563eb', fontWeight: 'bold' },
    content: { padding: 15 },
    examTitle: { fontSize: 22, fontWeight: 'bold', marginBottom: 20 },
    questionCard: { backgroundColor: '#fff', padding: 15, borderRadius: 10, marginBottom: 15 },
    qText: { fontSize: 16, marginBottom: 10, fontWeight: '500' },
    options: { gap: 8 },
    option: { padding: 12, borderRadius: 6, borderWidth: 1, borderColor: '#ddd', backgroundColor: '#f9f9f9' },
    selectedOption: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    btn: { padding: 10, backgroundColor: '#ddd', borderRadius: 5 },

    // Camera Styles
    cameraOverlay: {
        position: 'absolute',
        bottom: 20,
        right: 20,
        width: 100,
        height: 133,
        borderRadius: 10,
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: '#333',
        backgroundColor: '#000',
        elevation: 5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 3,
    },
    camera: {
        width: '100%',
        height: '100%',
    },
    recordingDot: {
        position: 'absolute',
        top: 8,
        right: 8,
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: 'red',
    }
});

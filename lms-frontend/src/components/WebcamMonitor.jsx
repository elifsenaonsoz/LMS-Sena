import React, { useEffect, useRef, useState } from 'react';
import Webcam from 'react-webcam';
import * as faceapi from 'face-api.js';
import { useAuth } from '../context/AuthContext';

const WEBCAM_WIDTH = 240;
const WEBCAM_HEIGHT = 180;
const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models';

const WebcamMonitor = ({ attemptId, onIntegrityUpdate }) => {
    const webcamRef = useRef(null);
    const { token } = useAuth();
    const [sessionId, setSessionId] = useState(null);
    const [isRecording, setIsRecording] = useState(false);
    const [integrityScore, setIntegrityScore] = useState(100);
    const [modelsLoaded, setModelsLoaded] = useState(false);
    const [faceStatus, setFaceStatus] = useState("Initializing...");

    // Face detection counters for debouncing
    const faceLostCount = useRef(0);
    const multipleFacesCount = useRef(0);

    // 1. Load Face API Models
    useEffect(() => {
        const loadModels = async () => {
            try {
                // Using TinyFaceDetector for performance
                await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
                console.log('[Proctoring] FaceAPI models loaded');
                setModelsLoaded(true);
                setFaceStatus("Active");
            } catch (err) {
                console.error('[Proctoring] Failed to load FaceAPI models', err);
                setFaceStatus("Model Error");
            }
        };
        loadModels();
    }, []);

    // 2. Start Proctoring Session
    useEffect(() => {
        const startSession = async () => {
            try {
                const res = await fetch(`${import.meta.env.VITE_API_URL}/proctoring/${attemptId}/start`, {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${token}` },
                });
                const data = await res.json();
                if (data.attemptId) {
                    setSessionId(data.attemptId);
                    setIsRecording(true);
                    console.log('[Proctoring] Session started');
                }
            } catch (err) {
                console.error('[Proctoring] Failed to start session', err);
            }
        };
        if (attemptId && token) {
            startSession();
        }
    }, [attemptId, token]);

    // 3. Periodic Snapshots (10s)
    useEffect(() => {
        if (!isRecording) return;
        const interval = setInterval(async () => {
            if (webcamRef.current) {
                const imageSrc = webcamRef.current.getScreenshot();
                if (imageSrc) {
                    try {
                        await fetch(`${import.meta.env.VITE_API_URL}/proctoring/${attemptId}/snapshot`, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${token}`
                            },
                            body: JSON.stringify({ imageBase64: imageSrc, type: 'SNAPSHOT' }),
                        });
                    } catch (err) {
                        console.error('[Proctoring] Snapshot failed', err);
                    }
                }
            }
        }, 10000);

        return () => clearInterval(interval);
    }, [isRecording, attemptId, token]);

    // 4. Face Detection Loop (2s)
    useEffect(() => {
        if (!isRecording || !modelsLoaded) return;

        const detectFaces = async () => {
            if (webcamRef.current && webcamRef.current.video && webcamRef.current.video.readyState === 4) {
                const video = webcamRef.current.video;

                // Detect faces
                const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions());
                const faceCount = detections.length;

                // Logic: 0 faces or >1 faces
                if (faceCount === 0) {
                    faceLostCount.current += 1;
                    multipleFacesCount.current = 0;
                    setFaceStatus("No Face Detected");
                } else if (faceCount > 1) {
                    multipleFacesCount.current += 1;
                    faceLostCount.current = 0;
                    setFaceStatus("Multiple Faces!");
                } else {
                    // Normal
                    faceLostCount.current = 0;
                    multipleFacesCount.current = 0;
                    setFaceStatus("Active");
                }

                // Log Events if persistent (e.g. 3 checks * 2s = 6s)
                if (faceLostCount.current >= 3) {
                    logViolation("FACE_LOST", "CRITICAL", { duration_sec: faceLostCount.current * 2 });
                    // Reset to avoid spamming too fast, or just let it keep growing? 
                    // Let's keep it growing but only log every X checks. For now, log and partial reset.
                    faceLostCount.current = 0; // Simple reset for now
                }

                if (multipleFacesCount.current >= 3) {
                    logViolation("MULTIPLE_FACES", "CRITICAL", { count: faceCount });
                    multipleFacesCount.current = 0;
                }
            }
        };

        const interval = setInterval(detectFaces, 2000);
        return () => clearInterval(interval);
    }, [isRecording, modelsLoaded, attemptId, token]);

    // Helper to log violations
    const logViolation = async (type, severity, details) => {
        console.warn(`[Proctoring] Violation: ${type}`);
        try {
            await fetch(`${import.meta.env.VITE_API_URL}/proctoring/${attemptId}/log`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ type, severity, details }),
            });

            // Penalize score locally
            const penalty = severity === 'CRITICAL' ? 10 : 5;
            const newScore = Math.max(0, integrityScore - penalty);
            setIntegrityScore(newScore);
            if (onIntegrityUpdate) onIntegrityUpdate(newScore);

        } catch (err) {
            console.error('Log failed', err);
        }
    };

    // 5. Tab Switch Monitoring
    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.hidden) {
                logViolation("TAB_SWITCH", "WARNING", { timestamp: Date.now() });
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, [attemptId, token, integrityScore]); // Warning: integrityScore dep might cause re-bind, but OK.

    return (
        <div className="fixed bottom-4 right-4 p-2 bg-neutral-900 border border-neutral-700 rounded-lg shadow-xl z-50 flex flex-col items-center">
            <div className="relative rounded overflow-hidden mb-2">
                <Webcam
                    audio={false}
                    ref={webcamRef}
                    screenshotFormat="image/jpeg"
                    width={WEBCAM_WIDTH}
                    height={WEBCAM_HEIGHT}
                    videoConstraints={{ width: WEBCAM_WIDTH, height: WEBCAM_HEIGHT, facingMode: "user" }}
                />
                <div className="absolute top-1 right-1 flex items-center gap-1 bg-black/60 px-2 py-0.5 rounded text-[10px] text-white">
                    <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                    REC
                </div>
            </div>
            <div className="w-full flex justify-between items-center text-xs text-neutral-300">
                <span className="font-mono">Integrity:</span>
                <span className={`font-bold ${integrityScore < 70 ? 'text-red-400' : 'text-green-400'}`}>
                    {integrityScore}%
                </span>
            </div>
            <div className="w-full text-center mt-1 text-[10px] text-neutral-400">
                Status: <span className={faceStatus === 'Active' ? 'text-green-400' : 'text-red-400'}>{faceStatus}</span>
            </div>
        </div>
    );
};

export default WebcamMonitor;

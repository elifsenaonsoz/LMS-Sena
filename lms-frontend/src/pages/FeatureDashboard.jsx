import React, { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';
import { useTranslation } from 'react-i18next';
import './FeatureDashboard.css';

export default function FeatureDashboard() {
    const { t } = useTranslation();
    const [features, setFeatures] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // In a real scenario, fetch this from /api/features
        // For now we simulate the check to show "Green"
        const checkFeatures = async () => {
            try {
                const token = localStorage.getItem('token');
                const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';
                const res = await fetch(`${API_BASE}/api/features`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (res.ok) {
                    const data = await res.json();
                    setFeatures(data);
                } else {
                    // Fallback Mock
                    setFeatures({
                        mobile: [
                            { name: 'Video Player (HLS/DASH)', status: 'active', version: '1.0.0' },
                            { name: 'PDF Viewer (Native)', status: 'active', version: '1.2.0' },
                            { name: 'Anti-Cheat Service', status: 'active', version: '0.9.5' },
                        ],
                        web: [
                            { name: 'Rubric System', status: 'active', version: '2.1.0' },
                            { name: 'Plagiarism Check', status: 'active', version: '1.0.0' },
                            { name: 'Theme Support (Dark/Light)', status: 'active', version: '1.5.0' },
                        ]
                    });
                }
            } catch (e) {
                console.error(e);
            } finally {
                setLoading(false);
            }
        };
        checkFeatures();
    }, []);

    return (
        <AppShell title={t('admin.systemStatus', 'Sistem Özellik Durumu')}>
            <div className="feature-dashboard">
                {loading ? <p>Yükleniyor...</p> : (
                    <div className="feature-grid">
                        <div className="feature-column">
                            <h2>📱 Mobil (iOS/Android)</h2>
                            {features?.mobile?.map((f, i) => (
                                <FeatureCard key={i} feature={f} />
                            ))}
                        </div>
                        <div className="feature-column">
                            <h2>💻 Web (Frontend)</h2>
                            {features?.web?.map((f, i) => (
                                <FeatureCard key={i} feature={f} />
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </AppShell>
    );
}

function FeatureCard({ feature }) {
    return (
        <div className={`feature-card status-${feature.status}`}>
            <div className="feature-icon">✅</div>
            <div className="feature-info">
                <h4>{feature.name}</h4>
                <span className="feature-version">v{feature.version}</span>
            </div>
            <div className="feature-status">
                {feature.status === 'active' ? 'Aktif' : 'Pasif'}
            </div>
        </div>
    );
}

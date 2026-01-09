import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../lib/api";
import { getApiErrorMessage } from "../lib/apiError";
import { useAuth } from "../context/AuthContext";

export default function ProctoringReportPage() {
    const { attemptId } = useParams();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [report, setReport] = useState({ items: [], integrityScore: 100 });
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState("timeline"); // timeline | snapshots

    useEffect(() => {
        async function loadReport() {
            try {
                setLoading(true);
                const res = await api.get(`/proctoring/${attemptId}/list`);
                setReport(res.data);
            } catch (err) {
                setError(getApiErrorMessage(err));
            } finally {
                setLoading(false);
            }
        }
        if (attemptId) loadReport();
    }, [attemptId]);

    if (loading) return <div className="p-8 text-center text-neutral-500">Loading Report...</div>;
    if (error) return <div className="p-8 text-center text-red-500">Error: {error}</div>;

    const events = report.items || [];
    const snapshots = events.filter(e => e.snapshot);
    const criticalEvents = events.filter(e => e.severity === 'CRITICAL');
    const warningEvents = events.filter(e => e.severity === 'WARNING');

    return (
        <div className="max-w-6xl mx-auto p-6 space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-neutral-900">Proctoring Report</h1>
                    <p className="text-neutral-500">Attempt ID: {attemptId}</p>
                </div>
                <div className="flex items-center gap-4">
                    <div className="text-right">
                        <div className="text-sm text-neutral-500">Integrity Score</div>
                        <div className={`text-3xl font-bold ${report.integrityScore < 70 ? 'text-red-600' : 'text-green-600'}`}>
                            {report.integrityScore}%
                        </div>
                    </div>
                </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-lg border border-neutral-200 shadow-sm">
                    <div className="text-sm text-neutral-500">Total Events</div>
                    <div className="text-2xl font-semibold">{events.length}</div>
                </div>
                <div className="bg-white p-4 rounded-lg border border-neutral-200 shadow-sm">
                    <div className="text-sm text-neutral-500">Snapshots</div>
                    <div className="text-2xl font-semibold text-blue-600">{snapshots.length}</div>
                </div>
                <div className="bg-white p-4 rounded-lg border border-neutral-200 shadow-sm">
                    <div className="text-sm text-neutral-500">Warnings</div>
                    <div className="text-2xl font-semibold text-yellow-600">{warningEvents.length}</div>
                </div>
                <div className="bg-white p-4 rounded-lg border border-neutral-200 shadow-sm">
                    <div className="text-sm text-neutral-500">Critical</div>
                    <div className="text-2xl font-semibold text-red-600">{criticalEvents.length}</div>
                </div>
            </div>

            {/* Tabs */}
            <div className="border-b border-neutral-200">
                <nav className="-mb-px flex space-x-8">
                    <button
                        onClick={() => setActiveTab("timeline")}
                        className={`pb-4 px-1 border-b-2 font-medium text-sm ${activeTab === "timeline"
                                ? "border-blue-500 text-blue-600"
                                : "border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300"
                            }`}
                    >
                        Timeline
                    </button>
                    <button
                        onClick={() => setActiveTab("snapshots")}
                        className={`pb-4 px-1 border-b-2 font-medium text-sm ${activeTab === "snapshots"
                                ? "border-blue-500 text-blue-600"
                                : "border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300"
                            }`}
                    >
                        Snapshots Gallery
                    </button>
                </nav>
            </div>

            {/* Content */}
            <div className="bg-white rounded-lg border border-neutral-200 shadow-sm min-h-[400px]">
                {activeTab === "timeline" ? (
                    <div className="divide-y divide-neutral-100">
                        {events.length === 0 && <div className="p-8 text-center text-neutral-500">No events recorded.</div>}
                        {events.map((event) => (
                            <div key={event.id} className="p-4 flex items-start gap-4 hover:bg-neutral-50">
                                <div className={`mt-1 w-2 h-2 rounded-full flex-shrink-0 ${event.severity === 'CRITICAL' ? 'bg-red-500' :
                                        event.severity === 'WARNING' ? 'bg-yellow-500' : 'bg-blue-500'
                                    }`} />
                                <div className="flex-1">
                                    <div className="flex justify-between">
                                        <span className="font-semibold text-sm text-neutral-900">{event.type}</span>
                                        <span className="text-xs text-neutral-400">
                                            {new Date(event.timestamp).toLocaleString()}
                                        </span>
                                    </div>
                                    <p className="text-sm text-neutral-600 mt-1">
                                        Severity: <span className={`font-medium ${event.severity === 'CRITICAL' ? 'text-red-600' :
                                                event.severity === 'WARNING' ? 'text-yellow-600' : 'text-blue-600'
                                            }`}>{event.severity}</span>
                                    </p>
                                    {event.details && Object.keys(event.details).length > 0 && (
                                        <pre className="mt-2 text-xs bg-neutral-100 p-2 rounded overflow-auto">
                                            {JSON.stringify(event.details, null, 2)}
                                        </pre>
                                    )}
                                </div>
                                {event.snapshot && (
                                    <div className="w-24 h-16 bg-neutral-100 rounded overflow-hidden border border-neutral-200">
                                        <img
                                            /* Ensure URL is authorized/signed or proxy it. MinIO needs presigned typically but backend might proxy or provide public url if bucket public (unlikely for proctoring).
                                               For this MVP, assuming backend listSnapshots returns presigned or relative proxy URL?
                                               Actually current backend just returns "proctoring/id/ts.jpg".
                                               We might need a proxy endpoint to view it securely.
                                               Let's assume for now we need a way to view, maybe standard MinIO presigned URL logic in backend.
                                               Wait, listSnapshots in controller returns `items: session.events`.
                                               But the `snapshot` field is just the KEY.
                                               We need a GET /url endpoint or listSnapshots should return signed URLs.
                                               I'll assume I need to fix backend to return signed URLs later, but for UI layout I'll put a placeholder or broken image.
                                            */
                                            src={`${import.meta.env.VITE_API_URL}/proctoring/image?key=${encodeURIComponent(event.snapshot)}`}
                                            alt="Snapshot"
                                            className="w-full h-full object-cover"
                                            onError={(e) => e.target.style.display = 'none'}
                                        />
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="p-4 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                        {snapshots.length === 0 && <div className="col-span-full text-center text-neutral-500 py-8">No snapshots available.</div>}
                        {snapshots.map((event) => (
                            <div key={event.id} className="aspect-video bg-neutral-100 rounded-lg overflow-hidden border border-neutral-200 relative group">
                                <img
                                    src={`${import.meta.env.VITE_API_URL}/proctoring/image?key=${encodeURIComponent(event.snapshot)}`}
                                    alt="Snapshot"
                                    className="w-full h-full object-cover"
                                />
                                <div className="absolute inset-x-0 bottom-0 bg-black/60 text-white text-[10px] p-1 truncate">
                                    {new Date(event.timestamp).toLocaleTimeString()}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

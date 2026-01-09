import { useEffect } from "react";
import { useToast } from "./Toast.jsx";

/**
 * SessionExpiredToast
 * Listens for auth:session-expired events and shows a toast notification.
 * Should be rendered inside ToastProvider.
 */
export default function SessionExpiredToast() {
    const { addToast } = useToast();

    useEffect(() => {
        const handleSessionExpired = (e) => {
            addToast(
                e.detail?.message || "Session expired. Please login again.",
                "error",
                5000
            );
        };

        window.addEventListener("auth:session-expired", handleSessionExpired);
        return () => window.removeEventListener("auth:session-expired", handleSessionExpired);
    }, [addToast]);

    return null; // This component only handles events, no UI
}

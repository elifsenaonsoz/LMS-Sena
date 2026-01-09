import { useState, useEffect, useCallback, createContext, useContext } from "react";

const ToastContext = createContext(null);

/**
 * Toast notification system
 * Wrap your app with ToastProvider, then use useToast() to show notifications
 */

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);

    const addToast = useCallback((message, type = "success", duration = 3000) => {
        const id = Date.now() + Math.random();
        setToasts((prev) => [...prev, { id, message, type }]);

        if (duration > 0) {
            setTimeout(() => {
                setToasts((prev) => prev.filter((t) => t.id !== id));
            }, duration);
        }

        return id;
    }, []);

    const removeToast = useCallback((id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    return (
        <ToastContext.Provider value={{ addToast, removeToast }}>
            {children}
            <ToastContainer toasts={toasts} onDismiss={removeToast} />
        </ToastContext.Provider>
    );
}

export function useToast() {
    const context = useContext(ToastContext);
    if (!context) {
        // Fallback for components not wrapped in ToastProvider
        return {
            addToast: (message) => console.log("Toast:", message),
            removeToast: () => { },
            success: (message) => console.log("Success:", message),
            error: (message) => console.error("Error:", message),
            info: (message) => console.info("Info:", message),
        };
    }

    return {
        addToast: context.addToast,
        removeToast: context.removeToast,
        success: (message) => context.addToast(message, "success"),
        error: (message) => context.addToast(message, "error"),
        info: (message) => context.addToast(message, "info"),
    };
}

function ToastContainer({ toasts, onDismiss }) {
    if (toasts.length === 0) return null;

    return (
        <div className="toast-container" role="status" aria-live="polite">
            {toasts.map((toast) => (
                <div
                    key={toast.id}
                    className={`toast toast--${toast.type}`}
                    onClick={() => onDismiss(toast.id)}
                >
                    <span className="toast__icon" aria-hidden="true">
                        {toast.type === "success" && "✓"}
                        {toast.type === "error" && "✕"}
                        {toast.type === "info" && "ℹ"}
                    </span>
                    <span className="toast__message">{toast.message}</span>
                </div>
            ))}
        </div>
    );
}

export default ToastProvider;

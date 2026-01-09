import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";

// Log base URL once in dev mode for debugging
if (import.meta.env.DEV) {
  console.log("[API] Base URL:", BASE_URL);
}

const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
});

// Request interceptor: attach Bearer token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Response interceptor: auto-logout on invalid/expired token
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const errorMsg = error.response?.data?.error || "";

    // Check for invalid/expired token responses (401 or 403)
    if (
      (status === 401 || status === 403) &&
      /invalid|expired|token/i.test(errorMsg)
    ) {
      console.warn("[API] Token invalid or expired, triggering auto-logout...");
      localStorage.removeItem("token");

      // Dispatch custom event for AuthContext and toast notification
      window.dispatchEvent(
        new CustomEvent("auth:session-expired", {
          detail: { message: "Session expired. Please login again." },
        })
      );

      // Redirect to login if not already there
      if (!window.location.pathname.includes("/login")) {
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  }
);

export default api;

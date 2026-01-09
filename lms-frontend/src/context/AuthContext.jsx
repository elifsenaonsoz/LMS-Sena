import { createContext, useContext, useEffect, useMemo, useState } from "react";
import api from "../lib/api";

const AuthContext = createContext(null);

function decodeToken(rawToken) {
  if (!rawToken || typeof rawToken !== "string") return null;
  try {
    const parts = rawToken.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = atob(padded);
    const payload = JSON.parse(json);
    return {
      id: payload.id || payload.userId || payload.sub || null,
      role: payload.role || payload.roleName || null,
    };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("Failed to decode token", err);
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [user, setUser] = useState(() => decodeToken(localStorage.getItem("token")));

  // Listen for auth:session-expired events (from API interceptor)
  useEffect(() => {
    const handleSessionExpired = () => {
      console.log("[Auth] Session expired event received, clearing state");
      localStorage.removeItem("token");
      setToken(null);
      setUser(null);
    };
    window.addEventListener("auth:session-expired", handleSessionExpired);
    return () => window.removeEventListener("auth:session-expired", handleSessionExpired);
  }, []);

  useEffect(() => {
    if (token) {
      const parsed = decodeToken(token);
      setUser(parsed);
    } else {
      setUser(null);
    }
  }, [token]);

  const login = async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    const data = response?.data;
    const received =
      (data && (data.token || data.accessToken)) ||
      (typeof data === "string" ? data : null);
    const userFromResponse = data?.user || null;

    if (!received) {
      throw new Error("No token received from login response");
    }

    localStorage.setItem("token", received);
    const parsed = userFromResponse || decodeToken(received);
    setToken(received);
    setUser(parsed);
    return { token: received, user: parsed };
  };

  const logout = () => {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
  };

  const value = useMemo(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token),
      login,
      logout,
    }),
    [token, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

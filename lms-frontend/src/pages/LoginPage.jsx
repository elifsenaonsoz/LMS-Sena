import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext.jsx";
import { canAccess, normalizeRole } from "../lib/roles.js";
import { getApiErrorMessage } from "../lib/apiError.js";
import api from "../lib/api.js";
import "./LoginPage.css";

export default function LoginPage() {
  const { t, i18n } = useTranslation();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState("login"); // login | register | forgot
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("STUDENT"); // STUDENT | INSTRUCTOR
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const isDev = import.meta.env.DEV;
  const currentLang = i18n.language?.startsWith("tr") ? "tr" : "en";

  const toggleLanguage = () => {
    const newLang = currentLang === "tr" ? "en" : "tr";
    i18n.changeLanguage(newLang);
    localStorage.setItem("i18nextLng", newLang);
  };

  const redirectAfterLogin = (user) => {
    const normalized = normalizeRole(user?.role);
    const roleRedirect = canAccess(normalized, "admin")
      ? "/admin"
      : canAccess(normalized, "instructor")
        ? "/instructor"
        : canAccess(normalized, "student")
          ? "/student"
          : "/";
    const fallback = location.state?.from?.pathname || roleRedirect;
    navigate(fallback, { replace: true });
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const { user } = await login(email, password);
      redirectAfterLogin(user);
    } catch (err) {
      setError(await getApiErrorMessage(err, t("auth.invalidCredentials", "Geçersiz e-posta veya şifre")));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError(t("auth.passwordMismatch", "Şifreler eşleşmiyor"));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.post("/auth/register", { email, password, name, role });
      if (res.data?.token) {
        setSuccess(t("auth.registerSuccess", "Kayıt başarılı! Giriş yapabilirsiniz."));
        setMode("login");
      }
    } catch (err) {
      setError(await getApiErrorMessage(err, t("auth.registerFailed", "Kayıt başarısız")));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api.post("/auth/forgot", { email });
      setSuccess(t("auth.resetEmailSent", "Şifre sıfırlama bağlantısı gönderildi (demo: logs/forgot_tokens.txt)"));
    } catch (err) {
      setError(await getApiErrorMessage(err, t("auth.forgotFailed", "İşlem başarısız")));
    } finally {
      setLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post("/auth/guest");
      if (res.data?.token) {
        localStorage.setItem("token", res.data.token);
        navigate("/student", { replace: true });
      }
    } catch (err) {
      setError(t("auth.guestNotConfigured", "Misafir girişi yapılandırılmamış"));
    } finally {
      setLoading(false);
    }
  };

  // Handle OAuth Callback (Token from URL)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const token = params.get("token");
    const errorMsg = params.get("error");

    if (token) {
      // Save token and force reload to hydrate AuthContext
      localStorage.setItem("token", token);
      // Clean URL
      window.history.replaceState({}, document.title, window.location.pathname);
      // Reload to init auth
      window.location.reload();
    } else if (errorMsg) {
      setError(t("auth.oauthError", "Giriş yapılamadı: " + errorMsg));
    }
  }, [location]);

  // Real OAuth Login - Direct Redirect
  const handleOAuthLogin = (provider) => {
    // Determine backend URL
    const backend = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";
    window.location.href = `${backend}/auth/${provider.toLowerCase()}`;
  };

  const handleDevLogin = async (devEmail, devPassword) => {
    setLoading(true);
    setError(null);
    try {
      const { user } = await login(devEmail, devPassword);
      redirectAfterLogin(user);
    } catch (err) {
      setError(await getApiErrorMessage(err, "Demo login failed."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-container">
        {/* Header with Logo and Language Toggle */}
        <div className="login-header-bar">
          <div className="login-logo">
            <span className="login-logo-icon">📚</span>
            <span className="login-logo-text">LMS</span>
          </div>
          <button
            type="button"
            className="lang-toggle"
            onClick={toggleLanguage}
            title={currentLang === "tr" ? "Switch to English" : "Türkçe'ye geç"}
          >
            {currentLang === "tr" ? "🇹🇷 TR" : "🇬🇧 EN"}
          </button>
        </div>

        {/* Login Card */}
        <div className="login-card">
          {/* Mode Tabs */}
          <div className="login-tabs">
            <button
              type="button"
              className={`login-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => { setMode("login"); setError(null); setSuccess(null); }}
            >
              {t("auth.signIn", "Giriş Yap")}
            </button>
            <button
              type="button"
              className={`login-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => { setMode("register"); setError(null); setSuccess(null); }}
            >
              {t("auth.signUp", "Kayıt Ol")}
            </button>
          </div>

          {success && <div className="notice success">{success}</div>}
          {error && <div className="notice error">{error}</div>}

          {/* Login Form */}
          {mode === "login" && (
            <form onSubmit={handleLogin} className="login-form">
              <div className="form-field">
                <label className="form-label" htmlFor="email">
                  {t("auth.email", "E-posta / Kullanıcı Adı")}
                </label>
                <input
                  id="email"
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="input"
                  placeholder="ornek@email.com"
                  autoComplete="email"
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="password">
                  {t("auth.password", "Şifre")}
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="input"
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
              </div>

              <button type="submit" disabled={loading} className="btn btn-primary login-submit">
                {loading ? t("common.loading", "Yükleniyor...") : t("auth.signIn", "Giriş Yap")}
              </button>

              {/* OAuth Divider */}
              <div className="login-divider">
                <span>{t("auth.or", "veya")}</span>
              </div>

              {/* OAuth Buttons */}
              <div className="oauth-buttons">
                <button
                  type="button"
                  className="btn btn-oauth google"
                  onClick={() => handleOAuthLogin("Google")}
                >
                  <svg viewBox="0 0 24 24" width="18" height="18">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                  {t("auth.googleLogin", "Google ile Giriş")}
                </button>
              </div>

              {/* Forgot Password Link */}
              <div className="login-links">
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => { setMode("forgot"); setError(null); }}
                >
                  {t("auth.forgotPassword", "Şifremi Unuttum")}
                </button>
              </div>
            </form>
          )}

          {/* Register Form */}
          {mode === "register" && (
            <form onSubmit={handleRegister} className="login-form">
              {/* Role Selection Cards */}
              <div className="role-selection">
                <label className="form-label">{t("auth.accountType", "Hesap Türü")}</label>
                <div className="role-cards">
                  <button
                    type="button"
                    className={`role-card ${role === "STUDENT" ? "active" : ""}`}
                    onClick={() => setRole("STUDENT")}
                  >
                    <span className="role-icon">🎓</span>
                    <span className="role-name">{t("auth.student", "Öğrenci")}</span>
                    <span className="role-desc">{t("auth.studentDesc", "Derslere kayıt ol, sınavlara gir")}</span>
                  </button>
                  <button
                    type="button"
                    className={`role-card ${role === "INSTRUCTOR" ? "active" : ""}`}
                    onClick={() => setRole("INSTRUCTOR")}
                  >
                    <span className="role-icon">👨‍🏫</span>
                    <span className="role-name">{t("auth.instructor", "Eğitmen")}</span>
                    <span className="role-desc">{t("auth.instructorDesc", "Ders ve sınav oluştur")}</span>
                  </button>
                </div>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="name">
                  {t("auth.name", "Ad Soyad")}
                </label>
                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="input"
                  placeholder={t("auth.namePlaceholder", "Adınız Soyadınız")}
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="reg-email">
                  {t("auth.email", "E-posta")}
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="input"
                  placeholder="ornek@email.com"
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="reg-password">
                  {t("auth.password", "Şifre")}
                </label>
                <input
                  id="reg-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="input"
                  placeholder="••••••••"
                  minLength={6}
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="confirm-password">
                  {t("auth.confirmPassword", "Şifre Tekrar")}
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="input"
                  placeholder="••••••••"
                />
              </div>

              <button type="submit" disabled={loading} className="btn btn-primary login-submit">
                {loading ? t("common.loading", "Yükleniyor...") : t("auth.signUp", "Kayıt Ol")}
              </button>

              <div className="login-links">
                <span>{t("auth.hasAccount", "Zaten hesabınız var mı?")} </span>
                <button type="button" className="link-btn" onClick={() => setMode("login")}>
                  {t("auth.signIn", "Giriş Yap")}
                </button>
              </div>
            </form>
          )}

          {/* Forgot Password Form */}
          {mode === "forgot" && (
            <form onSubmit={handleForgotPassword} className="login-form">
              <p className="form-hint">
                {t("auth.forgotHint", "E-posta adresinizi girin, şifre sıfırlama bağlantısı göndereceğiz.")}
              </p>

              <div className="form-field">
                <label className="form-label" htmlFor="forgot-email">
                  {t("auth.email", "E-posta")}
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="input"
                  placeholder="ornek@email.com"
                />
              </div>

              <button type="submit" disabled={loading} className="btn btn-primary login-submit">
                {loading ? t("common.loading", "Yükleniyor...") : t("auth.resetPassword", "Şifreyi Sıfırla")}
              </button>

              <div className="login-links">
                <button type="button" className="link-btn" onClick={() => setMode("login")}>
                  {t("common.back", "Geri")}
                </button>
              </div>
            </form>
          )}

          {/* Guest Login */}
          <div className="guest-section">
            <button
              type="button"
              className="btn btn-ghost guest-btn"
              onClick={handleGuestLogin}
              disabled={loading}
            >
              👤 {t("auth.guestLogin", "Misafir Girişi")}
            </button>
          </div>

          {/* Dev Quick Access (only in dev mode, small) */}
          {isDev && (
            <details className="dev-access">
              <summary className="dev-access-label">🔧 Geliştirici Kısayolu</summary>
              <div className="dev-access-buttons">
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => handleDevLogin("admin_demo@example.com", "Admin123!")}>Admin</button>
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => handleDevLogin("instructor_demo@example.com", "Instructor123!")}>Eğitmen</button>
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => handleDevLogin("student_demo@example.com", "Student123!")}>Öğrenci</button>
              </div>
            </details>
          )}
        </div>

        {/* Footer */}
        <div className="login-footer">
          <span>{t("auth.secureAccess", "Güvenli erişim • Eğitmenler ve öğrenciler için")}</span>
        </div>
      </div>
    </div>
  );
}

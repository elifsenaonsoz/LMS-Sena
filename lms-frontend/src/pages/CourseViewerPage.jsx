import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import DOMPurify from "dompurify";
import api from "../lib/api";
import AppShell from "../components/AppShell.jsx";
import EmptyState from "../components/EmptyState.jsx";
import { normalizeRole, isReadOnlyRole } from "../lib/roles.js";
import { useAuth } from "../context/AuthContext.jsx";

const lockReasonCopy = {
  NOT_STARTED: "content.lock.notStarted",
  EXPIRED: "content.lock.expired",
  PASSWORD_REQUIRED: "content.lock.password",
  GROUP_RESTRICTED: "content.lock.group",
};

export default function CourseViewerPage() {
  const { courseId } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const normalizedRole = normalizeRole(user?.role);
  const isReadOnly = isReadOnlyRole(normalizedRole);
  const [course, setCourse] = useState(null);
  const [modules, setModules] = useState([]);
  const [progress, setProgress] = useState({ progressPercent: 0, completedAt: null });
  const [itemProgress, setItemProgress] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [noticeType, setNoticeType] = useState("info");
  const [unlockInputs, setUnlockInputs] = useState({});
  const [unlockingItemId, setUnlockingItemId] = useState(null);

  const loadProgress = async () => {
    if (!courseId) return;
    try {
      const res = await api.get(`/courses/${courseId}/progress`);
      setProgress(res.data?.progress || { progressPercent: 0, completedAt: null });
      setItemProgress(res.data?.items || {});
    } catch {
      // Progress is optional; keep UI usable even if this fails.
    }
  };

  const loadContent = async () => {
    if (!courseId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/courses/${courseId}/content`);
      setCourse(res.data?.course || null);
      setModules(res.data?.modules || []);
      if (res.data?.progress) {
        setProgress(res.data.progress);
      }
      await loadProgress();
    } catch (err) {
      if (err.response && err.response.status === 404) {
        setCourse(null); // Ensure course is null
        setError("COURSE_NOT_FOUND");
      } else {
        setError(err?.response?.data?.error?.message || err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContent();
  }, [courseId]);

  const handleUnlockItem = async (itemId) => {
    const password = unlockInputs[itemId] || "";
    if (!password.trim()) return;
    setUnlockingItemId(itemId);
    setNotice(null);
    try {
      await api.post(`/items/${itemId}/unlock`, { password: password.trim() });
      setUnlockInputs((prev) => ({ ...prev, [itemId]: "" }));
      setNotice(t("content.unlockSuccess"));
      setNoticeType("success");
      await loadContent();
    } catch (err) {
      setNotice(err?.response?.data?.error?.message || err.message);
      setNoticeType("error");
    } finally {
      setUnlockingItemId(null);
    }
  };

  const handleComplete = async (itemId) => {
    setNotice(null);
    try {
      const res = await api.post(`/items/${itemId}/complete`);
      setProgress(res.data?.progress || progress);
      setItemProgress((prev) => ({ ...prev, [itemId]: new Date().toISOString() }));
      setNotice(t("content.completed"));
      setNoticeType("success");
    } catch (err) {
      setNotice(err?.response?.data?.error?.message || err.message);
      setNoticeType("error");
    }
  };

  const renderContent = (item) => {
    if (item.type === "RICH_TEXT") {
      return (
        <div
          className="rich-content"
          dangerouslySetInnerHTML={{
            __html: DOMPurify.sanitize(item.content || ""),
          }}
        />
      );
    }

    if (!item.url) {
      return <div className="subtle small">{t("content.noContent")}</div>;
    }

    if (item.type === "VIDEO_URL") {
      return (
        <div className="media-frame">
          <iframe
            src={item.url}
            title={item.title}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      );
    }

    if (item.type === "PDF_URL") {
      return (
        <div className="media-frame">
          <iframe src={item.url} title={item.title} loading="lazy" />
        </div>
      );
    }

    return (
      <a className="btn btn-secondary" href={item.url} target="_blank" rel="noreferrer">
        {t("content.openLink")}
      </a>
    );
  };

  const isOffline = typeof navigator !== "undefined" && !navigator.onLine;

  if (loading) {
    return (
      <AppShell title={t("content.viewer")} subtitle={course?.title || ""}>
        <div className="subtle">{t("common.loading")}</div>
      </AppShell>
    );
  }

  if (error === "COURSE_NOT_FOUND") {
    return (
      <AppShell title={t("content.viewer")} subtitle={t("content.notFound")}>
        <EmptyState
          title={t("content.courseNotFound", "Ders Bulunamadı")}
          description={t("content.courseNotFoundDesc", "Aradığınız ders mevcut değil veya silinmiş olabilir.")}
          actionLabel={t("nav.dashboard", "Panele Dön")}
          actionLink="/dashboard"
          role={user?.role}
        />
      </AppShell>
    );
  }

  if (error && isOffline) {
    return (
      <AppShell title={t("content.viewer")} subtitle={course?.title || ""}>
        <EmptyState
          title={t("offline.title")}
          description={t("offline.description")}
          role={user?.role}
        />
      </AppShell>
    );
  }

  return (
    <AppShell title={t("content.viewer")} subtitle={course?.title || ""}>
      {error ? <div className="notice error">{error}</div> : null}
      {notice ? <div className={`notice ${noticeType}`}>{notice}</div> : null}

      <div className="panel stack-lg">
        <div className="row-between">
          <div className="pageHeader">
            <div className="h2">{course?.title || t("content.course")}</div>
            {course?.description ? (
              <div className="subtle small">{course.description}</div>
            ) : null}
          </div>
          <div className="kpi">
            <div className="small subtle">{t("content.progress")}</div>
            <div className="h2">{progress?.progressPercent ?? 0}%</div>
            {progress?.completedAt ? (
              <div className="small subtle">
                {t("content.completedAt")}: {new Date(progress.completedAt).toLocaleString()}
              </div>
            ) : null}
          </div>
        </div>

        {modules.length === 0 ? (
          <EmptyState
            title={t("empty.noData")}
            description={t("content.noModules")}
            role={user?.role}
          />
        ) : (
          <div className="stack">
            {modules.map((module) => (
              <div key={module.id} className="panel stack">
                <div className="row-between">
                  <div>
                    <div className="h2">{module.title}</div>
                    {module.description ? (
                      <div className="subtle small">{module.description}</div>
                    ) : null}
                  </div>
                  <span className="pill neutral">{t("content.items")}: {module.items?.length || 0}</span>
                </div>
                <div className="stack">
                  {(module.items || []).map((item) => {
                    const completedAt = itemProgress[item.id];
                    const lockCopyKey = lockReasonCopy[item.lockReason] || "content.lock.default";
                    return (
                      <div key={item.id} className="content-item panel stack">
                        <div className="row-between">
                          <div>
                            <div className="content-item__title">{item.title}</div>
                            <div className="subtle small">{item.type}</div>
                          </div>
                          <div className="row" style={{ flexWrap: "wrap" }}>
                            {item.locked ? (
                              <span className="status warn">{t(lockCopyKey)}</span>
                            ) : (
                              <span className="status ok">{t("content.open")}</span>
                            )}
                            {completedAt ? (
                              <span className="status ok">{t("content.completed")}</span>
                            ) : null}
                          </div>
                        </div>
                        {item.locked ? (
                          <div className="stack">
                            <div className="notice info small">{t(lockCopyKey)}</div>
                            {item.lockReason === "PASSWORD_REQUIRED" ? (
                              <div className="row" style={{ flexWrap: "wrap" }}>
                                <input
                                  className="input"
                                  type="password"
                                  placeholder={t("content.password")}
                                  value={unlockInputs[item.id] || ""}
                                  onChange={(e) =>
                                    setUnlockInputs((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }))
                                  }
                                />
                                <button
                                  className="btn btn-secondary"
                                  type="button"
                                  disabled={unlockingItemId === item.id}
                                  onClick={() => handleUnlockItem(item.id)}
                                >
                                  {unlockingItemId === item.id
                                    ? t("common.loading")
                                    : t("content.unlock")}
                                </button>
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div className="content-body stack">
                            {renderContent(item)}
                            {!isReadOnly && normalizedRole === "STUDENT" && !completedAt ? (
                              <button className="btn btn-secondary" type="button" onClick={() => handleComplete(item.id)}>
                                {t("content.markComplete")}
                              </button>
                            ) : null}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}

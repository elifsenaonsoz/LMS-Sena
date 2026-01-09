import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../lib/api";
import AppShell from "../components/AppShell.jsx";
import EmptyState from "../components/EmptyState.jsx";
import useConfirm from "../hooks/useConfirm.jsx";
import { normalizeRole, isReadOnlyRole } from "../lib/roles.js";
import { useAuth } from "../context/AuthContext.jsx";
import RichTextEditor from "../components/RichTextEditor.jsx";

const contentTypes = [
  "RICH_TEXT",
  "VIDEO_URL",
  "PDF_URL",
  "LINK_URL",
  "SCORM_URL",
  "H5P_URL",
];

const templates = [
  {
    id: "week",
    label: "Week-based",
    modules: [
      {
        title: "Week 1",
        items: [{ title: "Overview", type: "RICH_TEXT", content: "<p>Week 1 overview</p>" }],
      },
      {
        title: "Week 2",
        items: [{ title: "Lesson", type: "VIDEO_URL", url: "https://example.com" }],
      },
    ],
  },
  {
    id: "topic",
    label: "Topic-based",
    modules: [
      {
        title: "Topic A",
        items: [{ title: "Reading", type: "PDF_URL", url: "https://example.com" }],
      },
      {
        title: "Topic B",
        items: [{ title: "Quiz", type: "LINK_URL", url: "https://example.com" }],
      },
    ],
  },
];

const emptyItem = {
  title: "",
  type: "RICH_TEXT",
  content: "",
  url: "",
  accessStart: "",
  accessEnd: "",
  accessGroup: "",
  password: "",
};

const emptyModule = {
  title: "",
  description: "",
};

const toDateTimeLocal = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 16);
};

import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// Sortable Module Component
function SortableModule({ module, index, isReadOnly, moveModule, setSelectedModuleId, handleEditModule, handleDeleteModule, t, children }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: module.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} className="panel stack" {...attributes}>
      <div className="row-between">
        <div {...listeners} style={{ cursor: isReadOnly ? 'default' : 'grab' }}>
          <div className="content-item__title">☰ {module.title}</div>
          {module.description ? <div className="subtle small">{module.description}</div> : null}
        </div>
        {!isReadOnly ? (
          <div className="row">
            <button className="btn btn-ghost" type="button" onClick={() => setSelectedModuleId(module.id)}>
              {t("content.addItem")}
            </button>
            <button className="btn btn-ghost" type="button" onClick={() => handleEditModule(module)}>
              {t("common.edit")}
            </button>
            <button className="btn btn-danger" type="button" onClick={() => handleDeleteModule(module.id)}>
              {t("common.delete")}
            </button>
          </div>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export default function CourseContentBuilderPage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();
  const normalizedRole = normalizeRole(user?.role);
  const isReadOnly = isReadOnlyRole(normalizedRole);
  const { confirm, ConfirmUI } = useConfirm();

  const [course, setCourse] = useState(null);
  const [modules, setModules] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [moduleForm, setModuleForm] = useState(emptyModule);
  const [editingModuleId, setEditingModuleId] = useState(null);
  const [selectedModuleId, setSelectedModuleId] = useState(null);
  const [itemForm, setItemForm] = useState(emptyItem);
  const [editingItemId, setEditingItemId] = useState(null);
  const [selectedPrereqs, setSelectedPrereqs] = useState([]);
  const [savingPrereqs, setSavingPrereqs] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (active.id !== over.id) {
      setModules((items) => {
        const oldIndex = items.findIndex((i) => i.id === active.id);
        const newIndex = items.findIndex((i) => i.id === over.id);
        const newOrder = arrayMove(items, oldIndex, newIndex);
        handleReorder(newOrder); // Call API
        return newOrder;
      });
    }
  };

  const currentModule = useMemo(
    () => modules.find((m) => m.id === selectedModuleId) || null,
    [modules, selectedModuleId]
  );

  const loadContent = async () => {
    if (!courseId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/courses/${courseId}/content`);
      setCourse(res.data.course);
      setModules(res.data.modules || []);
      setSelectedPrereqs(res.data.course?.prerequisiteCourseIds || []);
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadCourses = async () => {
    try {
      const res = await api.get("/courses");
      setCourses(res.data || []);
    } catch {
      setCourses([]);
    }
  };

  useEffect(() => {
    loadContent();
    loadCourses();
  }, [courseId]);

  const resetModuleForm = () => {
    setModuleForm(emptyModule);
    setEditingModuleId(null);
  };

  const handleSaveModule = async () => {
    if (!moduleForm.title.trim()) return;
    setError(null);
    try {
      if (editingModuleId) {
        await api.put(`/modules/${editingModuleId}`, {
          title: moduleForm.title.trim(),
          description: moduleForm.description.trim() || null,
        });
      } else {
        await api.post(`/courses/${courseId}/modules`, {
          title: moduleForm.title.trim(),
          description: moduleForm.description.trim() || null,
        });
      }
      resetModuleForm();
      await loadContent();
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message);
    }
  };

  const handleEditModule = (module) => {
    setEditingModuleId(module.id);
    setModuleForm({
      title: module.title || "",
      description: module.description || "",
    });
  };

  const handleDeleteModule = async (moduleId) => {
    const ok = await confirm({
      title: t("content.deleteModule"),
      message: t("content.deleteModuleHint"),
      confirmText: t("common.delete"),
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/modules/${moduleId}`);
      await loadContent();
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message);
    }
  };

  const resetItemForm = () => {
    setItemForm(emptyItem);
    setEditingItemId(null);
  };

  const handleSaveItem = async () => {
    if (!selectedModuleId) return;
    setError(null);
    try {
      const payload = {
        title: itemForm.title,
        type: itemForm.type,
        content: itemForm.type === "RICH_TEXT" ? itemForm.content : "",
        url: itemForm.type === "RICH_TEXT" ? null : itemForm.url,
        accessStart: itemForm.accessStart || null,
        accessEnd: itemForm.accessEnd || null,
        accessGroup: itemForm.accessGroup || null,
        password: itemForm.password || null,
      };

      if (editingItemId) {
        await api.put(`/items/${editingItemId}`, payload);
      } else {
        await api.post(`/modules/${selectedModuleId}/items`, payload);
      }
      resetItemForm();
      await loadContent();
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message);
    }
  };

  const handleEditItem = (moduleId, item) => {
    setSelectedModuleId(moduleId);
    setEditingItemId(item.id);
    setItemForm({
      title: item.title || "",
      type: item.type || "RICH_TEXT",
      content: item.content || "",
      url: item.url || "",
      accessStart: toDateTimeLocal(item.accessStart),
      accessEnd: toDateTimeLocal(item.accessEnd),
      accessGroup: item.accessGroup || "",
      password: "",
    });
  };

  const handleDeleteItem = async (itemId) => {
    const ok = await confirm({
      title: t("content.deleteItem"),
      message: t("content.deleteItemHint"),
      confirmText: t("common.delete"),
      danger: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/items/${itemId}`);
      await loadContent();
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message);
    }
  };

  const handleReorder = async (updatedModules) => {
    setModules(updatedModules);
    const moduleOrder = updatedModules.map((m) => m.id);
    const itemOrder = {};
    updatedModules.forEach((m) => {
      itemOrder[m.id] = (m.items || []).map((item) => item.id);
    });
    try {
      await api.post(`/courses/${courseId}/reorder`, { moduleOrder, itemOrder });
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message);
    }
  };

  const moveModule = (from, to) => {
    const copy = [...modules];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    handleReorder(copy);
  };

  const moveItem = (moduleId, from, to) => {
    const copy = modules.map((m) => ({ ...m, items: [...(m.items || [])] }));
    const moduleIndex = copy.findIndex((m) => m.id === moduleId);
    if (moduleIndex === -1) return;
    const items = copy[moduleIndex].items;
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    handleReorder(copy);
  };

  const handleTemplate = async (template) => {
    if (isReadOnly) return;
    setError(null);
    try {
      for (const mod of template.modules) {
        const moduleRes = await api.post(`/courses/${courseId}/modules`, {
          title: mod.title,
          description: mod.description || null,
        });
        const moduleId = moduleRes.data.module?.id;
        for (const item of mod.items) {
          await api.post(`/modules/${moduleId}/items`, {
            title: item.title,
            type: item.type,
            content: item.content || "",
            url: item.url || null,
          });
        }
      }
      await loadContent();
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message);
    }
  };

  const handleDuplicate = async () => {
    try {
      const res = await api.post(`/courses/${courseId}/duplicate`, { includePrereqs: true });
      const newId = res.data.course?.id || res.data.id;
      if (newId) navigate(`/courses/${newId}/builder`);
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message);
    }
  };

  const handleSavePrereqs = async () => {
    setSavingPrereqs(true);
    try {
      await api.post(`/courses/${courseId}/prerequisites`, {
        prerequisiteCourseIds: selectedPrereqs,
      });
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message);
    } finally {
      setSavingPrereqs(false);
    }
  };

  const onDragStart = (payload) => setDragState(payload);

  const onDropModule = (targetIndex) => {
    if (!dragState || dragState.type !== "module") return;
    moveModule(dragState.index, targetIndex);
    setDragState(null);
  };

  const onDropItem = (moduleId, targetIndex) => {
    if (!dragState || dragState.type !== "item" || dragState.moduleId !== moduleId) return;
    moveItem(moduleId, dragState.index, targetIndex);
    setDragState(null);
  };

  const isOffline = typeof navigator !== "undefined" && !navigator.onLine;

  if (loading) {
    return (
      <AppShell title={t("content.builder")}>
        <div className="subtle">{t("common.loading")}</div>
      </AppShell>
    );
  }

  if (error && isOffline) {
    return (
      <AppShell title={t("content.builder")}>
        <EmptyState
          title={t("offline.title")}
          description={t("offline.description")}
          role={user?.role}
        />
      </AppShell>
    );
  }

  return (
    <AppShell title={t("content.builder")} subtitle={course?.title || ""}>
      {error ? <div className="notice error">{error}</div> : null}
      <div className="card panel stack-lg">
        <div className="row-between">
          <div className="pageHeader">
            <div className="h2">{t("content.modules")}</div>
            <div className="subtle small">{course?.description || ""}</div>
          </div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            {templates.map((template) => (
              <button
                key={template.id}
                className="btn btn-secondary"
                type="button"
                disabled={isReadOnly}
                onClick={() => handleTemplate(template)}
              >
                {template.label}
              </button>
            ))}
            <button
              className="btn btn-secondary"
              type="button"
              disabled={isReadOnly}
              onClick={handleDuplicate}
            >
              {t("content.duplicate")}
            </button>
          </div>
        </div>

        {modules.length === 0 ? (
          <EmptyState title={t("empty.noData")} description={t("content.noModules")} role={user?.role} />
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={modules.map(m => m.id)} strategy={verticalListSortingStrategy}>
              <div className="stack">
                {modules.map((module, index) => (
                  <SortableModule
                    key={module.id}
                    module={module}
                    isReadOnly={isReadOnly}
                    setSelectedModuleId={setSelectedModuleId}
                    handleEditModule={handleEditModule}
                    handleDeleteModule={handleDeleteModule}
                    t={t}
                  >
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>{t("content.itemTitle")}</th>
                            <th>Type</th>
                            <th>{t("content.access")}</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {(module.items || []).map((item, itemIndex) => (
                            <tr key={item.id}>
                              <td>{item.title}</td>
                              <td>{item.type}</td>
                              <td>
                                {item.accessStart || item.accessEnd ? t("content.accessWindow") : t("content.open")}
                                {item.accessGroup ? ` + ${t("content.group")}: ${item.accessGroup}` : ""}
                                {item.requiresPassword ? ` + ${t("content.lock.password")}` : ""}
                              </td>
                              <td>
                                {!isReadOnly ? (
                                  <div className="row">
                                    <button
                                      className="btn btn-ghost"
                                      type="button"
                                      disabled={itemIndex === 0}
                                      onClick={() => moveItem(module.id, itemIndex, itemIndex - 1)}
                                    >
                                      {t("common.moveUp")}
                                    </button>
                                    <button
                                      className="btn btn-ghost"
                                      type="button"
                                      disabled={itemIndex === (module.items || []).length - 1}
                                      onClick={() => moveItem(module.id, itemIndex, itemIndex + 1)}
                                    >
                                      {t("common.moveDown")}
                                    </button>
                                    <button
                                      className="btn btn-ghost"
                                      type="button"
                                      onClick={() => handleEditItem(module.id, item)}
                                    >
                                      {t("common.edit")}
                                    </button>
                                    <button
                                      className="btn btn-danger"
                                      type="button"
                                      onClick={() => handleDeleteItem(item.id)}
                                    >
                                      {t("common.delete")}
                                    </button>
                                  </div>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </SortableModule>
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}

        {!isReadOnly ? (
          <div className="panel stack">
            <div className="h2">{editingModuleId ? t("common.save") : t("content.addModule")}</div>
            <input
              className="input"
              placeholder={t("content.addModuleTitle")}
              value={moduleForm.title}
              onChange={(e) => setModuleForm((prev) => ({ ...prev, title: e.target.value }))}
            />
            <textarea
              className="textarea"
              placeholder={t("content.addModuleDesc")}
              value={moduleForm.description}
              onChange={(e) => setModuleForm((prev) => ({ ...prev, description: e.target.value }))}
            />
            <div className="row">
              <button className="btn" type="button" onClick={handleSaveModule}>
                {editingModuleId ? t("common.save") : t("content.addModule")}
              </button>
              {editingModuleId ? (
                <button className="btn btn-ghost" type="button" onClick={resetModuleForm}>
                  {t("common.cancel")}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {!isReadOnly ? (
          <div className="panel stack">
            <div className="h2">{t("content.prerequisites")}</div>
            <div className="stack">
              {courses
                .filter((c) => String(c.id) !== String(courseId))
                .map((c) => (
                  <label key={c.id} className="row">
                    <input
                      type="checkbox"
                      checked={selectedPrereqs.includes(c.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedPrereqs((prev) => [...prev, c.id]);
                        } else {
                          setSelectedPrereqs((prev) => prev.filter((id) => id !== c.id));
                        }
                      }}
                    />
                    <span>{c.title}</span>
                  </label>
                ))}
            </div>
            <button className="btn" type="button" disabled={savingPrereqs} onClick={handleSavePrereqs}>
              {savingPrereqs ? t("common.loading") : t("content.savePrereqs")}
            </button>
          </div>
        ) : null}

        {!isReadOnly && (selectedModuleId || editingItemId) ? (
          <div className="panel stack">
            <div className="h2">
              {editingItemId ? t("common.save") : t("content.addItem")} — {currentModule?.title || ""}
            </div>
            <input
              className="input"
              placeholder={t("content.addItemTitle")}
              value={itemForm.title}
              onChange={(e) => setItemForm((prev) => ({ ...prev, title: e.target.value }))}
            />
            <select
              className="select"
              value={itemForm.type}
              onChange={(e) => setItemForm((prev) => ({ ...prev, type: e.target.value }))}
            >
              {contentTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            {itemForm.type === "RICH_TEXT" ? (
              <RichTextEditor
                placeholder={t("content.addItemContent")}
                value={itemForm.content}
                onChange={(content) => setItemForm((prev) => ({ ...prev, content }))}
              />
            ) : (
              <input
                className="input"
                placeholder={t("content.addItemUrl")}
                value={itemForm.url}
                onChange={(e) => setItemForm((prev) => ({ ...prev, url: e.target.value }))}
              />
            )}
            <div className="row" style={{ flexWrap: "wrap" }}>
              <input
                className="input"
                type="datetime-local"
                value={itemForm.accessStart}
                onChange={(e) => setItemForm((prev) => ({ ...prev, accessStart: e.target.value }))}
              />
              <input
                className="input"
                type="datetime-local"
                value={itemForm.accessEnd}
                onChange={(e) => setItemForm((prev) => ({ ...prev, accessEnd: e.target.value }))}
              />
              <input
                className="input"
                placeholder={t("content.group")}
                value={itemForm.accessGroup}
                onChange={(e) => setItemForm((prev) => ({ ...prev, accessGroup: e.target.value }))}
              />
            </div>
            <input
              className="input"
              placeholder={t("content.password")}
              value={itemForm.password}
              onChange={(e) => setItemForm((prev) => ({ ...prev, password: e.target.value }))}
            />
            <div className="row">
              <button className="btn" type="button" onClick={handleSaveItem}>
                {editingItemId ? t("common.save") : t("content.addItem")}
              </button>
              <button
                className="btn btn-ghost"
                type="button"
                onClick={() => {
                  resetItemForm();
                  setSelectedModuleId(null);
                }}
              >
                {t("common.cancel")}
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {ConfirmUI}
    </AppShell>
  );
}

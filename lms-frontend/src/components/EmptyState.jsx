import { normalizeRole } from "../lib/roles.js";

const roleCopy = {
  ASSISTANT: "Read-only access: you can view but not modify.",
  GUEST: "Guest view: limited access.",
};

export default function EmptyState({ title = "No data yet", description, actions, role }) {
  const normalized = normalizeRole(role);
  const roleNote = roleCopy[normalized] || null;

  return (
    <div className="emptyState">
      <div className="emptyState__title">{title}</div>
      {description ? <div className="subtle small">{description}</div> : null}
      {roleNote ? <div className="subtle small">{roleNote}</div> : null}
      {actions ? <div className="emptyState__actions">{actions}</div> : null}
    </div>
  );
}

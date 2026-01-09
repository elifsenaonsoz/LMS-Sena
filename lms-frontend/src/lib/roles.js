const NORMALIZED = {
  SUPER_ADMIN: "SUPER_ADMIN",
  ADMIN: "ADMIN",
  INSTRUCTOR: "INSTRUCTOR",
  ASSISTANT: "ASSISTANT",
  STUDENT: "STUDENT",
  GUEST: "GUEST",
};

export function normalizeRole(role) {
  if (!role) return NORMALIZED.GUEST;
  const raw = String(role).trim();
  if (!raw) return NORMALIZED.GUEST;
  const upper = raw.toUpperCase().replace(/[\s-]+/g, "_");

  if (upper === "SUPER_ADMIN" || upper === "SUPERADMIN") return NORMALIZED.SUPER_ADMIN;
  if (upper === "ADMIN") return NORMALIZED.ADMIN;
  if (upper === "MANAGER" || upper === "YONETICI") return NORMALIZED.ADMIN;
  if (upper === "INSTRUCTOR" || upper === "EGITMEN") return NORMALIZED.INSTRUCTOR;
  if (upper === "ASSISTANT" || upper === "ASISTAN") return NORMALIZED.ASSISTANT;
  if (upper === "STUDENT" || upper === "OGRENCI") return NORMALIZED.STUDENT;
  if (upper === "GUEST" || upper === "MISAFIR") return NORMALIZED.GUEST;
  return NORMALIZED.GUEST;
}

export function roleLabel(normalizedRole) {
  switch (normalizedRole) {
    case NORMALIZED.SUPER_ADMIN:
      return "Super Admin";
    case NORMALIZED.ADMIN:
      return "Yonetici";
    case NORMALIZED.INSTRUCTOR:
      return "Egitmen";
    case NORMALIZED.ASSISTANT:
      return "Asistan";
    case NORMALIZED.STUDENT:
      return "Ogrenci";
    case NORMALIZED.GUEST:
    default:
      return "Misafir";
  }
}

export function canAccess(normalizedRole, area) {
  const role = normalizeRole(normalizedRole);
  if (area === "admin") {
    return role === NORMALIZED.SUPER_ADMIN || role === NORMALIZED.ADMIN;
  }
  if (area === "instructor") {
    return (
      role === NORMALIZED.SUPER_ADMIN ||
      role === NORMALIZED.ADMIN ||
      role === NORMALIZED.INSTRUCTOR ||
      role === NORMALIZED.ASSISTANT
    );
  }
  if (area === "student") {
    return role === NORMALIZED.SUPER_ADMIN || role === NORMALIZED.ADMIN || role === NORMALIZED.STUDENT || role === NORMALIZED.GUEST;
  }
  return false;
}

export function isReadOnlyRole(normalizedRole) {
  const role = normalizeRole(normalizedRole);
  return role === NORMALIZED.ASSISTANT || role === NORMALIZED.GUEST;
}

export const ROLES = NORMALIZED;

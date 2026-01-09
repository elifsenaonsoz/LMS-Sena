const bcrypt = require("bcrypt");
const prisma = require("../prisma/client");

const CONTENT_TYPES = new Set([
  "RICH_TEXT",
  "VIDEO_URL",
  "PDF_URL",
  "LINK_URL",
  "SCORM_URL",
  "H5P_URL",
]);

const TYPE_ALIASES = {
  MARKDOWN: "RICH_TEXT",
  VIDEO: "VIDEO_URL",
  PDF: "PDF_URL",
  LINK: "LINK_URL",
  FILE: "PDF_URL",
  SCORM: "SCORM_URL",
  H5P: "H5P_URL",
};

const toInternalType = (value) => {
  if (typeof value !== "string") return "";
  const normalized = value.trim().toUpperCase();
  if (CONTENT_TYPES.has(normalized)) return normalized;
  return TYPE_ALIASES[normalized] || "";
};

const toExternalType = (value) => {
  if (typeof value !== "string") return "";
  const normalized = value.trim().toUpperCase();
  switch (normalized) {
    case "RICH_TEXT":
      return "MARKDOWN";
    case "VIDEO_URL":
      return "VIDEO";
    case "PDF_URL":
      return "PDF";
    case "LINK_URL":
      return "LINK";
    case "SCORM_URL":
      return "SCORM";
    case "H5P_URL":
      return "H5P";
    default:
      return normalized;
  }
};

const MAX_CONTENT_LENGTH = 20000;

const errorResponse = (res, status, code, message, details) => {
  const payload = { error: message };
  if (code) payload.code = code;
  if (details !== undefined) payload.details = details;
  return res.status(status).json(payload);
};

const normalize = (r) => (typeof r === "string" ? r.toUpperCase().trim() : "");
const isAdmin = (role) => normalize(role) === "ADMIN";
const isInstructor = (role) => normalize(role) === "INSTRUCTOR";
const isStudent = (role) => normalize(role) === "STUDENT";

const requireCourseAccessForInstructor = async (user, courseId) => {
  if (isAdmin(user.role)) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, instructorId: true },
    });
    return course;
  }
  if (!isInstructor(user.role)) return null;
  const course = await prisma.course.findFirst({
    where: { id: courseId, instructorId: user.id },
    select: { id: true, instructorId: true },
  });
  return course;
};

const getEnrollment = async (userId, courseId) => {
  return prisma.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { id: true, groupName: true },
  });
};

const ensureStudentEnrollment = async (userId, courseId) => {
  return getEnrollment(userId, courseId);
};

const checkPrerequisites = async (userId, courseId) => {
  const prerequisites = await prisma.coursePrerequisite.findMany({
    where: { courseId },
    select: { prerequisiteCourseId: true },
  });
  if (prerequisites.length === 0) return { ok: true };
  const prereqIds = prerequisites.map((p) => p.prerequisiteCourseId);
  const completed = await prisma.courseProgress.findMany({
    where: { userId, courseId: { in: prereqIds }, completedAt: { not: null } },
    select: { courseId: true },
  });
  if (completed.length !== prereqIds.length) {
    return { ok: false, missing: prereqIds.filter((id) => !completed.some((c) => c.courseId === id)) };
  }
  return { ok: true };
};

const hasValidItemUnlock = async (userId, itemId) => {
  const unlock = await prisma.contentItemUnlock.findUnique({
    where: { itemId_userId: { itemId, userId } },
    select: { expiresAt: true },
  });
  if (!unlock) return false;
  return unlock.expiresAt > new Date();
};

const normalizeModules = (modules) =>
  modules
    .map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      order: m.order,
      items: m.items
        .sort((a, b) => a.order - b.order)
        .map((item) => ({
          id: item.id,
          title: item.title,
          type: item.type,
          order: item.order,
          content: item.content,
          url: item.url,
          meta: item.meta,
          accessStart: item.accessStart,
          accessEnd: item.accessEnd,
          accessGroup: item.accessGroup,
          requiresPassword: Boolean(item.passwordHash),
          locked: item.locked,
          lockReason: item.lockReason,
        })),
    }))
    .sort((a, b) => a.order - b.order);

const serializeModule = (module) => ({
  id: module.id,
  courseId: module.courseId,
  title: module.title,
  description: module.description,
  orderIndex: module.order,
  itemsCount: Array.isArray(module.items) ? module.items.length : undefined,
});

const serializeItem = (item, { externalType = false } = {}) => ({
  id: item.id,
  moduleId: item.moduleId,
  title: item.title,
  type: externalType ? toExternalType(item.type) : item.type,
  orderIndex: item.order,
  content: item.content,
  url: item.url,
  meta: item.meta,
});

const determineItemLock = (item, now, unlocked, groupName) => {
  if (item.accessStart && now < item.accessStart) {
    return { locked: true, lockReason: "NOT_STARTED" };
  }
  if (item.accessEnd && now > item.accessEnd) {
    return { locked: true, lockReason: "EXPIRED" };
  }
  if (item.accessGroup && item.accessGroup !== groupName) {
    return { locked: true, lockReason: "GROUP_RESTRICTED" };
  }
  if (item.passwordHash && !unlocked) {
    return { locked: true, lockReason: "PASSWORD_REQUIRED" };
  }
  return { locked: false, lockReason: null };
};

const validateItemPayload = (payload) => {
  const type = toInternalType(payload.type);
  if (!type || !CONTENT_TYPES.has(type)) {
    return { ok: false, message: "Invalid content type" };
  }
  if (typeof payload.title !== "string" || payload.title.trim().length === 0) {
    return { ok: false, message: "title is required" };
  }
  if (type === "RICH_TEXT") {
    if (typeof payload.content !== "string" || payload.content.length === 0) {
      return { ok: false, message: "content is required for RICH_TEXT" };
    }
    if (payload.content.length > MAX_CONTENT_LENGTH) {
      return { ok: false, message: `content exceeds ${MAX_CONTENT_LENGTH} characters` };
    }
  } else {
    if (payload.url && typeof payload.url !== "string") {
      return { ok: false, message: "url must be a string" };
    }
    if (payload.url) {
      try {
        new URL(payload.url);
      } catch {
        return { ok: false, message: "Invalid url" };
      }
    }
  }
  if (payload.accessGroup !== undefined && payload.accessGroup !== null) {
    if (typeof payload.accessGroup !== "string") {
      return { ok: false, message: "accessGroup must be a string" };
    }
  }
  return { ok: true, type };
};

exports.getCourseContent = async (req, res) => {
  const courseId = Number(req.params.courseId);
  console.log(`[getCourseContent] userId=${req.user.id}, role=${req.user.role}, courseId=${courseId}`);
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return errorResponse(res, 400, "INVALID_COURSE_ID", "courseId must be a positive integer");
  }

  try {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        title: true,
        description: true,
        instructorId: true,
        prerequisites: { select: { prerequisiteCourseId: true } },
        modules: {
          select: {
            id: true,
            title: true,
            description: true,
            order: true,
            items: {
              select: {
                id: true,
                title: true,
                type: true,
                order: true,
                content: true,
                url: true,
                meta: true,
                accessStart: true,
                accessEnd: true,
                accessGroup: true,
                passwordHash: true,
              },
            },
          },
        },
      },
    });

    if (!course) {
      return errorResponse(res, 404, "COURSE_NOT_FOUND", "Course not found");
    }

    if (isAdmin(req.user.role) || (isInstructor(req.user.role) && course.instructorId === req.user.id)) {
      const modules = normalizeModules(
        course.modules.map((m) => ({
          ...m,
          items: m.items.map((item) => ({
            ...item,
            locked: false,
            lockReason: null,
            passwordHash: item.passwordHash,
            accessGroup: item.accessGroup,
          })),
        }))
      );
      return res.json({
        course: {
          id: course.id,
          title: course.title,
          description: course.description,
          prerequisiteCourseIds: course.prerequisites.map((p) => p.prerequisiteCourseId),
        },
        modules,
      });
    }

    if (!isStudent(req.user.role)) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const enrollment = await getEnrollment(req.user.id, courseId);
    if (!enrollment) {
      return errorResponse(res, 403, "NOT_ENROLLED", "You are not enrolled in this course");
    }

    const prereqCheck = await checkPrerequisites(req.user.id, courseId);
    if (!prereqCheck.ok) {
      return errorResponse(res, 403, "PREREQUISITES_NOT_MET", "Complete prerequisites to access this course", {
        missingCourseIds: prereqCheck.missing,
      });
    }

    const now = new Date();
    const itemIds = course.modules.flatMap((m) => m.items.map((item) => item.id));
    const unlocks = itemIds.length
      ? await prisma.contentItemUnlock.findMany({
        where: { userId: req.user.id, itemId: { in: itemIds }, expiresAt: { gt: new Date() } },
        select: { itemId: true },
      })
      : [];
    const unlockedSet = new Set(unlocks.map((u) => u.itemId));

    const modules = normalizeModules(
      course.modules.map((m) => ({
        ...m,
        items: m.items.map((item) => {
          const unlocked = unlockedSet.has(item.id);
          const { locked, lockReason } = determineItemLock(item, now, unlocked, enrollment.groupName);
          return {
            ...item,
            locked,
            lockReason,
            passwordHash: null,
            accessGroup: null,
            content: locked ? null : item.content,
            url: locked ? null : item.url,
          };
        }),
      }))
    );

    const progress = await prisma.courseProgress.findUnique({
      where: { userId_courseId: { userId: req.user.id, courseId } },
      select: { progressPercent: true, completedAt: true },
    });

    return res.json({
      course: {
        id: course.id,
        title: course.title,
        description: course.description,
        prerequisiteCourseIds: course.prerequisites.map((p) => p.prerequisiteCourseId),
      },
      modules,
      progress: progress || { progressPercent: 0, completedAt: null },
    });
  } catch (err) {
    console.error("[course-content]", err);
    return errorResponse(res, 500, "COURSE_CONTENT_FAILED", "Failed to fetch course content");
  }
};

exports.createModule = async (req, res) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return errorResponse(res, 400, "INVALID_COURSE_ID", "courseId must be a positive integer");
  }

  try {
    const course = await requireCourseAccessForInstructor(req.user, courseId);
    if (!course) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
    const description = typeof req.body.description === "string" ? req.body.description.trim() : null;
    if (!title) {
      return errorResponse(res, 400, "INVALID_TITLE", "title is required");
    }

    const last = await prisma.courseModule.findFirst({
      where: { courseId },
      orderBy: { order: "desc" },
      select: { order: true },
    });

    const created = await prisma.courseModule.create({
      data: {
        courseId,
        title,
        description,
        order: last ? last.order + 1 : 1,
      },
    });

    return res.status(201).json({ module: created });
  } catch (err) {
    console.error("[course-module-create]", err);
    return errorResponse(res, 500, "MODULE_CREATE_FAILED", "Failed to create module");
  }
};

exports.updateModule = async (req, res) => {
  const moduleId = Number(req.params.moduleId);
  if (!Number.isInteger(moduleId) || moduleId <= 0) {
    return errorResponse(res, 400, "INVALID_MODULE_ID", "moduleId must be a positive integer");
  }

  try {
    const module = await prisma.courseModule.findUnique({
      where: { id: moduleId },
      select: { id: true, courseId: true, course: { select: { instructorId: true } } },
    });
    if (!module) {
      return errorResponse(res, 404, "MODULE_NOT_FOUND", "Module not found");
    }

    const allowed =
      isAdmin(req.user.role) ||
      (isInstructor(req.user.role) && module.course.instructorId === req.user.id);
    if (!allowed) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const data = {};
    if (typeof req.body.title === "string") data.title = req.body.title.trim();
    if (typeof req.body.description === "string") data.description = req.body.description.trim();
    if (typeof req.body.order === "number") data.order = req.body.order;

    const updated = await prisma.courseModule.update({ where: { id: moduleId }, data });
    return res.json({ module: updated });
  } catch (err) {
    console.error("[course-module-update]", err);
    return errorResponse(res, 500, "MODULE_UPDATE_FAILED", "Failed to update module");
  }
};

exports.deleteModule = async (req, res) => {
  const moduleId = Number(req.params.moduleId);
  if (!Number.isInteger(moduleId) || moduleId <= 0) {
    return errorResponse(res, 400, "INVALID_MODULE_ID", "moduleId must be a positive integer");
  }

  try {
    const module = await prisma.courseModule.findUnique({
      where: { id: moduleId },
      select: { id: true, course: { select: { instructorId: true } } },
    });
    if (!module) {
      return errorResponse(res, 404, "MODULE_NOT_FOUND", "Module not found");
    }

    const allowed =
      isAdmin(req.user.role) ||
      (isInstructor(req.user.role) && module.course.instructorId === req.user.id);
    if (!allowed) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    await prisma.courseModule.delete({ where: { id: moduleId } });
    return res.json({ ok: true });
  } catch (err) {
    console.error("[course-module-delete]", err);
    return errorResponse(res, 500, "MODULE_DELETE_FAILED", "Failed to delete module");
  }
};

exports.createItem = async (req, res) => {
  const moduleId = Number(req.params.moduleId);
  if (!Number.isInteger(moduleId) || moduleId <= 0) {
    return errorResponse(res, 400, "INVALID_MODULE_ID", "moduleId must be a positive integer");
  }

  try {
    const module = await prisma.courseModule.findUnique({
      where: { id: moduleId },
      select: { id: true, course: { select: { instructorId: true } } },
    });
    if (!module) {
      return errorResponse(res, 404, "MODULE_NOT_FOUND", "Module not found");
    }

    const allowed =
      isAdmin(req.user.role) ||
      (isInstructor(req.user.role) && module.course.instructorId === req.user.id);
    if (!allowed) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const validation = validateItemPayload(req.body);
    if (!validation.ok) {
      return errorResponse(res, 400, "INVALID_ITEM", validation.message);
    }

    const title = req.body.title.trim();
    const content = typeof req.body.content === "string" ? req.body.content : "";
    const url = typeof req.body.url === "string" ? req.body.url.trim() : null;
    const objectKey = typeof req.body.objectKey === "string" ? req.body.objectKey.trim() : "";
    const baseMeta = req.body.meta && typeof req.body.meta === "object" ? req.body.meta : null;
    const meta = objectKey ? { ...(baseMeta || {}), objectKey } : baseMeta;
    const accessStart = req.body.accessStart ? new Date(req.body.accessStart) : null;
    const accessEnd = req.body.accessEnd ? new Date(req.body.accessEnd) : null;
    const accessGroup =
      typeof req.body.accessGroup === "string" && req.body.accessGroup.trim()
        ? req.body.accessGroup.trim()
        : null;
    const password = typeof req.body.password === "string" ? req.body.password : null;
    const passwordHash = password ? await bcrypt.hash(password, 10) : null;

    const last = await prisma.courseContentItem.findFirst({
      where: { moduleId },
      orderBy: { order: "desc" },
      select: { order: true },
    });

    const created = await prisma.courseContentItem.create({
      data: {
        moduleId,
        title,
        type: validation.type,
        order: last ? last.order + 1 : 1,
        content,
        url,
        meta,
        accessStart,
        accessEnd,
        accessGroup,
        passwordHash,
      },
    });

    return res.status(201).json({ item: created });
  } catch (err) {
    console.error("[content-item-create]", err);
    return errorResponse(res, 500, "ITEM_CREATE_FAILED", "Failed to create item");
  }
};

exports.updateItem = async (req, res) => {
  const itemId = Number(req.params.itemId);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return errorResponse(res, 400, "INVALID_ITEM_ID", "itemId must be a positive integer");
  }

  try {
    const item = await prisma.courseContentItem.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        meta: true,
        module: { select: { course: { select: { instructorId: true } } } },
      },
    });
    if (!item) {
      return errorResponse(res, 404, "ITEM_NOT_FOUND", "Item not found");
    }

    const allowed =
      isAdmin(req.user.role) ||
      (isInstructor(req.user.role) && item.module.course.instructorId === req.user.id);
    if (!allowed) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const data = {};
    if (typeof req.body.title === "string") data.title = req.body.title.trim();
    if (typeof req.body.content === "string") {
      if (req.body.content.length > MAX_CONTENT_LENGTH) {
        return errorResponse(res, 400, "CONTENT_TOO_LARGE", `content exceeds ${MAX_CONTENT_LENGTH} characters`);
      }
      data.content = req.body.content;
    }
    if (typeof req.body.url === "string") {
      try {
        new URL(req.body.url);
      } catch {
        return errorResponse(res, 400, "INVALID_URL", "Invalid url");
      }
      data.url = req.body.url.trim();
    }
    if (req.body.meta !== undefined) {
      data.meta = req.body.meta && typeof req.body.meta === "object" ? req.body.meta : req.body.meta;
    }
    if (req.body.accessStart !== undefined) data.accessStart = req.body.accessStart ? new Date(req.body.accessStart) : null;
    if (req.body.accessEnd !== undefined) data.accessEnd = req.body.accessEnd ? new Date(req.body.accessEnd) : null;
    if (req.body.accessGroup !== undefined) {
      data.accessGroup = req.body.accessGroup ? String(req.body.accessGroup).trim() : null;
    }
    if (req.body.order !== undefined) data.order = Number(req.body.order);

    if (req.body.type) {
      const type = toInternalType(req.body.type);
      if (!CONTENT_TYPES.has(type)) {
        return errorResponse(res, 400, "INVALID_ITEM_TYPE", "Invalid content type");
      }
      data.type = type;
    }

    if (typeof req.body.objectKey === "string") {
      const objectKey = req.body.objectKey.trim();
      data.meta = { ...(data.meta || (item.meta && typeof item.meta === "object" ? item.meta : {})), objectKey };
    }

    if (typeof req.body.password === "string") {
      if (req.body.password.trim() === "") {
        data.passwordHash = null;
      } else {
        data.passwordHash = await bcrypt.hash(req.body.password, 10);
      }
    }

    const updated = await prisma.courseContentItem.update({ where: { id: itemId }, data });
    return res.json({ item: updated });
  } catch (err) {
    console.error("[content-item-update]", err);
    return errorResponse(res, 500, "ITEM_UPDATE_FAILED", "Failed to update item");
  }
};

exports.deleteItem = async (req, res) => {
  const itemId = Number(req.params.itemId);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return errorResponse(res, 400, "INVALID_ITEM_ID", "itemId must be a positive integer");
  }

  try {
    const item = await prisma.courseContentItem.findUnique({
      where: { id: itemId },
      select: { id: true, module: { select: { course: { select: { instructorId: true } } } } },
    });
    if (!item) {
      return errorResponse(res, 404, "ITEM_NOT_FOUND", "Item not found");
    }

    const allowed =
      isAdmin(req.user.role) ||
      (isInstructor(req.user.role) && item.module.course.instructorId === req.user.id);
    if (!allowed) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    await prisma.courseContentItem.delete({ where: { id: itemId } });
    return res.json({ ok: true });
  } catch (err) {
    console.error("[content-item-delete]", err);
    return errorResponse(res, 500, "ITEM_DELETE_FAILED", "Failed to delete item");
  }
};

exports.reorderCourseContent = async (req, res) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return errorResponse(res, 400, "INVALID_COURSE_ID", "courseId must be a positive integer");
  }

  try {
    const course = await requireCourseAccessForInstructor(req.user, courseId);
    if (!course) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const moduleOrder = Array.isArray(req.body.moduleOrder) ? req.body.moduleOrder : [];
    const itemOrder = typeof req.body.itemOrder === "object" && req.body.itemOrder ? req.body.itemOrder : {};

    await prisma.$transaction(async (tx) => {
      if (moduleOrder.length) {
        const modules = await tx.courseModule.findMany({
          where: { courseId, id: { in: moduleOrder } },
          select: { id: true },
        });
        if (modules.length !== moduleOrder.length) {
          throw new Error("Invalid module order list");
        }
        await Promise.all(
          moduleOrder.map((id, idx) =>
            tx.courseModule.update({ where: { id }, data: { order: idx + 1 } })
          )
        );
      }

      const moduleIds = Object.keys(itemOrder);
      for (const moduleIdKey of moduleIds) {
        const moduleId = Number(moduleIdKey);
        const items = itemOrder[moduleIdKey];
        if (!Array.isArray(items) || items.length === 0) continue;
        const existing = await tx.courseContentItem.findMany({
          where: { moduleId, id: { in: items } },
          select: { id: true },
        });
        if (existing.length !== items.length) {
          throw new Error("Invalid item order list");
        }
        await Promise.all(
          items.map((id, idx) =>
            tx.courseContentItem.update({ where: { id }, data: { order: idx + 1 } })
          )
        );
      }
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error("[course-reorder]", err);
    return errorResponse(res, 500, "REORDER_FAILED", "Failed to reorder course content", err.message);
  }
};

exports.updatePrerequisites = async (req, res) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return errorResponse(res, 400, "INVALID_COURSE_ID", "courseId must be a positive integer");
  }

  try {
    const course = await requireCourseAccessForInstructor(req.user, courseId);
    if (!course) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const prereqs = Array.isArray(req.body.prerequisiteCourseIds)
      ? req.body.prerequisiteCourseIds
      : [];
    const ids = prereqs
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0 && id !== courseId);

    await prisma.$transaction(async (tx) => {
      await tx.coursePrerequisite.deleteMany({ where: { courseId } });
      if (ids.length > 0) {
        await tx.coursePrerequisite.createMany({
          data: ids.map((id) => ({ courseId, prerequisiteCourseId: id })),
          skipDuplicates: true,
        });
      }
    });

    return res.json({ ok: true, prerequisiteCourseIds: ids });
  } catch (err) {
    console.error("[course-prereq-update]", err);
    return errorResponse(res, 500, "PREREQ_UPDATE_FAILED", "Failed to update prerequisites");
  }
};

exports.duplicateCourseContent = async (req, res) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return errorResponse(res, 400, "INVALID_COURSE_ID", "courseId must be a positive integer");
  }

  try {
    const source = await prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        title: true,
        description: true,
        instructorId: true,
        modules: {
          select: {
            id: true,
            title: true,
            description: true,
            order: true,
            items: {
              select: {
                title: true,
                type: true,
                order: true,
                content: true,
                url: true,
                meta: true,
                accessStart: true,
                accessEnd: true,
                accessGroup: true,
                passwordHash: true,
              },
            },
          },
        },
        prerequisites: { select: { prerequisiteCourseId: true } },
      },
    });

    if (!source) {
      return errorResponse(res, 404, "COURSE_NOT_FOUND", "Course not found");
    }

    const allowed =
      isAdmin(req.user.role) ||
      (isInstructor(req.user.role) && source.instructorId === req.user.id);
    if (!allowed) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const includePrereqs = req.body?.includePrereqs !== false;

    const created = await prisma.$transaction(async (tx) => {
      const newCourse = await tx.course.create({
        data: {
          title: `${source.title} (Copy)`,
          description: source.description,
          instructorId: source.instructorId,
        },
      });

      for (const module of source.modules) {
        const newModule = await tx.courseModule.create({
          data: {
            courseId: newCourse.id,
            title: module.title,
            description: module.description,
            order: module.order,
          },
        });
        for (const item of module.items) {
          await tx.courseContentItem.create({
            data: {
              moduleId: newModule.id,
              title: item.title,
              type: item.type,
              order: item.order,
              content: item.content,
              url: item.url,
              meta: item.meta,
              accessStart: item.accessStart,
              accessEnd: item.accessEnd,
              accessGroup: item.accessGroup,
              passwordHash: item.passwordHash,
            },
          });
        }
      }

      if (includePrereqs && source.prerequisites.length > 0) {
        await tx.coursePrerequisite.createMany({
          data: source.prerequisites.map((p) => ({
            courseId: newCourse.id,
            prerequisiteCourseId: p.prerequisiteCourseId,
          })),
          skipDuplicates: true,
        });
      }

      return newCourse;
    });

    return res.status(201).json({ course: created });
  } catch (err) {
    console.error("[course-duplicate]", err);
    return errorResponse(res, 500, "COURSE_DUPLICATE_FAILED", "Failed to duplicate course", err.message);
  }
};

exports.unlockCourse = async (req, res) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return errorResponse(res, 400, "INVALID_COURSE_ID", "courseId must be a positive integer");
  }

  try {
    if (!isStudent(req.user.role)) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const enrolled = await ensureStudentEnrollment(req.user.id, courseId);
    if (!enrolled) {
      return errorResponse(res, 403, "NOT_ENROLLED", "You are not enrolled in this course");
    }

    const prereqCheck = await checkPrerequisites(req.user.id, courseId);
    if (!prereqCheck.ok) {
      return errorResponse(res, 403, "PREREQUISITES_NOT_MET", "Complete prerequisites to access this course", {
        missingCourseIds: prereqCheck.missing,
      });
    }

    const password = typeof req.body.password === "string" ? req.body.password : "";
    if (!password) {
      return errorResponse(res, 400, "PASSWORD_REQUIRED", "password is required");
    }

    const items = await prisma.courseContentItem.findMany({
      where: { module: { courseId }, passwordHash: { not: null } },
      select: { passwordHash: true },
    });

    if (items.length === 0) {
      return errorResponse(res, 400, "NO_LOCKED_ITEMS", "No password-protected items in this course");
    }

    let matches = false;
    for (const item of items) {
      if (item.passwordHash && (await bcrypt.compare(password, item.passwordHash))) {
        matches = true;
        break;
      }
    }

    if (!matches) {
      return errorResponse(res, 403, "INVALID_PASSWORD", "Password is incorrect");
    }

    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const unlock = await prisma.courseUnlock.upsert({
      where: { courseId_userId: { courseId, userId: req.user.id } },
      update: { expiresAt },
      create: { courseId, userId: req.user.id, expiresAt },
    });

    return res.json({ ok: true, expiresAt: unlock.expiresAt });
  } catch (err) {
    console.error("[course-unlock]", err);
    return errorResponse(res, 500, "COURSE_UNLOCK_FAILED", "Failed to unlock course");
  }
};

exports.unlockItem = async (req, res) => {
  const itemId = Number(req.params.itemId);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return errorResponse(res, 400, "INVALID_ITEM_ID", "itemId must be a positive integer");
  }

  try {
    if (!isStudent(req.user.role)) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const item = await prisma.courseContentItem.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        passwordHash: true,
        accessGroup: true,
        module: { select: { courseId: true } },
      },
    });

    if (!item) {
      return errorResponse(res, 404, "ITEM_NOT_FOUND", "Item not found");
    }

    const courseId = item.module.courseId;
    const enrollment = await getEnrollment(req.user.id, courseId);
    if (!enrollment) {
      return errorResponse(res, 403, "NOT_ENROLLED", "You are not enrolled in this course");
    }

    const prereqCheck = await checkPrerequisites(req.user.id, courseId);
    if (!prereqCheck.ok) {
      return errorResponse(res, 403, "PREREQUISITES_NOT_MET", "Complete prerequisites to access this course", {
        missingCourseIds: prereqCheck.missing,
      });
    }

    if (item.accessGroup && item.accessGroup !== enrollment.groupName) {
      return errorResponse(res, 403, "GROUP_RESTRICTED", "You are not allowed to access this item");
    }

    const password = typeof req.body.password === "string" ? req.body.password : "";
    if (!password) {
      return errorResponse(res, 400, "PASSWORD_REQUIRED", "password is required");
    }
    if (!item.passwordHash) {
      return errorResponse(res, 400, "ITEM_NOT_LOCKED", "Item is not password-protected");
    }

    const matches = await bcrypt.compare(password, item.passwordHash);
    if (!matches) {
      return errorResponse(res, 403, "INVALID_PASSWORD", "Password is incorrect");
    }

    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const unlock = await prisma.contentItemUnlock.upsert({
      where: { itemId_userId: { itemId, userId: req.user.id } },
      update: { expiresAt },
      create: { itemId, userId: req.user.id, expiresAt },
    });

    return res.json({ ok: true, expiresAt: unlock.expiresAt });
  } catch (err) {
    console.error("[item-unlock]", err);
    return errorResponse(res, 500, "ITEM_UNLOCK_FAILED", "Failed to unlock item");
  }
};

exports.completeItem = async (req, res) => {
  const itemId = Number(req.params.itemId);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return errorResponse(res, 400, "INVALID_ITEM_ID", "itemId must be a positive integer");
  }

  try {
    if (!isStudent(req.user.role)) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const item = await prisma.courseContentItem.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        accessStart: true,
        accessEnd: true,
        accessGroup: true,
        passwordHash: true,
        module: { select: { courseId: true } },
      },
    });

    if (!item) {
      return errorResponse(res, 404, "ITEM_NOT_FOUND", "Item not found");
    }

    const courseId = item.module.courseId;
    const enrollment = await getEnrollment(req.user.id, courseId);
    if (!enrollment) {
      return errorResponse(res, 403, "NOT_ENROLLED", "You are not enrolled in this course");
    }

    const prereqCheck = await checkPrerequisites(req.user.id, courseId);
    if (!prereqCheck.ok) {
      return errorResponse(res, 403, "PREREQUISITES_NOT_MET", "Complete prerequisites to access this course", {
        missingCourseIds: prereqCheck.missing,
      });
    }

    const unlocked = await hasValidItemUnlock(req.user.id, itemId);
    const lockStatus = determineItemLock(item, new Date(), unlocked, enrollment.groupName);
    if (lockStatus.locked) {
      return errorResponse(res, 403, "ITEM_LOCKED", "Item is locked", lockStatus);
    }

    await prisma.contentItemProgress.upsert({
      where: { userId_itemId: { userId: req.user.id, itemId } },
      update: { completedAt: new Date() },
      create: { userId: req.user.id, itemId, completedAt: new Date() },
    });

    const totalItems = await prisma.courseContentItem.count({
      where: { module: { courseId } },
    });
    const completedCount = await prisma.contentItemProgress.count({
      where: { userId: req.user.id, item: { module: { courseId } }, completedAt: { not: null } },
    });

    const percent = totalItems > 0 ? Math.round((completedCount / totalItems) * 10000) / 100 : 0;
    const completedAt = totalItems > 0 && completedCount >= totalItems ? new Date() : null;

    const progress = await prisma.courseProgress.upsert({
      where: { userId_courseId: { userId: req.user.id, courseId } },
      update: { progressPercent: percent, completedAt },
      create: { userId: req.user.id, courseId, progressPercent: percent, completedAt },
    });

    return res.json({ ok: true, progress });
  } catch (err) {
    console.error("[item-complete]", err);
    return errorResponse(res, 500, "ITEM_COMPLETE_FAILED", "Failed to mark item complete");
  }
};

exports.getCourseProgress = async (req, res) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return errorResponse(res, 400, "INVALID_COURSE_ID", "courseId must be a positive integer");
  }

  try {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, instructorId: true },
    });
    if (!course) {
      return errorResponse(res, 404, "COURSE_NOT_FOUND", "Course not found");
    }

    if (isStudent(req.user.role)) {
      const enrolled = await ensureStudentEnrollment(req.user.id, courseId);
      if (!enrolled) {
        return errorResponse(res, 403, "NOT_ENROLLED", "You are not enrolled in this course");
      }

      const progress = await prisma.courseProgress.findUnique({
        where: { userId_courseId: { userId: req.user.id, courseId } },
        select: { progressPercent: true, completedAt: true },
      });
      const items = await prisma.contentItemProgress.findMany({
        where: { userId: req.user.id, item: { module: { courseId } } },
        select: { itemId: true, completedAt: true },
      });

      return res.json({
        progress: progress || { progressPercent: 0, completedAt: null },
        items: items.reduce((acc, item) => {
          acc[item.itemId] = item.completedAt;
          return acc;
        }, {}),
      });
    }

    if (!(isAdmin(req.user.role) || (isInstructor(req.user.role) && course.instructorId === req.user.id))) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const students = await prisma.enrollment.findMany({
      where: { courseId },
      select: { userId: true },
    });
    const itemIds = await prisma.courseContentItem.findMany({
      where: { module: { courseId } },
      select: { id: true },
    });
    const ids = itemIds.map((item) => item.id);
    const completions = ids.length
      ? await prisma.contentItemProgress.findMany({
        where: { itemId: { in: ids }, completedAt: { not: null } },
        select: { itemId: true },
      })
      : [];

    const completionCounts = completions.reduce((acc, item) => {
      acc[item.itemId] = (acc[item.itemId] || 0) + 1;
      return acc;
    }, {});

    return res.json({
      summary: {
        totalStudents: students.length,
        totalItems: ids.length,
      },
      items: ids.reduce((acc, id) => {
        acc[id] = { completedCount: completionCounts[id] || 0 };
        return acc;
      }, {}),
    });
  } catch (err) {
    console.error("[course-progress]", err);
    return errorResponse(res, 500, "PROGRESS_FETCH_FAILED", "Failed to fetch progress");
  }
};

exports.getCourseModules = async (req, res) => {
  const courseId = Number(req.params.courseId);
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return errorResponse(res, 400, "INVALID_COURSE_ID", "courseId must be a positive integer");
  }

  try {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        title: true,
        instructorId: true,
        prerequisites: { select: { prerequisiteCourseId: true } },
        modules: {
          select: {
            id: true,
            title: true,
            description: true,
            order: true,
            items: { select: { id: true } },
          },
        },
      },
    });
    if (!course) {
      return errorResponse(res, 404, "COURSE_NOT_FOUND", "Course not found");
    }

    if (isAdmin(req.user.role) || (isInstructor(req.user.role) && course.instructorId === req.user.id)) {
      const modules = course.modules.map((m) => ({
        ...serializeModule({ ...m, courseId }),
        itemsCount: m.items.length,
      }));
      return res.json({ courseId, courseTitle: course.title, modules });
    }

    if (!isStudent(req.user.role)) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const enrollment = await getEnrollment(req.user.id, courseId);
    if (!enrollment) {
      return errorResponse(res, 403, "NOT_ENROLLED", "You are not enrolled in this course");
    }

    const prereqCheck = await checkPrerequisites(req.user.id, courseId);
    if (!prereqCheck.ok) {
      return errorResponse(res, 403, "PREREQUISITES_NOT_MET", "Complete prerequisites to access this course", {
        missingCourseIds: prereqCheck.missing,
      });
    }

    const modules = course.modules.map((m) => ({
      ...serializeModule({ ...m, courseId }),
      itemsCount: m.items.length,
    }));
    return res.json({ courseId, courseTitle: course.title, modules });
  } catch (err) {
    console.error("[course-modules]", err);
    return errorResponse(res, 500, "MODULES_FETCH_FAILED", "Failed to fetch modules");
  }
};

exports.getModuleItems = async (req, res) => {
  const moduleId = Number(req.params.moduleId);
  if (!Number.isInteger(moduleId) || moduleId <= 0) {
    return errorResponse(res, 400, "INVALID_MODULE_ID", "moduleId must be a positive integer");
  }

  try {
    const module = await prisma.courseModule.findUnique({
      where: { id: moduleId },
      select: {
        id: true,
        title: true,
        order: true,
        courseId: true,
        course: { select: { instructorId: true } },
        items: {
          select: {
            id: true,
            title: true,
            type: true,
            order: true,
            content: true,
            url: true,
            meta: true,
            accessStart: true,
            accessEnd: true,
            accessGroup: true,
            passwordHash: true,
          },
        },
      },
    });
    if (!module) {
      return errorResponse(res, 404, "MODULE_NOT_FOUND", "Module not found");
    }

    if (isAdmin(req.user.role) || (isInstructor(req.user.role) && module.course.instructorId === req.user.id)) {
      const items = module.items
        .sort((a, b) => a.order - b.order)
        .map((item) => ({
          ...serializeItem({ ...item, moduleId }, { externalType: true }),
          locked: false,
          lockReason: null,
        }));
      return res.json({ moduleId, moduleTitle: module.title, items });
    }

    if (!isStudent(req.user.role)) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const enrollment = await getEnrollment(req.user.id, module.courseId);
    if (!enrollment) {
      return errorResponse(res, 403, "NOT_ENROLLED", "You are not enrolled in this course");
    }

    const prereqCheck = await checkPrerequisites(req.user.id, module.courseId);
    if (!prereqCheck.ok) {
      return errorResponse(res, 403, "PREREQUISITES_NOT_MET", "Complete prerequisites to access this course", {
        missingCourseIds: prereqCheck.missing,
      });
    }

    const now = new Date();
    const unlocks = module.items.length
      ? await prisma.contentItemUnlock.findMany({
        where: { userId: req.user.id, itemId: { in: module.items.map((item) => item.id) }, expiresAt: { gt: now } },
        select: { itemId: true },
      })
      : [];
    const unlockedSet = new Set(unlocks.map((u) => u.itemId));

    const items = module.items
      .sort((a, b) => a.order - b.order)
      .map((item) => {
        const unlocked = unlockedSet.has(item.id);
        const lockStatus = determineItemLock(item, now, unlocked, enrollment.groupName);
        return {
          ...serializeItem({ ...item, moduleId }, { externalType: true }),
          locked: lockStatus.locked,
          lockReason: lockStatus.lockReason,
          content: lockStatus.locked ? null : item.content,
          url: lockStatus.locked ? null : item.url,
        };
      });

    return res.json({ moduleId, moduleTitle: module.title, items });
  } catch (err) {
    console.error("[module-items]", err);
    return errorResponse(res, 500, "ITEMS_FETCH_FAILED", "Failed to fetch module items");
  }
};

exports.reorderModules = async (req, res) => {
  const moduleId = Number(req.params.moduleId);
  if (!Number.isInteger(moduleId) || moduleId <= 0) {
    return errorResponse(res, 400, "INVALID_MODULE_ID", "moduleId must be a positive integer");
  }

  try {
    const module = await prisma.courseModule.findUnique({
      where: { id: moduleId },
      select: { id: true, courseId: true, course: { select: { instructorId: true } } },
    });
    if (!module) {
      return errorResponse(res, 404, "MODULE_NOT_FOUND", "Module not found");
    }

    const allowed =
      isAdmin(req.user.role) ||
      (isInstructor(req.user.role) && module.course.instructorId === req.user.id);
    if (!allowed) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const orderList = Array.isArray(req.body) ? req.body : [];
    if (orderList.length === 0) {
      return res.json({ ok: true });
    }

    const ids = orderList.map((item) => Number(item.id)).filter((id) => Number.isInteger(id) && id > 0);
    const existing = await prisma.courseModule.findMany({
      where: { courseId: module.courseId, id: { in: ids } },
      select: { id: true },
    });
    if (existing.length !== ids.length) {
      return errorResponse(res, 400, "INVALID_ORDER", "Invalid module order list");
    }

    await prisma.$transaction(
      orderList.map((item, index) => {
        const orderIndex = Number.isFinite(Number(item.orderIndex)) ? Number(item.orderIndex) : index + 1;
        return prisma.courseModule.update({
          where: { id: Number(item.id) },
          data: { order: orderIndex },
        });
      })
    );

    return res.json({ ok: true });
  } catch (err) {
    console.error("[module-reorder]", err);
    return errorResponse(res, 500, "REORDER_FAILED", "Failed to reorder modules");
  }
};

exports.reorderModuleItems = async (req, res) => {
  const moduleId = Number(req.params.moduleId);
  if (!Number.isInteger(moduleId) || moduleId <= 0) {
    return errorResponse(res, 400, "INVALID_MODULE_ID", "moduleId must be a positive integer");
  }

  try {
    const module = await prisma.courseModule.findUnique({
      where: { id: moduleId },
      select: { id: true, course: { select: { instructorId: true } } },
    });
    if (!module) {
      return errorResponse(res, 404, "MODULE_NOT_FOUND", "Module not found");
    }

    const allowed =
      isAdmin(req.user.role) ||
      (isInstructor(req.user.role) && module.course.instructorId === req.user.id);
    if (!allowed) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const orderList = Array.isArray(req.body) ? req.body : [];
    if (orderList.length === 0) {
      return res.json({ ok: true });
    }

    const ids = orderList.map((item) => Number(item.id)).filter((id) => Number.isInteger(id) && id > 0);
    const existing = await prisma.courseContentItem.findMany({
      where: { moduleId, id: { in: ids } },
      select: { id: true },
    });
    if (existing.length !== ids.length) {
      return errorResponse(res, 400, "INVALID_ORDER", "Invalid item order list");
    }

    await prisma.$transaction(
      orderList.map((item, index) => {
        const orderIndex = Number.isFinite(Number(item.orderIndex)) ? Number(item.orderIndex) : index + 1;
        return prisma.courseContentItem.update({
          where: { id: Number(item.id) },
          data: { order: orderIndex },
        });
      })
    );

    return res.json({ ok: true });
  } catch (err) {
    console.error("[item-reorder]", err);
    return errorResponse(res, 500, "REORDER_FAILED", "Failed to reorder items");
  }
};

exports.postItemProgress = async (req, res) => {
  const itemId = Number(req.params.itemId);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return errorResponse(res, 400, "INVALID_ITEM_ID", "itemId must be a positive integer");
  }

  try {
    if (!isStudent(req.user.role)) {
      return errorResponse(res, 403, "FORBIDDEN", "Access denied");
    }

    const item = await prisma.courseContentItem.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        accessStart: true,
        accessEnd: true,
        accessGroup: true,
        passwordHash: true,
        module: { select: { courseId: true } },
      },
    });
    if (!item) {
      return errorResponse(res, 404, "ITEM_NOT_FOUND", "Item not found");
    }

    const courseId = item.module.courseId;
    const enrollment = await getEnrollment(req.user.id, courseId);
    if (!enrollment) {
      return errorResponse(res, 403, "NOT_ENROLLED", "You are not enrolled in this course");
    }

    const prereqCheck = await checkPrerequisites(req.user.id, courseId);
    if (!prereqCheck.ok) {
      return errorResponse(res, 403, "PREREQUISITES_NOT_MET", "Complete prerequisites to access this course", {
        missingCourseIds: prereqCheck.missing,
      });
    }

    const unlocked = await hasValidItemUnlock(req.user.id, itemId);
    const lockStatus = determineItemLock(item, new Date(), unlocked, enrollment.groupName);
    if (lockStatus.locked) {
      return errorResponse(res, 403, "ITEM_LOCKED", "Item is locked", lockStatus);
    }

    const status = typeof req.body.status === "string" ? req.body.status.toUpperCase() : "DONE";
    const completedAt = status === "DONE" ? new Date() : null;

    await prisma.contentItemProgress.upsert({
      where: { userId_itemId: { userId: req.user.id, itemId } },
      update: { completedAt },
      create: { userId: req.user.id, itemId, completedAt },
    });

    const totalItems = await prisma.courseContentItem.count({
      where: { module: { courseId } },
    });
    const completedCount = await prisma.contentItemProgress.count({
      where: { userId: req.user.id, item: { module: { courseId } }, completedAt: { not: null } },
    });
    const percent = totalItems > 0 ? Math.round((completedCount / totalItems) * 10000) / 100 : 0;
    const progressCompletedAt = totalItems > 0 && completedCount >= totalItems ? new Date() : null;

    const progress = await prisma.courseProgress.upsert({
      where: { userId_courseId: { userId: req.user.id, courseId } },
      update: { progressPercent: percent, completedAt: progressCompletedAt },
      create: { userId: req.user.id, courseId, progressPercent: percent, completedAt: progressCompletedAt },
    });

    return res.json({
      ok: true,
      progress,
    });
  } catch (err) {
    console.error("[item-progress]", err);
    return errorResponse(res, 500, "PROGRESS_UPDATE_FAILED", "Failed to update progress");
  }
};

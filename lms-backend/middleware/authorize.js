const normalizeRole = (role) => {
  if (!role || typeof role !== "string") return "";
  const normalized = role.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (normalized === "SUPER_ADMIN") return "ADMIN";
  if (normalized === "ASSISTANT") return "INSTRUCTOR";
  return normalized;
};

const isAdmin = (role) => normalizeRole(role) === "ADMIN";

const getCourseOwnerIds = (course) => {
  const candidates = [course?.instructorId];
  return candidates.filter((id) => Number.isInteger(id) && id > 0);
};

const authorizeInstructorForCourse = async (req, prisma, courseId) => {
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return {
      ok: false,
      status: 400,
      body: { error: "Missing or invalid courseId", code: "MISSING_ID" },
    };
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { id: true, instructorId: true, title: true },
  });
  if (!course) {
    return { ok: false, status: 404, body: { error: "Course not found", code: "NOT_FOUND" } };
  }

  const role = normalizeRole(req.user?.role);
  if (isAdmin(role)) {
    return { ok: true, course };
  }

  if (role !== "INSTRUCTOR") {
    return { ok: false, status: 403, body: { error: "Forbidden", code: "FORBIDDEN_ROLE" } };
  }

  const ownerIds = getCourseOwnerIds(course);
  if (!ownerIds.includes(req.user.id)) {
    return {
      ok: false,
      status: 403,
      body: { error: "Forbidden", code: "FORBIDDEN_OWNERSHIP" },
    };
  }

  return { ok: true, course };
};

const authorizeInstructorForExam = async (req, prisma, examId) => {
  if (!Number.isInteger(examId) || examId <= 0) {
    return {
      ok: false,
      status: 400,
      body: { error: "Missing or invalid examId", code: "MISSING_ID" },
    };
  }

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: {
      id: true,
      courseId: true,
      course: { select: { instructorId: true } },
    },
  });
  if (!exam) {
    return { ok: false, status: 404, body: { error: "Exam not found", code: "NOT_FOUND" } };
  }

  const role = normalizeRole(req.user?.role);
  if (isAdmin(role)) {
    return { ok: true, exam };
  }

  if (role !== "INSTRUCTOR") {
    return { ok: false, status: 403, body: { error: "Forbidden", code: "FORBIDDEN_ROLE" } };
  }

  const ownerIds = getCourseOwnerIds(exam.course || {});
  if (!ownerIds.includes(req.user.id)) {
    return {
      ok: false,
      status: 403,
      body: { error: "Forbidden", code: "FORBIDDEN_OWNERSHIP" },
    };
  }

  return { ok: true, exam };
};

module.exports = {
  normalizeRole,
  isAdmin,
  authorizeInstructorForCourse,
  authorizeInstructorForExam,
};

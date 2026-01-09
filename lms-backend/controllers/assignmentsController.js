const fs = require('fs');
const path = require('path');
const prisma = require('../prisma/client');

const getAssignmentUploadDir = (assignmentId, studentId) =>
  path.join(__dirname, '..', 'uploads', 'assignments', String(assignmentId), String(studentId));

const createAssignment = async (req, res) => {
  try {
    const courseId = Number(req.body.courseId);
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const description =
      typeof req.body.description === 'string' ? req.body.description.trim() : null;
    const dueAtRaw = req.body.dueAt ?? null;
    const dueAt = dueAtRaw ? new Date(dueAtRaw) : null;

    if (!Number.isInteger(courseId) || courseId <= 0) {
      return res.status(400).json({ error: 'courseId must be an integer > 0' });
    }
    if (!title) {
      return res.status(400).json({ error: 'title is required and must be non-empty' });
    }
    if (dueAt && Number.isNaN(dueAt.getTime())) {
      return res.status(400).json({ error: 'dueAt must be a valid date' });
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, instructorId: true },
    });

    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }
    if (req.user.role !== 'ADMIN' && course.instructorId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: course does not belong to you' });
    }

    const created = await prisma.assignment.create({
      data: {
        courseId,
        title,
        description,
        dueAt,
      },
      select: {
        id: true,
        courseId: true,
        title: true,
        description: true,
        dueAt: true,
        createdAt: true,
      },
    });

    return res.status(201).json(created);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create assignment' });
  }
};

const listAssignments = async (req, res) => {
  try {
    const courseIdParam = req.query.courseId ? Number(req.query.courseId) : null;
    if (courseIdParam !== null && (!Number.isInteger(courseIdParam) || courseIdParam <= 0)) {
      return res.status(400).json({ error: 'courseId must be an integer > 0' });
    }

    if (req.user.role === 'INSTRUCTOR' || req.user.role === 'ADMIN') {
      let courseIds = [];
      if (req.user.role === 'ADMIN') {
        // Admin can see for any course, or we can fetch all courses. 
        // For simplicity, if courseIdParam is passed, we check if it exists.
        // If not passed, we might return ALL assignments or just return [] to avoid overload?
        // Let's defer to the filter logic below.
        if (courseIdParam) {
          courseIds = [courseIdParam];
        } else {
          // Fetch all course IDs or handle appropriately. 
          // To match existing logic, let's fetch all courses if ADMIN
          const allCourses = await prisma.course.findMany({ select: { id: true } });
          courseIds = allCourses.map(c => c.id);
        }
      } else {
        // INSTRUCTOR logic
        const instructorCourses = await prisma.course.findMany({
          where: { instructorId: req.user.id },
          select: { id: true },
        });
        courseIds = instructorCourses.map((c) => c.id);
      }
      if (courseIds.length === 0) return res.json([]);
      // If ADMIN, we don't need to check if courseIds includes courseIdParam strictly if we fetched all, but logic holds.
      if (req.user.role !== 'ADMIN' && courseIdParam && !courseIds.includes(courseIdParam)) {
        return res.status(403).json({ error: 'Access denied: course does not belong to you' });
      }
      const assignments = await prisma.assignment.findMany({
        where: { courseId: courseIdParam ?? { in: courseIds } },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          courseId: true,
          title: true,
          description: true,
          dueAt: true,
          createdAt: true,
        },
      });
      return res.json(assignments);
    }

    if (req.user.role === 'STUDENT') {
      const enrollments = await prisma.enrollment.findMany({
        where: { userId: req.user.id },
        select: { courseId: true },
      });
      const enrolledIds = enrollments.map((e) => e.courseId);
      let where = {};
      if (enrolledIds.length > 0) {
        if (courseIdParam && !enrolledIds.includes(courseIdParam)) {
          return res.status(403).json({ error: 'Access denied: not enrolled in this course' });
        }
        where = { courseId: courseIdParam ?? { in: enrolledIds } };
      } else if (courseIdParam) {
        where = { courseId: courseIdParam };
      } else {
        return res.json([]);
      }

      const assignments = await prisma.assignment.findMany({
        where,
        orderBy: { id: 'asc' },
        select: {
          id: true,
          courseId: true,
          title: true,
          description: true,
          dueAt: true,
          createdAt: true,
          submissions: {
            where: { studentId: req.user.id },
            select: { id: true },
          },
        },
      });
      const shaped = assignments.map((a) => ({
        id: a.id,
        courseId: a.courseId,
        title: a.title,
        description: a.description,
        dueAt: a.dueAt,
        createdAt: a.createdAt,
        submitted: a.submissions.length > 0,
      }));
      return res.json(shaped);
    }

    return res.status(403).json({ error: 'Access denied' });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch assignments' });
  }
};

const loadAssignmentForSubmission = async (req, res, next) => {
  try {
    const assignmentId = Number(req.params.id);
    if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
      return res.status(400).json({ error: 'assignmentId must be an integer > 0' });
    }

    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      select: { id: true, courseId: true },
    });
    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found' });
    }

    const existing = await prisma.assignmentSubmission.findFirst({
      where: { assignmentId, studentId: req.user.id },
      select: { id: true },
    });
    if (existing) {
      return res.status(409).json({ error: 'Already submitted' });
    }

    req.assignment = assignment;
    return next();
  } catch (error) {
    return res.status(500).json({ error: 'Failed to validate assignment' });
  }
};

const createAssignmentSubmission = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'file is required' });
    }

    const assignmentId = req.assignment.id;
    const studentId = req.user.id;
    const relativePath = path.join(
      'uploads',
      'assignments',
      String(assignmentId),
      String(studentId),
      req.file.filename
    );

    const created = await prisma.assignmentSubmission.create({
      data: {
        assignmentId,
        studentId,
        filePath: relativePath,
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
      },
      select: { id: true },
    });

    return res.status(201).json({ ok: true, submissionId: created.id });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to submit assignment' });
  }
};

const listAssignmentSubmissions = async (req, res) => {
  try {
    const assignmentId = Number(req.params.id);
    if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
      return res.status(400).json({ error: 'assignmentId must be an integer > 0' });
    }

    const assignment = await prisma.assignment.findUnique({
      where: { id: assignmentId },
      select: { id: true, course: { select: { instructorId: true } } },
    });

    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found' });
    }
    if (req.user.role !== 'ADMIN' && assignment.course.instructorId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: course does not belong to you' });
    }

    const submissions = await prisma.assignmentSubmission.findMany({
      where: { assignmentId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        fileName: true,
        student: { select: { email: true } },
      },
    });

    const shaped = submissions.map((s) => ({
      submissionId: s.id,
      studentEmail: s.student?.email ?? '',
      uploadedAt: s.createdAt,
      fileName: s.fileName,
    }));

    return res.json(shaped);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch submissions' });
  }
};

const downloadAssignmentSubmission = async (req, res) => {
  try {
    const submissionId = Number(req.params.submissionId);
    if (!Number.isInteger(submissionId) || submissionId <= 0) {
      return res.status(400).json({ error: 'submissionId must be an integer > 0' });
    }

    const submission = await prisma.assignmentSubmission.findUnique({
      where: { id: submissionId },
      select: {
        id: true,
        filePath: true,
        fileName: true,
        assignment: { select: { course: { select: { instructorId: true } } } },
      },
    });

    if (!submission) {
      return res.status(404).json({ error: 'Submission not found' });
    }
    if (req.user.role !== 'ADMIN' && submission.assignment.course.instructorId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: course does not belong to you' });
    }

    const absolutePath = path.resolve(__dirname, '..', submission.filePath);
    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ error: 'File not found' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${submission.fileName}"`);
    return res.sendFile(absolutePath);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to download submission' });
  }
};

module.exports = {
  createAssignment,
  listAssignments,
  loadAssignmentForSubmission,
  createAssignmentSubmission,
  listAssignmentSubmissions,
  downloadAssignmentSubmission,
  getAssignmentUploadDir,
};

/*
TEST CHECKLIST:
1) Instructor creates assignment; student sees it.
2) Student uploads PDF; second upload returns 409.
3) Instructor lists submissions; downloads PDF.
4) Analytics endpoint returns correct totals (attempts, avg, per-question rates).
5) CSV export downloads and opens.
6) Attempt PDF downloads and shows answers.
*/

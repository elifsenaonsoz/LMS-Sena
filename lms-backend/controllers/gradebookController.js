const prisma = require('../prisma/client');
const { authorizeInstructorForCourse, authorizeInstructorForExam } = require('../middleware/authorize');
const XLSX = require('xlsx');

const getCourseGradebook = async (req, res) => {
  const courseIdParam = req.params.courseId;
  if (courseIdParam === undefined || courseIdParam === null || courseIdParam === '') {
    return res.status(400).json({ error: 'courseId is required', code: 'MISSING_ID' });
  }
  const courseId = Number(courseIdParam);
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return res.status(400).json({ error: 'courseId must be an integer > 0', code: 'INVALID_ID' });
  }
  const authz = await authorizeInstructorForCourse(req, prisma, courseId);
  if (!authz.ok) return res.status(authz.status).json(authz.body);
  const course = authz.course;

  const enrollments = await prisma.enrollment.findMany({
    where: { courseId },
    select: { user: { select: { id: true, name: true, email: true } } },
  });

  if (!prisma.gradeItem) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[gradebook] GradeItem model missing; returning empty gradebook.');
    }
    const students = enrollments.map((e) => ({
      id: e.user.id,
      name: e.user.name,
      email: e.user.email,
    }));
    return res.json({ courseId, courseTitle: course.title, items: [], students, entries: [] });
  }

  let gradeItems = null;
  try {
    gradeItems = await prisma.gradeItem.findMany({
      where: { courseId },
      include: { entries: true },
      orderBy: { id: 'asc' },
    });
  } catch (error) {
    const message = typeof error?.message === 'string' ? error.message : '';
    const isSchemaMismatch =
      error?.code === 'P2021' ||
      error?.code === 'P2022' ||
      message.includes('Unknown arg `entries`');
    if (!isSchemaMismatch) throw error;
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[gradebook] Falling back to empty gradebook due to schema mismatch.');
    }
    gradeItems = [];
  }

  const students = enrollments.map((e) => ({
    id: e.user.id,
    name: e.user.name,
    email: e.user.email,
  }));

  const items = gradeItems.map((item) => ({
    id: item.id,
    name: item.name,
    maxPoints: item.maxPoints,
    weight: item.weight,
    examId: item.examId,
  }));

  const entries = gradeItems.flatMap((item) =>
    item.entries.map((entry) => ({
      gradeItemId: item.id,
      userId: entry.userId,
      pointsEarned: entry.pointsEarned,
      status: entry.status,
      feedback: entry.feedback,
    }))
  );

  return res.json({ courseId, courseTitle: course.title, items, students, entries });
};

const getExamGradebook = async (req, res) => {
  const examIdParam = req.params.examId;
  if (examIdParam === undefined || examIdParam === null || examIdParam === '') {
    return res.status(400).json({ error: 'examId is required', code: 'MISSING_ID' });
  }
  const examId = Number(examIdParam);
  if (!Number.isInteger(examId) || examId <= 0) {
    return res.status(400).json({ error: 'examId must be an integer > 0', code: 'INVALID_ID' });
  }
  const authz = await authorizeInstructorForExam(req, prisma, examId);
  if (!authz.ok) return res.status(authz.status).json(authz.body);
  const exam = authz.exam;

  if (!prisma.gradeItem) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[gradebook] GradeItem model missing; returning empty exam gradebook.');
    }
    return res.json({ examId, examTitle: exam.title, items: [], students: [], entries: [] });
  }

  let gradeItem = null;
  try {
    gradeItem = await prisma.gradeItem.findFirst({
      where: { examId },
      include: { entries: true },
    });
  } catch (error) {
    const message = typeof error?.message === 'string' ? error.message : '';
    const isSchemaMismatch =
      error?.code === 'P2021' ||
      error?.code === 'P2022' ||
      message.includes('Unknown arg `entries`');
    if (!isSchemaMismatch) throw error;
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[gradebook] Falling back to empty exam gradebook due to schema mismatch.');
    }
    gradeItem = null;
  }

  if (!gradeItem) {
    return res.json({ examId, examTitle: exam.title, items: [], students: [], entries: [] });
  }

  const students = await prisma.user.findMany({
    where: { enrollments: { some: { courseId: exam.courseId } } },
    select: { id: true, name: true, email: true },
  });

  return res.json({
    examId,
    examTitle: exam.title,
    items: [
      {
        id: gradeItem.id,
        name: gradeItem.name,
        maxPoints: gradeItem.maxPoints,
        weight: gradeItem.weight,
      },
    ],
    students,
    entries: gradeItem.entries.map((entry) => ({
      gradeItemId: gradeItem.id,
      userId: entry.userId,
      pointsEarned: entry.pointsEarned,
      status: entry.status,
      feedback: entry.feedback,
    })),
  });
};

/**
 * Export course gradebook as Excel file
 */
const exportCourseGradebook = async (req, res) => {
  const courseIdParam = req.params.courseId;
  if (!courseIdParam) {
    return res.status(400).json({ error: 'courseId is required' });
  }
  const courseId = Number(courseIdParam);
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return res.status(400).json({ error: 'courseId must be an integer > 0' });
  }

  const authz = await authorizeInstructorForCourse(req, prisma, courseId);
  if (!authz.ok) return res.status(authz.status).json(authz.body);
  const course = authz.course;

  // Get enrollments
  const enrollments = await prisma.enrollment.findMany({
    where: { courseId },
    select: { user: { select: { id: true, name: true, email: true } } },
  });

  // Get grade items and entries
  let gradeItems = [];
  try {
    if (prisma.gradeItem) {
      gradeItems = await prisma.gradeItem.findMany({
        where: { courseId },
        include: { entries: true },
        orderBy: { id: 'asc' },
      });
    }
  } catch (err) {
    // Schema mismatch, continue with empty
  }

  // Build spreadsheet data
  const headers = ['Student Name', 'Email'];
  gradeItems.forEach((item) => {
    headers.push(`${item.name} (/${item.maxPoints})`);
  });
  headers.push('Total', 'Percentage');

  const rows = enrollments.map((enrollment) => {
    const student = enrollment.user;
    const row = [student.name, student.email];
    let total = 0;
    let maxTotal = 0;

    gradeItems.forEach((item) => {
      const entry = item.entries.find((e) => e.userId === student.id);
      const points = entry?.pointsEarned ?? '';
      row.push(points);
      if (typeof points === 'number') {
        total += points;
      }
      maxTotal += item.maxPoints;
    });

    row.push(total);
    row.push(maxTotal > 0 ? `${Math.round((total / maxTotal) * 100)}%` : '—');
    return row;
  });

  // Create workbook
  const wb = XLSX.utils.book_new();
  const wsData = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Auto-size columns
  ws['!cols'] = headers.map(() => ({ wch: 15 }));

  XLSX.utils.book_append_sheet(wb, ws, 'Gradebook');

  // Generate buffer
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  // Send response
  const filename = `gradebook_${course.title.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
};

module.exports = {
  getCourseGradebook,
  getExamGradebook,
  exportCourseGradebook,
};


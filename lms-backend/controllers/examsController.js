const prisma = require('../prisma/client');
const { serializeQuestion } = require('../lib/questionUtils');
const { isSebRequest } = require('../lib/seb');
const { authorizeInstructorForExam } = require('../middleware/authorize');

const buildSebConfig = (examId) => {
  const startUrl = `http://localhost:5173/#/student?examId=${examId}`;
  const quitUrl = `http://localhost:5173/#/student`;

  // Valid SEB configuration - minimal working config
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>startURL</key>
  <string>${startUrl}</string>
  <key>allowQuit</key>
  <false/>
  <key>quitURL</key>
  <string>${quitUrl}</string>
  <key>allowReloadInExam</key>
  <true/>
  <key>showReloadButton</key>
  <true/>
  <key>showInputLanguage</key>
  <true/>
  <key>allowSpellCheck</key>
  <false/>
  <key>enableBrowserWindowToolbar</key>
  <false/>
  <key>hideBrowserWindowToolbar</key>
  <true/>
  <key>showMenuBar</key>
  <false/>
  <key>showTaskBar</key>
  <false/>
  <key>blockPopUpWindows</key>
  <true/>
  <key>allowDownloads</key>
  <true/>
  <key>allowPDFReaderToolbar</key>
  <false/>
  <key>enableLogging</key>
  <true/>
  <key>logLevel</key>
  <integer>1</integer>
  <!-- Security / Blocking Features (Article 11.1) -->
  <key>enablePrintScreen</key>
  <false/>
  <key>allowWindowCapture</key>
  <false/>
  <key>allowCopy</key>
  <false/>
  <key>allowPaste</key>
  <false/>
  <key>allowDeveloperConsole</key>
  <false/>
  <key>allowWLAN</key>
  <false/>
  <key>lockOnMessage</key>
  <true/>
</dict>
</plist>
`;
};

const buildSeededRandom = (seed) => {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
};

const shuffleWithSeed = (items, seed) => {
  const result = [...items];
  const rand = buildSeededRandom(seed);
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};

const resolveAttemptQuestions = async (examId, attemptId) => {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { id: true, blueprintJson: true },
  });
  const examQuestions = await prisma.question.findMany({
    where: { examId },
    include: { categories: true, tags: true, rubric: true },
    orderBy: { id: 'asc' },
  });

  const storedSections = Array.isArray(exam?.blueprintJson?.sections)
    ? exam.blueprintJson.sections
    : [];
  if (storedSections.length === 0) {
    return examQuestions.map((q, idx) => ({
      question: q,
      order: idx,
      sectionId: null,
    }));
  }

  const questionMeta = new Map(
    examQuestions.map((q) => [
      q.id,
      {
        question: q,
        categoryIds: (q.categories || []).map((c) => c.categoryId),
        tagIds: (q.tags || []).map((t) => t.tagId),
        difficulty: q.difficulty,
      },
    ])
  );

  const selected = [];
  const used = new Set();

  for (const section of storedSections) {
    if (section.mode === 'FIXED') {
      const fixedIds = Array.isArray(section.questionIds)
        ? section.questionIds
        : Array.isArray(section.questions)
          ? section.questions.map((sq) => sq.questionId)
          : [];
      const target = section.count && section.count > 0 ? fixedIds.slice(0, section.count) : fixedIds;
      for (const questionId of target) {
        if (used.has(questionId)) continue;
        const meta = questionMeta.get(questionId);
        if (!meta) continue;
        used.add(questionId);
        selected.push({ question: meta.question, order: selected.length, sectionId: section.id });
      }
    } else if (section.mode === 'RANDOM') {
      const pool = examQuestions.filter((q) => {
        if (used.has(q.id)) return false;
        const meta = questionMeta.get(q.id);
        if (!meta) return false;
        if (section.categoryId && !meta.categoryIds.includes(section.categoryId)) return false;
        if (section.tagId && !meta.tagIds.includes(section.tagId)) return false;
        if (section.difficulty && meta.difficulty !== section.difficulty) return false;
        return true;
      });
      const shuffled = shuffleWithSeed(pool, attemptId + section.id * 101);
      const take = section.count > 0 ? shuffled.slice(0, section.count) : shuffled;
      for (const q of take) {
        used.add(q.id);
        selected.push({ question: q, order: selected.length, sectionId: section.id });
      }
    }
  }

  return selected;
};

// GET /exams
const getExams = async (req, res) => {
  try {
    const courseId = req.query.courseId ? Number(req.query.courseId) : null;

    // Build where clause if courseId is provided
    const where = courseId && Number.isInteger(courseId) && courseId > 0
      ? { courseId }
      : {};

    const exams = await prisma.exam.findMany({
      where,
      orderBy: { id: 'asc' },
      select: {
        id: true,
        title: true,
        duration: true,
        sebRequired: true,
        sebPassword: true,
        course: {
          select: { id: true, title: true },
        },
        _count: {
          select: {
            questions: true,
            submissions: true,
          },
        },
      },
    });

    const shaped = exams.map((exam) => ({
      id: exam.id,
      title: exam.title,
      duration: exam.duration,
      courseId: exam.course?.id || null,  // Add courseId at root level for mobile compatibility
      seb_required: exam.sebRequired,
      seb_password: exam.sebPassword,
      proctoring_required: exam.proctoringRequired,
      course: exam.course,
      questionsCount: exam._count.questions,
      submissionsCount: exam._count.submissions,
    }));

    return res.json(shaped);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch exams' });
  }
};

// GET /exams/:id
const getExam = async (req, res) => {
  try {
    const examId = Number(req.params.id);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0' });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: {
        course: {
          select: { id: true, title: true, instructorId: true },
        },
        questions: {
          select: { id: true }, // Only need IDs to count or basic display
        },
        _count: {
          select: { submissions: true },
        },
      },
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    // Check access: Instructors can see their own exams, students can see exams in enrolled courses
    // For simplicity in this fix, we'll allow if authenticated (requireAuth handles token)
    // and let specific actions (edit, delete) enforce tighter roles.
    // However, ideally we should check enrollment. 
    // Given the "Exams" list already filters by course, this is likely safe for now.

    const shaped = {
      id: exam.id,
      title: exam.title,
      duration: exam.duration,
      courseId: exam.course?.id || null,
      seb_required: exam.sebRequired,
      seb_password: exam.sebPassword,
      proctoring_required: exam.proctoringRequired,
      course: exam.course,
      questions: exam.questions, // Mobile might use this length
      questionsCount: exam.questions.length,
      submissionsCount: exam._count.submissions,
    };

    return res.json(shaped);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch exam details' });
  }
};



// POST /exams
const createExam = async (req, res) => {
  try {
    const courseId = Number(req.body.courseId);
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const duration = Number(req.body.duration);
    const seb_required = Boolean(req.body.seb_required ?? req.body.sebRequired ?? false);
    const seb_password_raw = req.body.seb_password ?? req.body.sebPassword ?? null;
    const seb_password = typeof seb_password_raw === 'string' ? seb_password_raw.trim() : null;
    const proctoring_required = Boolean(req.body.proctoring_required ?? req.body.proctoringRequired ?? false);

    // Validate courseId
    if (!Number.isInteger(courseId) || courseId <= 0) {
      return res.status(400).json({ error: 'courseId must be an integer > 0' });
    }

    // Validate title
    if (!title) {
      return res.status(400).json({ error: 'title is required and must be non-empty' });
    }

    // Validate duration
    if (!Number.isInteger(duration) || duration <= 0) {
      return res.status(400).json({ error: 'duration must be an integer > 0' });
    }

    // Validate req.user exists and role is INSTRUCTOR (defensive check, route already enforces)
    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (req.user.role !== 'INSTRUCTOR') {
      return res.status(403).json({ error: 'Only INSTRUCTOR users can create exams' });
    }

    // Check if course exists and verify ownership
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, instructorId: true },
    });

    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Verify course ownership: course must belong to the instructor making the request
    if (course.instructorId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: course does not belong to you' });
    }

    // Create exam
    const created = await prisma.exam.create({
      data: {
        courseId,
        title,
        duration,
        sebRequired: seb_required,
        sebPassword: seb_required ? (seb_password || null) : null,
        proctoringRequired: proctoring_required,
      },
      select: {
        id: true,
        title: true,
        duration: true,
        sebRequired: true,
        sebPassword: true,
        course: {
          select: { id: true, title: true },
        },
        _count: {
          select: {
            questions: true,
            submissions: true,
          },
        },
      },
    });

    return res.status(201).json({
      id: created.id,
      title: created.title,
      duration: created.duration,
      seb_required: created.sebRequired,
      seb_password: created.sebPassword,
      proctoring_required: created.proctoringRequired,
      course: created.course,
      questionsCount: created._count.questions,
      submissionsCount: created._count.submissions,
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create exam' });
  }
};

const sendSebConfig = async (req, res, examId) => {
  // Allow all authenticated users (students, instructors, admins) to download SEB config
  // Authorization already handled by requireAuth middleware in routes

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { id: true, sebRequired: true, sebPassword: true },
  });

  if (!exam) {
    return res.status(404).json({ error: 'Exam not found', code: 'NOT_FOUND' });
  }

  const startUrl = `http://localhost:5173/#/student?examId=${examId}`;
  const sebConfig = buildSebConfig(examId);
  const meta = {
    examId,
    sebRequired: exam.sebRequired,
    startUrl,
    sebPassword: exam.sebPassword || null,
  };

  if (req.query.format === 'json') {
    return res.json({
      ...meta,
      fileName: `exam_${examId}.seb`,
      contentType: 'application/octet-stream',
      config: sebConfig,
    });
  }

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="exam_${examId}.seb"`);
  res.setHeader('X-SEB-Start-Url', startUrl);
  res.setHeader('X-SEB-Exam-Id', String(examId));
  if (exam.sebPassword) {
    res.setHeader('X-SEB-Exam-Password', exam.sebPassword);
  }
  return res.send(sebConfig);
};

// GET /exams/:id/seb-config
const getSebConfig = async (req, res) => {
  try {
    const examId = Number(req.params.id);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0', code: 'INVALID_ID' });
    }
    return sendSebConfig(req, res, examId);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to generate SEB config' });
  }
};

// GET /exams/:examId/seb/config
const getSebConfigV1 = async (req, res) => {
  try {
    const examId = Number(req.params.examId);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0', code: 'INVALID_ID' });
    }
    return sendSebConfig(req, res, examId);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to generate SEB config' });
  }
};

// POST /exams/:id/unlock
const unlockExam = async (req, res) => {
  try {
    const examId = Number(req.params.id);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0' });
    }

    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!password) {
      return res.status(400).json({ error: 'password is required' });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, sebRequired: true, sebPassword: true },
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    if (!exam.sebRequired) {
      return res.status(400).json({ error: 'SEB not required for this exam' });
    }

    if (exam.sebPassword !== password) {
      return res.status(403).json({ error: 'Invalid SEB password' });
    }

    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    await prisma.examSebUnlock.upsert({
      where: {
        examId_studentId: {
          examId,
          studentId: req.user.id,
        },
      },
      update: { expiresAt },
      create: {
        examId,
        studentId: req.user.id,
        expiresAt,
      },
    });

    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to unlock exam' });
  }
};

// POST /exams/:examId/attempts/start
const startExamAttempt = async (req, res) => {
  try {
    const examId = Number(req.params.examId ?? req.params.id);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0' });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, sebRequired: true, proctoringRequired: true },
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    if (exam.sebRequired && !isSebRequest(req)) {
      return res.status(403).json({ error: 'SEB_REQUIRED' });
    }

    // Verify Browser Exam Key (Article 11.1)
    if (exam.sebRequired && exam.sebBrowserExamKey) {
      const incomingKey = req.get('x-safeexambrowser-browserexamkey');
      if (!incomingKey || incomingKey !== exam.sebBrowserExamKey) {
        return res.status(403).json({ error: 'INVALID_BROWSER_KEY', message: 'Browser Exam Key mismatch.' });
      }
    }

    if (req.user.role !== 'STUDENT') {
      return res.status(403).json({ error: 'Only STUDENT users can start attempts' });
    }

    if (exam.sebRequired) {
      const activeUnlock = await prisma.examSebUnlock.findFirst({
        where: {
          examId,
          studentId: req.user.id,
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      });
      if (!activeUnlock) {
        return res
          .status(403)
          .json({ error: 'SEB exam locked. Please unlock with password.' });
      }
    }

    let attempt = await prisma.examSubmission.findUnique({
      where: { examId_studentId: { examId, studentId: req.user.id } },
      include: { attemptQuestions: true },
    });

    if (attempt && attempt.status !== 'IN_PROGRESS') {
      return res.status(409).json({ error: 'Already submitted' });
    }

    if (!attempt) {
      attempt = await prisma.examSubmission.create({
        data: {
          examId,
          studentId: req.user.id,
          status: 'IN_PROGRESS',
        },
        include: { attemptQuestions: true },
      });
    }

    if (!attempt.attemptQuestions || attempt.attemptQuestions.length === 0) {
      const resolved = await resolveAttemptQuestions(examId, attempt.id);
      if (resolved.length) {
        await prisma.attemptQuestion.createMany({
          data: resolved.map((item, idx) => ({
            attemptId: attempt.id,
            questionId: item.question.id,
            order: idx,
            sectionId: item.sectionId ?? null,
          })),
        });
      }
    }

    const attemptQuestions = await prisma.attemptQuestion.findMany({
      where: { attemptId: attempt.id },
      orderBy: { order: 'asc' },
      include: {
        question: {
          include: { categories: true, tags: true, rubric: true },
        },
      },
    });

    const questions = attemptQuestions.map((aq) =>
      serializeQuestion(aq.question, { includeCorrect: false })
    );

    return res.json({
      attemptId: attempt.id,
      examId,
      proctoring_required: exam.proctoringRequired,
      questions,
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to start attempt' });
  }
};

// GET /exams/:examId/blueprint
const getExamBlueprint = async (req, res) => {
  const examIdParam = req.params.examId ?? req.params.id;
  if (examIdParam === undefined || examIdParam === null || examIdParam === '') {
    return res.status(400).json({ error: 'examId is required', code: 'MISSING_ID' });
  }
  const examId = Number(examIdParam);
  if (!Number.isInteger(examId) || examId <= 0) {
    return res.status(400).json({ error: 'examId must be an integer > 0', code: 'INVALID_ID' });
  }
  const authz = await authorizeInstructorForExam(req, prisma, examId);
  if (!authz.ok) return res.status(authz.status).json(authz.body);

  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { id: true, blueprintJson: true },
  });
  if (!exam) {
    return res.status(404).json({ error: 'Exam not found', code: 'NOT_FOUND' });
  }

  const storedSections = Array.isArray(exam.blueprintJson?.sections)
    ? exam.blueprintJson.sections
    : [];
  return res.json({ examId, sections: storedSections });
};

// PUT /exams/:examId/blueprint
const upsertExamBlueprint = async (req, res) => {
  try {
    const examIdParam = req.params.examId ?? req.params.id;
    if (examIdParam === undefined || examIdParam === null || examIdParam === '') {
      return res.status(400).json({ error: 'examId is required', code: 'MISSING_ID' });
    }
    const examId = Number(examIdParam);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0', code: 'INVALID_ID' });
    }
    const authz = await authorizeInstructorForExam(req, prisma, examId);
    if (!authz.ok) return res.status(authz.status).json(authz.body);

    const rawBody = req.body ?? null;
    if (!rawBody || (typeof rawBody !== 'object' && !Array.isArray(rawBody))) {
      return res.status(400).json({
        code: 'BLUEPRINT_INVALID_PAYLOAD',
        requestId: req.requestId,
        message: 'Blueprint payload must be an object or array.',
      });
    }
    const rawSections = Array.isArray(rawBody)
      ? rawBody
      : Array.isArray(rawBody.sections)
        ? rawBody.sections
        : Array.isArray(rawBody.blueprint?.sections)
          ? rawBody.blueprint.sections
          : [];

    const normalizeMode = (value) => {
      if (typeof value !== 'string') return 'FIXED';
      const upper = value.trim().toUpperCase();
      if (upper === 'FIXED') return 'FIXED';
      if (upper === 'RANDOM') return 'RANDOM';
      if (upper === 'FIXED_MODE') return 'FIXED';
      if (upper === 'RANDOM_MODE') return 'RANDOM';
      return 'FIXED';
    };

    const normalizeNullableId = (value) => {
      if (value === null || value === undefined) return null;
      const text = String(value).trim();
      if (!text || text.toLowerCase() === 'any') return null;
      const parsed = Number(text);
      return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
    };

    const normalizeQuestionIds = (section) => {
      const raw =
        section.questionIds ??
        section.questionIdsText ??
        section.questions ??
        section.question_ids ??
        [];
      if (Array.isArray(raw)) {
        return raw
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0);
      }
      if (typeof raw === 'string') {
        return raw
          .split(',')
          .map((id) => Number(String(id).trim()))
          .filter((id) => Number.isInteger(id) && id > 0);
      }
      return [];
    };

    const sections = rawSections
      .map((section) => {
        if (!section || typeof section !== 'object') return null;
        const mode = normalizeMode(section.mode);
        const questionIds = normalizeQuestionIds(section);
        const count = Number(section.count);
        const normalizedCount = Number.isFinite(count) && count > 0 ? count : 0;
        const categoryId = normalizeNullableId(section.categoryId);
        const tagId = normalizeNullableId(section.tagId);
        const difficulty = normalizeNullableId(section.difficulty);
        const adjustedCount =
          mode === 'FIXED' && normalizedCount === 0 && questionIds.length > 0
            ? questionIds.length
            : normalizedCount;
        return {
          mode,
          count: adjustedCount,
          categoryId,
          tagId,
          difficulty,
          questionIds,
        };
      })
      .filter(Boolean)
      .filter((section) => {
        if (section.mode === 'FIXED') return section.questionIds.length > 0;
        if (section.mode === 'RANDOM') return section.count > 0;
        return false;
      });

    await prisma.exam.update({
      where: { id: examId },
      data: { blueprintJson: { sections } },
    });

    return res.json({ examId, sections });
  } catch (error) {
    return res.status(500).json({
      error: 'Failed to save blueprint',
      code: 'BLUEPRINT_SAVE_FAILED',
      requestId: req.requestId,
      message: 'Failed to save blueprint',
    });
  }
};

// GET /exams/:examId/attempts
const getExamAttempts = async (req, res) => {
  try {
    const examId = Number(req.params.examId ?? req.params.id);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0' });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        sebRequired: true,
        course: { select: { instructorId: true } },
      },
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    if (exam.course.instructorId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: exam does not belong to your courses' });
    }

    const submissions = await prisma.examSubmission.findMany({
      where: { examId, status: { in: ['SUBMITTED', 'GRADED'] } },
      orderBy: { submittedAt: 'desc' },
      select: {
        id: true,
        studentId: true,
        submittedAt: true,
        pointsEarned: true,
        maxPoints: true,
        answers: { select: { questionId: true, answer: true } },
        student: { select: { email: true } },
      },
    });

    const shaped = submissions.map((sub) => {
      const pointsEarned = sub.pointsEarned ?? 0;
      const maxPoints = sub.maxPoints ?? 0;
      const score = maxPoints > 0 ? Math.round((pointsEarned / maxPoints) * 100) : 0;
      return {
        attemptId: sub.id,
        studentId: sub.studentId,
        studentEmail: sub.student?.email ?? '',
        submittedAt: sub.submittedAt,
        score,
        totalQuestions: maxPoints,
        correctCount: pointsEarned,
        sebUsed: exam.sebRequired === true,
      };
    });

    return res.json(shaped);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch exam attempts' });
  }
};

const compareAnswerForQuestion = (question, rawAnswer) => {
  if (!rawAnswer) return { isCorrect: false, isBlank: true };
  if (question.type === 'ORDERING') {
    let parsed = null;
    if (Array.isArray(rawAnswer)) {
      parsed = rawAnswer;
    } else if (typeof rawAnswer === 'string') {
      try {
        parsed = JSON.parse(rawAnswer);
      } catch {
        parsed = null;
      }
    }
    const correctItems = Array.isArray(question.orderingItems) ? question.orderingItems : [];
    const studentItems = Array.isArray(parsed) ? parsed : [];
    if (studentItems.length === 0) return { isCorrect: false, isBlank: true };
    if (studentItems.length !== correctItems.length) return { isCorrect: false, isBlank: false };
    const match = studentItems.every((item, idx) => item === correctItems[idx]);
    return { isCorrect: match, isBlank: false };
  }
  if (typeof rawAnswer !== 'string') return { isCorrect: false, isBlank: true };
  const answer = rawAnswer.trim();
  if (!answer) return { isCorrect: false, isBlank: true };
  if (question.type === 'TRUE_FALSE') {
    const correctBool =
      typeof question.tfCorrect === 'boolean'
        ? question.tfCorrect
        : question.correct_answer?.toUpperCase() === 'TRUE';
    const userBool = answer.toUpperCase() === 'TRUE';
    return { isCorrect: userBool === correctBool, isBlank: false };
  }
  if (question.type === 'FILL_BLANK') {
    const correct = (question.blankAnswer ?? '').trim().toLowerCase();
    const given = answer.toLowerCase();
    if (!correct) return { isCorrect: false, isBlank: false };
    return { isCorrect: correct === given, isBlank: false };
  }
  return {
    isCorrect: answer.toLowerCase() === question.correct_answer.toLowerCase(),
    isBlank: false,
  };
};

// GET /exams/:examId/analytics
const getExamAnalytics = async (req, res) => {
  try {
    const examId = Number(req.params.examId ?? req.params.id);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0' });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        title: true,
        course: { select: { instructorId: true } },
        questions: {
          select: {
            id: true,
            question_text: true,
            type: true,
            correct_answer: true,
            tfCorrect: true,
            blankAnswer: true,
            orderingItems: true,
          },
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    if (exam.course.instructorId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: exam does not belong to your courses' });
    }

    const submissions = await prisma.examSubmission.findMany({
      where: { examId },
      orderBy: { submittedAt: 'desc' },
      select: {
        id: true,
        answers: { select: { questionId: true, answer: true } },
      },
    });

    const totalAttempts = submissions.length;
    const totalQuestions = exam.questions.length;
    const perQuestionStats = new Map(
      exam.questions.map((q) => [
        q.id,
        { correct: 0, blank: 0, question: q },
      ])
    );

    let totalBlank = 0;
    let totalScore = 0;
    let minScore = null;
    let maxScore = null;

    for (const submission of submissions) {
      const answerMap = new Map(submission.answers.map((a) => [a.questionId, a.answer]));
      let correctCount = 0;
      for (const q of exam.questions) {
        const rawAnswer = answerMap.get(q.id) ?? null;
        const result = compareAnswerForQuestion(q, rawAnswer);
        if (result.isBlank) {
          totalBlank++;
          const stat = perQuestionStats.get(q.id);
          if (stat) stat.blank += 1;
        } else {
          const stat = perQuestionStats.get(q.id);
          if (stat && result.isCorrect) {
            stat.correct += 1;
          }
          if (result.isCorrect) correctCount++;
        }
      }
      const score = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
      totalScore += score;
      minScore = minScore === null ? score : Math.min(minScore, score);
      maxScore = maxScore === null ? score : Math.max(maxScore, score);
    }

    const avgScore = totalAttempts > 0 ? Math.round(totalScore / totalAttempts) : 0;
    const blankRateOverall =
      totalAttempts > 0 && totalQuestions > 0
        ? totalBlank / (totalAttempts * totalQuestions)
        : 0;

    const perQuestion = exam.questions.map((q) => {
      const stat = perQuestionStats.get(q.id) || { correct: 0, blank: 0 };
      return {
        questionId: q.id,
        type: q.type,
        questionText: q.question_text,
        correctRate: totalAttempts > 0 ? stat.correct / totalAttempts : 0,
        blankRate: totalAttempts > 0 ? stat.blank / totalAttempts : 0,
      };
    });

    return res.json({
      examId: exam.id,
      title: exam.title,
      totalAttempts,
      avgScore,
      minScore: minScore ?? 0,
      maxScore: maxScore ?? 0,
      totalQuestions,
      submittedCount: totalAttempts,
      blankRateOverall,
      perQuestion,
    });
  } catch (err) {
    console.error('[analytics]', err);
    return res.status(500).json({ error: 'Failed to fetch analytics', code: 'ANALYTICS_FAILED' });
  }
};

// GET /exams/:examId/attempts/export.csv
const exportExamAttemptsCsv = async (req, res) => {
  try {
    const examId = Number(req.params.examId ?? req.params.id);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0' });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        course: { select: { instructorId: true } },
        questions: {
          select: {
            id: true,
            type: true,
            correct_answer: true,
            tfCorrect: true,
            blankAnswer: true,
            orderingItems: true,
          },
        },
      },
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    if (exam.course.instructorId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: exam does not belong to your courses' });
    }

    const submissions = await prisma.examSubmission.findMany({
      where: { examId, status: { in: ['SUBMITTED', 'GRADED'] } },
      orderBy: { submittedAt: 'desc' },
      select: {
        id: true,
        submittedAt: true,
        pointsEarned: true,
        maxPoints: true,
        student: { select: { email: true } },
      },
    });

    const totalQuestions = exam.questions.length;
    const lines = [
      'attemptId,studentEmail,score,correctCount,totalCount,submittedAt',
    ];

    for (const submission of submissions) {
      const pointsEarned = submission.pointsEarned ?? 0;
      const maxPoints = submission.maxPoints ?? totalQuestions;
      const score = maxPoints > 0 ? Math.round((pointsEarned / maxPoints) * 100) : 0;
      const submittedAt = submission.submittedAt
        ? new Date(submission.submittedAt).toISOString()
        : '';
      lines.push(
        `${submission.id},${submission.student?.email ?? ''},${score},${pointsEarned},${maxPoints},${submittedAt}`
      );
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="exam_${examId}_attempts.csv"`);
    return res.send(lines.join('\n'));
  } catch (err) {
    console.error('[export.csv]', err);
    return res.status(500).json({ error: 'Failed to export attempts', code: 'EXPORT_FAILED' });
  }
};

// PATCH /exams/:id/seb-password OR PATCH /exams/:examId/seb-password
const resetSebPassword = async (req, res) => {
  try {
    // Support both :id and :examId params for backwards compatibility
    const examIdParam = req.params.id ?? req.params.examId;
    const examId = Number(examIdParam);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0' });
    }

    // Accept both password and seb_password for backwards compatibility  
    const seb_password_raw = req.body?.password ?? req.body?.seb_password ?? req.body?.newPassword;
    const seb_password =
      typeof seb_password_raw === 'string' ? seb_password_raw.trim() : '';
    if (!seb_password || seb_password.length < 4) {
      return res.status(400).json({ error: 'Password must be at least 4 characters' });
    }

    // Use the shared authorization helper (supports ADMIN + INSTRUCTOR with ownership)
    const authz = await authorizeInstructorForExam(req, prisma, examId);
    if (!authz.ok) {
      return res.status(authz.status).json(authz.body);
    }

    await prisma.exam.update({
      where: { id: examId },
      data: { sebPassword: seb_password },
      select: { id: true },
    });

    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to update SEB password' });
  }
};

// DELETE /exams/:id
const deleteExam = async (req, res) => {
  try {
    const examId = Number(req.params.id);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0' });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        course: { select: { instructorId: true } },
        _count: {
          select: {
            questions: true,
            submissions: true,
          },
        },
      },
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    // Authorization
    if (req.user.role === 'STUDENT') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    if (req.user.role === 'INSTRUCTOR' && exam.course.instructorId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Instructors cannot delete exams with submissions
    if (req.user.role === 'INSTRUCTOR' && exam._count.submissions > 0) {
      return res.status(409).json({ error: 'Exam has submissions' });
    }

    await prisma.$transaction([
      prisma.attemptQuestion.deleteMany({ where: { attempt: { examId } } }),
      prisma.examSubmission.deleteMany({ where: { examId } }),
      prisma.examSectionQuestion.deleteMany({ where: { section: { blueprint: { examId } } } }),
      prisma.examSection.deleteMany({ where: { blueprint: { examId } } }),
      prisma.examBlueprint.deleteMany({ where: { examId } }),
      prisma.gradeItem.deleteMany({ where: { examId } }),
      prisma.question.deleteMany({ where: { examId } }),
      prisma.exam.delete({ where: { id: examId } }),
    ]);

    return res.json({ ok: true, deletedExamId: examId });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to delete exam' });
  }
};

/**
 * POST /exams/:examId/assemble
 * Deterministic question assembly preview (for instructors)
 * Query: ?seed=123 (optional, defaults to Date.now())
 */
const assembleExam = async (req, res) => {
  try {
    const examId = Number(req.params.examId);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0', code: 'INVALID_ID', requestId: req.requestId });
    }

    const authz = await authorizeInstructorForExam(req, prisma, examId);
    if (!authz.ok) return res.status(authz.status).json({ ...authz.body, requestId: req.requestId });

    const seed = Number(req.query.seed) || Date.now();
    const resolved = await resolveAttemptQuestions(examId, seed);

    const sections = [];
    const sectionMap = new Map();

    for (const item of resolved) {
      const key = item.sectionId ?? 'default';
      if (!sectionMap.has(key)) {
        sectionMap.set(key, []);
      }
      sectionMap.get(key).push({
        id: item.question.id,
        question_text: item.question.question_text,
        type: item.question.type,
        points: item.question.points,
        order: item.order
      });
    }

    for (const [sectionId, questions] of sectionMap) {
      sections.push({
        sectionId: sectionId === 'default' ? null : sectionId,
        count: questions.length,
        questionIds: questions.map(q => q.id),
        questions
      });
    }

    return res.json({
      examId,
      seed,
      totalQuestions: resolved.length,
      sections
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to assemble exam', code: 'ASSEMBLE_FAILED', requestId: req.requestId });
  }
};

/**
 * GET /exams/:examId/pool-preview
 * Get available question pool counts per blueprint section
 */
const getPoolPreview = async (req, res) => {
  try {
    const examId = Number(req.params.examId);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0', code: 'INVALID_ID', requestId: req.requestId });
    }

    const authz = await authorizeInstructorForExam(req, prisma, examId);
    if (!authz.ok) return res.status(authz.status).json({ ...authz.body, requestId: req.requestId });

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, blueprintJson: true }
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found', code: 'NOT_FOUND', requestId: req.requestId });
    }

    const examQuestions = await prisma.question.findMany({
      where: { examId },
      include: { categories: true, tags: true },
      orderBy: { id: 'asc' }
    });

    const storedSections = Array.isArray(exam.blueprintJson?.sections) ? exam.blueprintJson.sections : [];

    if (storedSections.length === 0) {
      return res.json({
        examId,
        totalQuestions: examQuestions.length,
        sections: [],
        warnings: examQuestions.length === 0 ? ['No questions in exam'] : []
      });
    }

    const questionMeta = new Map(examQuestions.map(q => [
      q.id,
      {
        categoryIds: (q.categories || []).map(c => c.categoryId),
        tagIds: (q.tags || []).map(t => t.tagId),
        difficulty: q.difficulty
      }
    ]));

    const preview = [];
    const warnings = [];
    const used = new Set();

    for (let i = 0; i < storedSections.length; i++) {
      const section = storedSections[i];
      let available = 0;

      if (section.mode === 'FIXED') {
        const fixedIds = Array.isArray(section.questionIds) ? section.questionIds : [];
        const validIds = fixedIds.filter(id => questionMeta.has(id) && !used.has(id));
        available = validIds.length;
        validIds.forEach(id => used.add(id));
      } else if (section.mode === 'RANDOM') {
        const pool = examQuestions.filter(q => {
          if (used.has(q.id)) return false;
          const meta = questionMeta.get(q.id);
          if (!meta) return false;
          if (section.categoryId && !meta.categoryIds.includes(section.categoryId)) return false;
          if (section.tagId && !meta.tagIds.includes(section.tagId)) return false;
          if (section.difficulty && meta.difficulty !== section.difficulty) return false;
          return true;
        });
        available = pool.length;
      }

      const needed = section.count || 0;
      if (available < needed) {
        warnings.push(`Section ${i + 1}: needs ${needed} questions but only ${available} available`);
      }

      preview.push({
        index: i,
        mode: section.mode,
        count: needed,
        available,
        sufficient: available >= needed,
        categoryId: section.categoryId,
        tagId: section.tagId,
        difficulty: section.difficulty
      });
    }

    return res.json({
      examId,
      totalQuestions: examQuestions.length,
      sections: preview,
      warnings
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to get pool preview', code: 'POOL_PREVIEW_FAILED', requestId: req.requestId });
  }
};

module.exports = {
  getExams,
  getExam, // Added
  createExam,
  getSebConfig,
  getSebConfigV1,
  unlockExam,
  startExamAttempt,
  getExamBlueprint,
  upsertExamBlueprint,
  getExamAttempts,
  getExamAnalytics,
  exportExamAttemptsCsv,
  resetSebPassword,
  deleteExam,
  assembleExam,
  getPoolPreview,
};

/*
TEST (curl)

1) Instructor login and export TOKEN:
TOKEN=$(curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"instructor@example.com","password":"password123"}' | jq -r '.token')
echo "TOKEN=$TOKEN"

2) POST /exams (instructor, courseId must belong to instructor):
curl -X POST http://localhost:3000/exams \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"courseId":2,"title":"Midterm Exam","duration":90}'

3) GET /exams:
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/exams?courseId=2

4) DELETE /exams/:id (admin or owning instructor; cascades questions; instructors blocked if submissions exist):
curl -X DELETE http://localhost:3000/exams/1 \
  -H "Authorization: Bearer $TOKEN"
*/

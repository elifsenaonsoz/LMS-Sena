const prisma = require('../prisma/client');
const { gradeAnswer, normalizeAnswer } = require('../lib/questionUtils');
const { computePlagiarism } = require('../lib/plagiarism');

function isSEBRequest(req) {
  const ua = (req.headers['user-agent'] || '').toLowerCase();
  return (
    req.headers['x-safeexambrowser'] === '1' ||
    ua.includes('safeexambrowser') ||
    ua.includes('seb')
  );
}

// GET /submissions
const getSubmissions = async (req, res) => {
  try {
    const userRole = req.user.role;
    let where = { status: { in: ['SUBMITTED', 'GRADED'] } };

    // Validate examId if provided
    let examIdFilter = null;
    if (req.query.examId !== undefined) {
      const examId = Number(req.query.examId);
      if (!Number.isInteger(examId) || examId <= 0) {
        return res.status(400).json({ error: 'examId must be an integer > 0' });
      }
      examIdFilter = examId;
      where.examId = examId;
    }

    // Role-based access control
    if (userRole === 'ADMIN') {
      // ADMIN: can filter by examId and userId
      if (req.query.userId !== undefined) {
        const userId = Number(req.query.userId);
        if (!Number.isInteger(userId) || userId <= 0) {
          return res.status(400).json({ error: 'userId must be an integer > 0' });
        }
        where.studentId = userId;
      }
    } else if (userRole === 'STUDENT') {
      // STUDENT: always filter by own userId, ignore userId query param
      where.studentId = req.user.id;
    } else if (userRole === 'INSTRUCTOR') {
      // INSTRUCTOR: only see submissions for exams in their courses
      // Get all exam IDs for courses taught by this instructor
      const instructorCourses = await prisma.course.findMany({
        where: { instructorId: req.user.id },
        select: { id: true },
      });
      const courseIds = instructorCourses.map((c) => c.id);

      if (courseIds.length === 0) {
        // Instructor has no courses, return empty result
        return res.json([]);
      }

      const instructorExams = await prisma.exam.findMany({
        where: { courseId: { in: courseIds } },
        select: { id: true },
      });
      const instructorExamIds = instructorExams.map((e) => e.id);

      if (instructorExamIds.length === 0) {
        // Instructor has no exams, return empty result
        return res.json([]);
      }

      // If examId filter is provided, verify it belongs to instructor
      if (examIdFilter !== null) {
        if (!instructorExamIds.includes(examIdFilter)) {
          return res.status(403).json({ error: 'Access denied: exam does not belong to your courses' });
        }
        where.examId = examIdFilter;
      } else {
        // Filter by instructor's exam IDs
        where.examId = { in: instructorExamIds };
      }

      // Ignore userId filter for instructors
    } else {
      return res.status(403).json({ error: 'Access denied' });
    }

    const submissions = await prisma.examSubmission.findMany({
      where,
      orderBy: { id: 'asc' },
      select: {
        id: true,
        examId: true,
        studentId: true,
        submittedAt: true,
      },
    });

    // Map studentId to userId for consistency with API
    const shaped = submissions.map((sub) => ({
      id: sub.id,
      examId: sub.examId,
      userId: sub.studentId,
      createdAt: sub.submittedAt,
    }));

    return res.json(shaped);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch submissions' });
  }
};

// POST /submissions
const createSubmission = async (req, res) => {
  try {
    const attemptIdRaw = req.body.attemptId ?? req.body.attempt_id;
    const attemptId = attemptIdRaw !== undefined ? Number(attemptIdRaw) : null;
    const examIdRaw = req.body.examId ?? req.body.exam_id;
    const examIdParam = examIdRaw !== undefined ? Number(examIdRaw) : null;
    const userId = req.user.id;
    const answers = req.body.answers;

    if (req.user.role !== 'STUDENT') {
      return res.status(403).json({ error: 'Only STUDENT users can submit exams' });
    }

    if (!Array.isArray(answers)) {
      return res.status(400).json({ error: 'answers must be an array' });
    }

    let attempt = null;
    let examId = examIdParam;

    if (attemptId) {
      if (!Number.isInteger(attemptId) || attemptId <= 0) {
        return res.status(400).json({ error: 'attemptId must be an integer > 0' });
      }
      attempt = await prisma.examSubmission.findUnique({
        where: { id: attemptId },
        include: {
          attemptQuestions: {
            orderBy: { order: 'asc' },
            include: { question: true },
          },
        },
      });
      if (!attempt) return res.status(404).json({ error: 'Attempt not found' });
      if (attempt.studentId !== userId) return res.status(403).json({ error: 'Forbidden' });
      if (attempt.status !== 'IN_PROGRESS') {
        return res.status(409).json({ error: 'Already submitted' });
      }
      examId = attempt.examId;
    }

    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0' });
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, sebRequired: true, title: true, courseId: true },
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    if (exam.sebRequired && !isSEBRequest(req)) {
      return res.status(403).json({ error: 'SEB_REQUIRED' });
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

    if (!attempt) {
      attempt = await prisma.examSubmission.findUnique({
        where: { examId_studentId: { examId, studentId: userId } },
        include: {
          attemptQuestions: {
            orderBy: { order: 'asc' },
            include: { question: true },
          },
        },
      });

      if (attempt && attempt.status !== 'IN_PROGRESS') {
        return res.status(409).json({ error: 'Already submitted' });
      }

      if (!attempt) {
        attempt = await prisma.examSubmission.create({
          data: { examId, studentId: userId, status: 'IN_PROGRESS' },
          include: {
            attemptQuestions: {
              orderBy: { order: 'asc' },
              include: { question: true },
            },
          },
        });
      }
    }

    let questionList = attempt.attemptQuestions.map((aq) => aq.question);
    if (!questionList.length) {
      questionList = await prisma.question.findMany({
        where: { examId },
      });
    }

    const questionIds = questionList.map((q) => q.id);
    const questionMap = new Map(questionList.map((q) => [q.id, q]));

    const normalizedAnswers = answers.map((ans) => {
      const questionId = Number(ans.questionId);
      const rawAnswer = ans.answer ?? ans.selectedOption ?? ans.ordering ?? ans.value ?? null;
      return { questionId, answer: rawAnswer };
    });

    for (const answer of normalizedAnswers) {
      const questionId = Number(answer.questionId);
      if (!Number.isInteger(questionId) || questionId <= 0) {
        return res.status(400).json({ error: 'Each answer must have a valid questionId (integer > 0)' });
      }
      if (!questionIds.includes(questionId)) {
        return res.status(404).json({ error: `Question with id ${questionId} does not belong to this exam` });
      }
    }

    const answerPayloads = [];
    let pointsEarned = 0;
    let maxPoints = 0;

    for (const answer of normalizedAnswers) {
      const question = questionMap.get(answer.questionId);
      if (!question) continue;
      const grading = gradeAnswer(question, answer.answer);
      const normalized = normalizeAnswer(question.type, answer.answer);
      const requiresManual =
        grading.requiresManual ||
        ['SHORT_ANSWER', 'LONG_ANSWER', 'FILE_UPLOAD', 'CODE_EXECUTION', 'DATE', 'SCALE'].includes(
          question.type
        );
      const answerValue =
        typeof normalized === 'string'
          ? normalized
          : normalized !== null && normalized !== undefined
          ? JSON.stringify(normalized)
          : null;

      answerPayloads.push({
        submissionId: attempt.id,
        questionId: question.id,
        answer: answerValue,
        answerJson: normalized ?? null,
        autoScore: grading.autoScore,
        maxScore: grading.maxScore,
        requiresManual,
      });
      pointsEarned += grading.autoScore ?? 0;
      maxPoints += grading.maxScore ?? 0;
    }

    const percent = maxPoints > 0 ? Math.round((pointsEarned / maxPoints) * 100) : 0;

    await prisma.$transaction(async (tx) => {
      await tx.examSubmissionAnswer.deleteMany({ where: { submissionId: attempt.id } });
      if (answerPayloads.length) {
        await tx.examSubmissionAnswer.createMany({ data: answerPayloads });
      }

      await tx.examSubmission.update({
        where: { id: attempt.id },
        data: {
          status: 'SUBMITTED',
          submittedAt: new Date(),
          score: percent,
          pointsEarned,
          maxPoints,
        },
      });
    });

    const plagiarismTargets = answerPayloads.filter((ans) => {
      const question = questionMap.get(ans.questionId);
      return question && ['SHORT_ANSWER', 'LONG_ANSWER'].includes(question.type);
    });

    if (plagiarismTargets.length) {
      const checks = [];
      for (const ans of plagiarismTargets) {
        const text = typeof ans.answer === 'string' ? ans.answer : '';
        if (!text) continue;
        const candidates = await prisma.examSubmissionAnswer.findMany({
          where: {
            questionId: ans.questionId,
            submissionId: { not: attempt.id },
            submission: { status: { in: ['SUBMITTED', 'GRADED'] } },
          },
          select: { submissionId: true, answer: true, answerJson: true },
        });
        const cleaned = candidates.map((c) => ({
          submissionId: c.submissionId,
          text:
            typeof c.answer === 'string'
              ? c.answer
              : typeof c.answerJson === 'string'
              ? c.answerJson
              : JSON.stringify(c.answerJson ?? ''),
        }));
        const result = computePlagiarism(text, cleaned);
        checks.push({ questionId: ans.questionId, ...result });
      }
      if (checks.length) {
        const overall = checks.reduce((max, item) => Math.max(max, item.score), 0);
        await prisma.plagiarismCheck.create({
          data: {
            submissionId: attempt.id,
            score: overall,
            details: { questions: checks },
          },
        });
      }
    }

    const gradeItem = await prisma.gradeItem.findFirst({ where: { examId } });
    const gradeItemId = gradeItem
      ? gradeItem.id
      : (
          await prisma.gradeItem.create({
            data: {
              examId,
              courseId: exam.courseId,
              name: exam.title,
              maxPoints: maxPoints || 100,
            },
          })
        ).id;

    await prisma.gradeEntry.upsert({
      where: { gradeItemId_userId: { gradeItemId, userId } },
      update: { pointsEarned, status: 'DRAFT' },
      create: { gradeItemId, userId, pointsEarned, status: 'DRAFT' },
    });

    return res.status(201).json({ ok: true, submissionId: attempt.id, score: percent });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create submission' });
  }
};

// GET /attempts/:attemptId
const getAttemptDetail = async (req, res) => {
  try {
    const attemptId = Number(req.params.attemptId);
    if (!Number.isInteger(attemptId) || attemptId <= 0) {
      return res.status(400).json({ error: 'attemptId must be an integer > 0' });
    }

    const submission = await prisma.examSubmission.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        examId: true,
        submittedAt: true,
        student: { select: { id: true, email: true } },
        answers: { select: { questionId: true, answer: true } },
        exam: {
          select: {
            id: true,
            course: { select: { instructorId: true } },
          },
        },
      },
    });

    if (!submission) {
      return res.status(404).json({ error: 'Attempt not found' });
    }

    if (submission.exam.course.instructorId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: exam does not belong to your courses' });
    }

    const questions = await prisma.question.findMany({
      where: { examId: submission.examId },
      select: { id: true, question_text: true, correct_answer: true },
      orderBy: { id: 'asc' },
    });
    const answerMap = new Map(submission.answers.map((a) => [a.questionId, a.answer]));

    let correctCount = 0;
    const questionPayload = questions.map((q) => {
      const studentAnswer = answerMap.get(q.id) ?? null;
      const isCorrect = studentAnswer
        ? studentAnswer.toLowerCase() === q.correct_answer.toLowerCase()
        : false;
      if (isCorrect) correctCount++;
      return {
        questionId: q.id,
        questionText: q.question_text,
        type: 'MCQ',
        correctAnswer: q.correct_answer,
        studentAnswer,
        isCorrect,
        gradingType: 'AUTO',
      };
    });

    const totalQuestions = questions.length;
    const score =
      totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

    return res.json({
      attemptId: submission.id,
      student: submission.student,
      submittedAt: submission.submittedAt,
      score,
      questions: questionPayload,
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch attempt' });
  }
};

module.exports = {
  getSubmissions,
  createSubmission,
  getAttemptDetail,
};

/*
TEST (curl)

1) Student login and export TOKEN:
TOKEN=$(curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"student@example.com","password":"password123"}' | jq -r '.token')
echo "TOKEN=$TOKEN"

2) POST /submissions (student, no userId in body):
curl -X POST http://localhost:3000/submissions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"examId":1,"answers":[{"questionId":1,"answer":"4"}]}'

3) GET /submissions as student (returns only own submissions):
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/submissions
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/submissions?examId=1

4) GET /submissions as instructor (only sees submissions for their course exams):
INSTRUCTOR_TOKEN=$(curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"instructor@example.com","password":"password123"}' | jq -r '.token')
curl -H "Authorization: Bearer $INSTRUCTOR_TOKEN" http://localhost:3000/submissions?examId=1

5) GET /submissions as admin (can filter by userId and examId):
ADMIN_TOKEN=$(curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"password123"}' | jq -r '.token')
curl -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:3000/submissions?userId=1
curl -H "Authorization: Bearer $ADMIN_TOKEN" http://localhost:3000/submissions?examId=1&userId=2

QUICK SANITY:
- Submit with 1 unanswered => should succeed and score counts unanswered as wrong
- Submit twice for same exam => 409 Already submitted
- Instructor views exams/questions unchanged
*/

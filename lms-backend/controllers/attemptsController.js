const prisma = require('../prisma/client');
const PDFDocument = require('pdfkit');
const { serializeQuestion } = require('../lib/questionUtils');

const buildAttemptDetail = async (attemptId, instructorId) => {
  const submission = await prisma.examSubmission.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      submittedAt: true,
      student: { select: { email: true } },
      answers: {
        select: {
          questionId: true,
          answer: true,
          answerJson: true,
          autoScore: true,
          maxScore: true,
          requiresManual: true,
          manualScore: true,
          feedback: true,
        },
      },
      attemptQuestions: {
        orderBy: { order: 'asc' },
        include: { question: { include: { categories: true, tags: true, rubric: true } } },
      },
      exam: {
        select: {
          id: true,
          title: true,
          course: { select: { instructorId: true } },
          questions: { include: { categories: true, tags: true, rubric: true } },
        },
      },
      plagiarismChecks: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });

  if (!submission) return { error: { status: 404, message: 'Attempt not found' } };
  if (submission.exam.course.instructorId !== instructorId) {
    return { error: { status: 403, message: 'Access denied: exam does not belong to your courses' } };
  }

  const answerMap = new Map(submission.answers.map((a) => [a.questionId, a]));
  let pointsEarned = 0;
  let maxPoints = 0;
  const questionList =
    submission.attemptQuestions && submission.attemptQuestions.length
      ? submission.attemptQuestions.map((aq) => aq.question)
      : submission.exam.questions;
  const answers = questionList.map((q) => {
    const record = answerMap.get(q.id);
    const studentAnswer = record?.answerJson ?? record?.answer ?? null;
    const autoScore = record?.autoScore ?? 0;
    const manualScore = record?.manualScore ?? null;
    const maxScore = record?.maxScore ?? q.points ?? 1;
    const totalScore =
      typeof manualScore === 'number' ? manualScore : typeof autoScore === 'number' ? autoScore : 0;
    pointsEarned += totalScore;
    maxPoints += maxScore;
    return {
      questionId: q.id,
      questionText: q.question_text ?? q.prompt ?? '',
      type: q.type,
      points: q.points ?? 1,
      studentAnswer,
      autoScore,
      manualScore,
      maxScore,
      requiresManual: record?.requiresManual ?? false,
      feedback: record?.feedback ?? null,
      question: serializeQuestion(q, { includeCorrect: true }),
    };
  });

  const score = maxPoints > 0 ? Math.round((pointsEarned / maxPoints) * 100) : 0;

  return {
    attemptId: submission.id,
    studentEmail: submission.student?.email ?? '',
    examTitle: submission.exam.title,
    submittedAt: submission.submittedAt,
    score,
    pointsEarned,
    maxPoints,
    plagiarism: submission.plagiarismChecks?.[0] ?? null,
    answers,
  };
};

// GET /attempts/:attemptId
const getAttemptDetail = async (req, res) => {
  try {
    const attemptId = Number(req.params.attemptId);
    if (!Number.isInteger(attemptId) || attemptId <= 0) {
      return res.status(400).json({ error: 'attemptId must be an integer > 0' });
    }

    const data = await buildAttemptDetail(attemptId, req.user.id);
    if (data.error) {
      return res.status(data.error.status).json({ error: data.error.message });
    }

    return res.json(data);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch attempt' });
  }
};

// GET /attempts/:attemptId/export.pdf
const exportAttemptPdf = async (req, res) => {
  try {
    const attemptId = Number(req.params.attemptId);
    if (!Number.isInteger(attemptId) || attemptId <= 0) {
      return res.status(400).json({ error: 'attemptId must be an integer > 0' });
    }

    const data = await buildAttemptDetail(attemptId, req.user.id);
    if (data.error) {
      return res.status(data.error.status).json({ error: data.error.message });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="attempt_${attemptId}.pdf"`);

    const doc = new PDFDocument({ margin: 40 });
    doc.pipe(res);

    doc.fontSize(16).text(`Exam: ${data.examTitle}`);
    doc.moveDown(0.5);
    doc.fontSize(12).text(`Student: ${data.studentEmail}`);
    doc.text(`Submitted: ${data.submittedAt ? new Date(data.submittedAt).toLocaleString() : '—'}`);
    doc.text(`Score: ${typeof data.score === 'number' ? `${data.score}%` : '—'}`);
    doc.moveDown();

    doc.fontSize(12).text('Questions:', { underline: true });
    doc.moveDown(0.5);

    data.answers.forEach((a, idx) => {
      const studentAnswer = Array.isArray(a.studentAnswer)
        ? a.studentAnswer.join(' > ')
        : typeof a.studentAnswer === 'object' && a.studentAnswer !== null
        ? JSON.stringify(a.studentAnswer)
        : a.studentAnswer ?? '—';
      const correctAnswer =
        a.question?.data && a.question?.type
          ? JSON.stringify(a.question.data)
          : '—';
      const status = a.requiresManual ? 'Manual' : a.autoScore > 0 ? 'Correct' : 'Wrong';

      doc.fontSize(11).text(`${idx + 1}. ${a.questionText}`);
      doc.text(`Type: ${a.type}`);
      doc.text(`Student: ${studentAnswer}`);
      doc.text(`Correct: ${correctAnswer}`);
      doc.text(`Status: ${status}`);
      doc.moveDown(0.5);
    });

    doc.end();
  } catch (error) {
    return res.status(500).json({ error: 'Failed to export attempt' });
  }
};

// POST /attempts/:attemptId/grade
const gradeAttemptQuestion = async (req, res) => {
  try {
    const attemptId = Number(req.params.attemptId);
    if (!Number.isInteger(attemptId) || attemptId <= 0) {
      return res.status(400).json({ error: 'attemptId must be an integer > 0' });
    }

    const questionId = Number(req.body.questionId ?? req.body.question_id);
    const score = Number(req.body.score);
    const feedback = typeof req.body.feedback === 'string' ? req.body.feedback.trim() : null;

    if (!Number.isInteger(questionId) || questionId <= 0) {
      return res.status(400).json({ error: 'questionId must be an integer > 0' });
    }
    if (!Number.isFinite(score) || score < 0) {
      return res.status(400).json({ error: 'score must be a non-negative number' });
    }

    const submission = await prisma.examSubmission.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        examId: true,
        exam: { select: { course: { select: { instructorId: true } }, title: true, courseId: true } },
        studentId: true,
      },
    });

    if (!submission) return res.status(404).json({ error: 'Attempt not found' });
    if (submission.exam.course.instructorId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: exam does not belong to your courses' });
    }

    await prisma.examSubmissionAnswer.updateMany({
      where: { submissionId: attemptId, questionId },
      data: { manualScore: score, feedback },
    });

    const answers = await prisma.examSubmissionAnswer.findMany({
      where: { submissionId: attemptId },
      select: { autoScore: true, manualScore: true, maxScore: true, requiresManual: true },
    });

    let pointsEarned = 0;
    let maxPoints = 0;
    let pendingManual = false;
    for (const ans of answers) {
      const maxScore = ans.maxScore ?? 0;
      maxPoints += maxScore;
      const resolvedScore = typeof ans.manualScore === 'number' ? ans.manualScore : ans.autoScore ?? 0;
      pointsEarned += resolvedScore;
      if (ans.requiresManual && typeof ans.manualScore !== 'number') pendingManual = true;
    }

    const percent = maxPoints > 0 ? Math.round((pointsEarned / maxPoints) * 100) : 0;

    await prisma.examSubmission.update({
      where: { id: attemptId },
      data: {
        pointsEarned,
        maxPoints,
        score: percent,
        status: pendingManual ? 'SUBMITTED' : 'GRADED',
      },
    });

    const gradeItem = await prisma.gradeItem.findFirst({ where: { examId: submission.examId } });
    const gradeItemId = gradeItem
      ? gradeItem.id
      : (
          await prisma.gradeItem.create({
            data: {
              examId: submission.examId,
              courseId: submission.exam.courseId,
              name: submission.exam.title,
              maxPoints: maxPoints || 100,
            },
          })
        ).id;

    await prisma.gradeEntry.upsert({
      where: { gradeItemId_userId: { gradeItemId, userId: submission.studentId } },
      update: { pointsEarned, status: pendingManual ? 'DRAFT' : 'FINAL' },
      create: {
        gradeItemId,
        userId: submission.studentId,
        pointsEarned,
        status: pendingManual ? 'DRAFT' : 'FINAL',
      },
    });

    return res.json({ ok: true, pointsEarned, maxPoints, score: percent });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to grade attempt' });
  }
};

module.exports = {
  getAttemptDetail,
  exportAttemptPdf,
  gradeAttemptQuestion,
};

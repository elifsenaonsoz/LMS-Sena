const prisma = require('../prisma/client');
const { serializeQuestion } = require('../lib/questionUtils');
const { authorizeInstructorForExam, normalizeRole, isAdmin } = require('../middleware/authorize');

function isSEBRequest(req) {
  const ua = (req.headers['user-agent'] || '').toLowerCase();
  return (
    req.headers['x-safeexambrowser'] === '1' ||
    ua.includes('safeexambrowser') ||
    ua.includes('seb')
  );
}

const buildQuestionData = (type, body) => {
  const data = body?.data && typeof body.data === 'object' ? body.data : null;
  if (data) return data;
  if (type === 'MCQ' || type === 'MULTI_SELECT') {
    return {
      options: [
        { id: 'A', text: body.option_a ?? body.optionA ?? '' },
        { id: 'B', text: body.option_b ?? body.optionB ?? '' },
        { id: 'C', text: body.option_c ?? body.optionC ?? '' },
        { id: 'D', text: body.option_d ?? body.optionD ?? '' },
      ].filter((opt) => opt.text),
      correct:
        body.correct_answer ??
        body.correctAnswer ??
        body.correct_option ??
        (type === 'MULTI_SELECT' ? [] : ''),
    };
  }
  if (type === 'TRUE_FALSE') {
    return { correct: Boolean(body.tf_correct ?? body.tfCorrect) };
  }
  if (type === 'FILL_BLANK') {
    const blank = body.blank_answer ?? body.blankAnswer ?? '';
    return { blanks: blank ? [blank] : [] };
  }
  if (type === 'ORDERING') {
    const ordering = body.ordering_items ?? body.orderingItems ?? [];
    return { items: Array.isArray(ordering) ? ordering : [] };
  }
  return null;
};

// GET /questions
const getQuestions = async (req, res) => {
  let where = {};

  // If examId is provided, validate and filter
  const examIdParam = req.query.examId ?? req.query.exam_id;
  if (examIdParam !== undefined) {
    if (examIdParam === null || examIdParam === '') {
      return res.status(400).json({ error: 'examId is required', code: 'MISSING_ID' });
    }
    const examId = Number(examIdParam);
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0', code: 'INVALID_ID' });
    }
    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, sebRequired: true },
    });
    if (!exam) {
      return res.status(404).json({ error: 'Exam not found', code: 'NOT_FOUND' });
    }
    if (exam.sebRequired) {
      if (!isSEBRequest(req)) {
        return res.status(403).json({ error: 'SEB_REQUIRED', code: 'SEB_REQUIRED' });
      }
      if (normalizeRole(req.user?.role) === 'STUDENT') {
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
            .json({ error: 'SEB exam locked. Please unlock with password.', code: 'SEB_LOCKED' });
        }
      }
    }
    const role = normalizeRole(req.user?.role);
    if (role === 'INSTRUCTOR') {
      const authz = await authorizeInstructorForExam(req, prisma, examId);
      if (!authz.ok) return res.status(authz.status).json(authz.body);
    } else if (!isAdmin(role) && role !== 'STUDENT') {
      return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN_ROLE' });
    }
    where = { examId };
  }

  const questions = await prisma.question.findMany({
    where,
    orderBy: { id: 'asc' },
  });

  const includeCorrect = normalizeRole(req.user?.role) !== 'STUDENT';
  return res.json(questions.map((q) => serializeQuestion(q, { includeCorrect })));
};

// POST /questions
const createQuestion = async (req, res) => {
  try {
    const bodyExamId = req.body.examId ?? req.body.exam_id;
    const examId = Number(bodyExamId);
    const question_text =
      typeof req.body.question_text === 'string'
        ? req.body.question_text.trim()
        : typeof req.body.prompt === 'string'
          ? req.body.prompt.trim()
          : '';
    const rawType = req.body.type ?? req.body.question_type;
    const type = typeof rawType === 'string' ? rawType.trim().toUpperCase() : 'MCQ';
    const option_a = typeof req.body.option_a === 'string' ? req.body.option_a.trim() : '';
    const option_b = typeof req.body.option_b === 'string' ? req.body.option_b.trim() : '';
    const option_c = typeof req.body.option_c === 'string' ? req.body.option_c.trim() : '';
    const option_d = typeof req.body.option_d === 'string' ? req.body.option_d.trim() : '';
    const correct_answer_raw = typeof req.body.correct_answer === 'string' ? req.body.correct_answer.trim() : '';
    const correct_answer = correct_answer_raw ? correct_answer_raw.toUpperCase() : '';
    const tf_correct_raw = req.body.tf_correct ?? req.body.tfCorrect ?? null;
    const tf_correct = typeof tf_correct_raw === 'boolean'
      ? tf_correct_raw
      : typeof tf_correct_raw === 'string'
        ? tf_correct_raw.toLowerCase() === 'true'
        : null;
    const blank_answer_raw = req.body.blank_answer ?? req.body.blankAnswer ?? null;
    const blank_answer = typeof blank_answer_raw === 'string' ? blank_answer_raw.trim() : '';
    const ordering_items_raw = req.body.ordering_items ?? req.body.orderingItems ?? [];
    const ordering_items = Array.isArray(ordering_items_raw)
      ? ordering_items_raw.map((item) => String(item).trim()).filter(Boolean)
      : [];
    const supportedTypes = new Set(['MCQ', 'TRUE_FALSE', 'FILL_BLANK', 'ORDERING']);

    console.log(`[createQuestion] userId=${req.user.id}, role=${req.user.role}, examId=${examId}, type=${type}`);
    // Validate examId
    if (!Number.isInteger(examId) || examId <= 0) {
      return res.status(400).json({ error: 'examId must be an integer > 0', code: 'MISSING_ID' });
    }

    // Validate question_text
    if (!question_text) {
      return res.status(400).json({ error: 'question_text is required and must be non-empty' });
    }

    if (!supportedTypes.has(type)) {
      return res.status(400).json({ error: 'Unsupported question type', code: 'INVALID_TYPE' });
    }

    if (type === 'ORDERING') {
      if (!ordering_items || ordering_items.length < 2) {
        return res.status(400).json({ error: 'ordering_items must be an array with at least 2 items' });
      }
    } else if (type === 'FILL_BLANK') {
      if (!blank_answer) {
        return res.status(400).json({ error: 'blank_answer is required and must be non-empty' });
      }
    } else if (type === 'TRUE_FALSE') {
      if (tf_correct === null) {
        return res.status(400).json({ error: 'tf_correct is required and must be boolean' });
      }
    } else if (type === 'MCQ') {
      if (!option_a || !option_b || !option_c || !option_d) {
        return res.status(400).json({ error: 'All options (option_a, option_b, option_c, option_d) are required' });
      }
      if (!correct_answer) {
        return res.status(400).json({ error: 'correct_answer is required and must be non-empty' });
      }
      if (!['A', 'B', 'C', 'D'].includes(correct_answer)) {
        return res.status(400).json({ error: 'correct_answer must be one of A, B, C, or D' });
      }
    }

    // Validate req.user exists and role is INSTRUCTOR (defensive check, route already enforces)
    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const normalizedRole = req.user.roleNormalized ?? req.user.role;
    if (normalizedRole !== 'INSTRUCTOR' && normalizedRole !== 'ADMIN') {
      return res.status(403).json({ error: 'Only INSTRUCTOR or ADMIN users can create questions' });
    }

    // Check if exam exists and verify ownership via course
    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: {
        id: true,
        course: {
          select: { instructorId: true },
        },
      },
    });

    if (!exam) {
      return res.status(404).json({ error: 'Exam not found' });
    }

    // Verify exam ownership: exam's course must belong to the instructor making the request (unless ADMIN)
    if (req.user.role !== 'ADMIN' && exam.course.instructorId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: exam does not belong to your courses' });
    }

    // Create question
    const created = await prisma.question.create({
      data: {
        examId,
        question_text,
        type,
        option_a: type === 'MCQ' ? option_a : null,
        option_b: type === 'MCQ' ? option_b : null,
        option_c: type === 'MCQ' ? option_c : null,
        option_d: type === 'MCQ' ? option_d : null,
        correct_answer:
          type === 'MCQ'
            ? correct_answer
            : type === 'TRUE_FALSE'
              ? tf_correct
                ? 'TRUE'
                : 'FALSE'
              : '',
        tfCorrect: type === 'TRUE_FALSE' ? tf_correct : null,
        blankAnswer: type === 'FILL_BLANK' ? blank_answer : null,
        orderingItems: type === 'ORDERING' ? ordering_items : [],
      },
    });

    return res.status(201).json(serializeQuestion(created, { includeCorrect: true }));
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create question' });
  }
};

// DELETE /questions/:id
const deleteQuestion = async (req, res) => {
  try {
    const questionId = Number(req.params.id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      return res.status(400).json({ error: 'questionId must be an integer > 0' });
    }

    const question = await prisma.question.findUnique({
      where: { id: questionId },
      select: {
        id: true,
        exam: {
          select: {
            course: { select: { instructorId: true } },
          },
        },
      },
    });

    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    const normalizedRole = req.user.roleNormalized ?? req.user.role;
    if (normalizedRole === 'STUDENT') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    if (
      normalizedRole === 'INSTRUCTOR' &&
      question.exam.course.instructorId !== req.user.id
    ) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    // ADMIN can delete anything

    await prisma.question.delete({ where: { id: questionId } });

    return res.json({ ok: true, deletedQuestionId: questionId });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to delete question' });
  }
};

module.exports = {
  getQuestions,
  createQuestion,
  deleteQuestion,
};

/*
TEST (curl)

1) Instructor login and export TOKEN:
TOKEN=$(curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"instructor@example.com","password":"password123"}' | jq -r '.token')
echo "TOKEN=$TOKEN"

2) POST /questions (instructor, examId's course must belong to instructor):
curl -X POST http://localhost:3000/questions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"examId":1,"question_text":"What is 2+2?","correct_answer":"4"}'

3) GET /questions:
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/questions?examId=1
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/questions
*/

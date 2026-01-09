/**
 * Question Bank Controller
 * Standalone question management independent of exams
 */

const prisma = require('../prisma/client');
const { serializeQuestion } = require('../lib/questionUtils');
const { authorizeInstructorForCourse, normalizeRole, isAdmin } = require('../middleware/authorize');

// Supported question types
const SUPPORTED_TYPES = [
    'MCQ', 'MULTI_SELECT', 'TRUE_FALSE', 'MATCHING', 'FILL_BLANK',
    'ORDERING', 'SHORT_ANSWER', 'LONG_ANSWER', 'FILE_UPLOAD',
    'CALCULATION', 'NUMERIC', 'DATE', 'SCALE'
];

/**
 * GET /question-bank
 * Paginated list with filters
 */
const listQuestions = async (req, res) => {
    const role = normalizeRole(req.user?.role);
    if (role === 'STUDENT') {
        return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN_ROLE', requestId: req.requestId });
    }

    const courseId = req.query.courseId ? Number(req.query.courseId) : null;
    const q = req.query.q || '';
    const type = req.query.type ? String(req.query.type).toUpperCase() : null;
    const tag = req.query.tag ? Number(req.query.tag) : null;
    const category = req.query.category ? Number(req.query.category) : null;
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));

    // Build where clause
    const where = {};

    // Filter by course through exam
    if (courseId) {
        if (role === 'INSTRUCTOR') {
            const authz = await authorizeInstructorForCourse(req, prisma, courseId);
            if (!authz.ok) return res.status(authz.status).json({ ...authz.body, requestId: req.requestId });
        }
        where.exam = { courseId };
    } else if (role === 'INSTRUCTOR') {
        // Instructors can only see questions from their courses
        where.exam = { course: { instructorId: req.user.id } };
    }

    // Text search
    if (q) {
        where.OR = [
            { question_text: { contains: q, mode: 'insensitive' } },
            { prompt: { contains: q, mode: 'insensitive' } }
        ];
    }

    // Type filter
    if (type && SUPPORTED_TYPES.includes(type)) {
        where.type = type;
    }

    // Tag filter
    if (tag) {
        where.tags = { some: { tagId: tag } };
    }

    // Category filter
    if (category) {
        where.categories = { some: { categoryId: category } };
    }

    const [total, questions] = await Promise.all([
        prisma.question.count({ where }),
        prisma.question.findMany({
            where,
            include: {
                exam: { select: { id: true, title: true, courseId: true } },
                categories: { include: { category: true } },
                tags: { include: { tag: true } },
                rubric: true
            },
            orderBy: { id: 'desc' },
            skip: (page - 1) * pageSize,
            take: pageSize
        })
    ]);

    const serialized = questions.map(q => ({
        ...serializeQuestion(q, { includeCorrect: true }),
        examId: q.exam?.id,
        examTitle: q.exam?.title,
        courseId: q.exam?.courseId,
        categories: q.categories.map(c => ({ id: c.category.id, name: c.category.name })),
        tags: q.tags.map(t => ({ id: t.tag.id, name: t.tag.name })),
        rubric: q.rubric ? { id: q.rubric.id, criteria: q.rubric.criteria, maxPoints: q.rubric.maxPoints } : null
    }));

    return res.json({
        items: serialized,
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize)
    });
};

/**
 * POST /question-bank
 * Create standalone question (must still be linked to an exam for now due to schema)
 */
const createQuestion = async (req, res) => {
    const role = normalizeRole(req.user?.role);
    if (role !== 'INSTRUCTOR' && !isAdmin(role)) {
        return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN_ROLE', requestId: req.requestId });
    }

    const { examId, question_text, prompt, type, points, difficulty, data, options, correct, tags, categories } = req.body;

    // Validate required fields
    if (!examId || !Number.isInteger(Number(examId)) || Number(examId) <= 0) {
        return res.status(400).json({ error: 'examId is required', code: 'MISSING_EXAM_ID', requestId: req.requestId });
    }
    if (!question_text?.trim()) {
        return res.status(400).json({ error: 'question_text is required', code: 'MISSING_TEXT', requestId: req.requestId });
    }

    const qType = String(type || 'MCQ').toUpperCase();
    if (!SUPPORTED_TYPES.includes(qType)) {
        return res.status(400).json({ error: `Unsupported type: ${type}`, code: 'INVALID_TYPE', requestId: req.requestId });
    }

    // Verify exam ownership
    const exam = await prisma.exam.findUnique({
        where: { id: Number(examId) },
        select: { id: true, course: { select: { instructorId: true } } }
    });
    if (!exam) {
        return res.status(404).json({ error: 'Exam not found', code: 'NOT_FOUND', requestId: req.requestId });
    }
    if (role === 'INSTRUCTOR' && exam.course.instructorId !== req.user.id) {
        return res.status(403).json({ error: 'Not authorized for this exam', code: 'FORBIDDEN', requestId: req.requestId });
    }

    // Build question data
    const questionData = {
        examId: Number(examId),
        question_text: question_text.trim(),
        prompt: prompt?.trim() || null,
        type: qType,
        points: Number(points) || 1,
        difficulty: difficulty ? Number(difficulty) : null,
        data: data || null,
        correct_answer: ''
    };

    // Handle type-specific fields
    if (qType === 'MCQ' || qType === 'MULTI_SELECT') {
        if (Array.isArray(options)) {
            questionData.option_a = options[0]?.text || options[0] || '';
            questionData.option_b = options[1]?.text || options[1] || '';
            questionData.option_c = options[2]?.text || options[2] || '';
            questionData.option_d = options[3]?.text || options[3] || '';
        }
        questionData.correct_answer = Array.isArray(correct) ? correct.join(',') : String(correct || '');
    } else if (qType === 'TRUE_FALSE') {
        questionData.tfCorrect = Boolean(correct);
        questionData.correct_answer = correct ? 'TRUE' : 'FALSE';
    } else if (qType === 'FILL_BLANK') {
        questionData.blankAnswer = Array.isArray(correct) ? correct[0] : String(correct || '');
        questionData.correct_answer = questionData.blankAnswer;
    } else if (qType === 'ORDERING') {
        questionData.orderingItems = Array.isArray(correct) ? correct : [];
        questionData.correct_answer = '';
    } else {
        questionData.correct_answer = String(correct || '');
    }

    // Create question
    const created = await prisma.question.create({ data: questionData });

    // Handle tags
    if (Array.isArray(tags) && tags.length > 0) {
        await prisma.questionTagQuestion.createMany({
            data: tags.map(tagId => ({ questionId: created.id, tagId: Number(tagId) })),
            skipDuplicates: true
        });
    }

    // Handle categories
    if (Array.isArray(categories) && categories.length > 0) {
        await prisma.questionCategoryQuestion.createMany({
            data: categories.map(catId => ({ questionId: created.id, categoryId: Number(catId) })),
            skipDuplicates: true
        });
    }

    // Reload with relations
    const full = await prisma.question.findUnique({
        where: { id: created.id },
        include: {
            categories: { include: { category: true } },
            tags: { include: { tag: true } },
            rubric: true
        }
    });

    return res.status(201).json({
        ...serializeQuestion(full, { includeCorrect: true }),
        categories: full.categories.map(c => ({ id: c.category.id, name: c.category.name })),
        tags: full.tags.map(t => ({ id: t.tag.id, name: t.tag.name }))
    });
};

/**
 * PUT /question-bank/:id
 * Update question
 */
const updateQuestion = async (req, res) => {
    const role = normalizeRole(req.user?.role);
    if (role !== 'INSTRUCTOR' && !isAdmin(role)) {
        return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN_ROLE', requestId: req.requestId });
    }

    const questionId = Number(req.params.id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
        return res.status(400).json({ error: 'Invalid question ID', code: 'INVALID_ID', requestId: req.requestId });
    }

    const question = await prisma.question.findUnique({
        where: { id: questionId },
        include: { exam: { select: { course: { select: { instructorId: true } } } } }
    });
    if (!question) {
        return res.status(404).json({ error: 'Question not found', code: 'NOT_FOUND', requestId: req.requestId });
    }
    if (role === 'INSTRUCTOR' && question.exam.course.instructorId !== req.user.id) {
        return res.status(403).json({ error: 'Not authorized', code: 'FORBIDDEN', requestId: req.requestId });
    }

    const { question_text, prompt, type, points, difficulty, data, options, correct, tags, categories } = req.body;

    const updateData = {};
    if (question_text !== undefined) updateData.question_text = question_text.trim();
    if (prompt !== undefined) updateData.prompt = prompt?.trim() || null;
    if (type !== undefined) {
        const qType = String(type).toUpperCase();
        if (SUPPORTED_TYPES.includes(qType)) updateData.type = qType;
    }
    if (points !== undefined) updateData.points = Number(points) || 1;
    if (difficulty !== undefined) updateData.difficulty = difficulty ? Number(difficulty) : null;
    if (data !== undefined) updateData.data = data;

    // Handle type-specific updates
    if (options !== undefined && Array.isArray(options)) {
        updateData.option_a = options[0]?.text || options[0] || '';
        updateData.option_b = options[1]?.text || options[1] || '';
        updateData.option_c = options[2]?.text || options[2] || '';
        updateData.option_d = options[3]?.text || options[3] || '';
    }
    if (correct !== undefined) {
        const qType = updateData.type || question.type;
        if (qType === 'TRUE_FALSE') {
            updateData.tfCorrect = Boolean(correct);
            updateData.correct_answer = correct ? 'TRUE' : 'FALSE';
        } else if (qType === 'FILL_BLANK') {
            updateData.blankAnswer = String(correct);
            updateData.correct_answer = String(correct);
        } else if (qType === 'ORDERING') {
            updateData.orderingItems = Array.isArray(correct) ? correct : [];
        } else {
            updateData.correct_answer = Array.isArray(correct) ? correct.join(',') : String(correct);
        }
    }

    await prisma.question.update({ where: { id: questionId }, data: updateData });

    // Update tags
    if (Array.isArray(tags)) {
        await prisma.questionTagQuestion.deleteMany({ where: { questionId } });
        if (tags.length > 0) {
            await prisma.questionTagQuestion.createMany({
                data: tags.map(tagId => ({ questionId, tagId: Number(tagId) })),
                skipDuplicates: true
            });
        }
    }

    // Update categories
    if (Array.isArray(categories)) {
        await prisma.questionCategoryQuestion.deleteMany({ where: { questionId } });
        if (categories.length > 0) {
            await prisma.questionCategoryQuestion.createMany({
                data: categories.map(catId => ({ questionId, categoryId: Number(catId) })),
                skipDuplicates: true
            });
        }
    }

    const updated = await prisma.question.findUnique({
        where: { id: questionId },
        include: {
            categories: { include: { category: true } },
            tags: { include: { tag: true } },
            rubric: true
        }
    });

    return res.json({
        ...serializeQuestion(updated, { includeCorrect: true }),
        categories: updated.categories.map(c => ({ id: c.category.id, name: c.category.name })),
        tags: updated.tags.map(t => ({ id: t.tag.id, name: t.tag.name }))
    });
};

/**
 * DELETE /question-bank/:id
 */
const deleteQuestion = async (req, res) => {
    const role = normalizeRole(req.user?.role);
    if (role !== 'INSTRUCTOR' && !isAdmin(role)) {
        return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN_ROLE', requestId: req.requestId });
    }

    const questionId = Number(req.params.id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
        return res.status(400).json({ error: 'Invalid question ID', code: 'INVALID_ID', requestId: req.requestId });
    }

    const question = await prisma.question.findUnique({
        where: { id: questionId },
        include: { exam: { select: { course: { select: { instructorId: true } } } } }
    });
    if (!question) {
        return res.status(404).json({ error: 'Question not found', code: 'NOT_FOUND', requestId: req.requestId });
    }
    if (role === 'INSTRUCTOR' && question.exam.course.instructorId !== req.user.id) {
        return res.status(403).json({ error: 'Not authorized', code: 'FORBIDDEN', requestId: req.requestId });
    }

    await prisma.question.delete({ where: { id: questionId } });
    return res.json({ ok: true, deletedId: questionId });
};

/**
 * POST /question-bank/import
 * Import questions from JSON
 */
const importQuestions = async (req, res) => {
    const role = normalizeRole(req.user?.role);
    if (role !== 'INSTRUCTOR' && !isAdmin(role)) {
        return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN_ROLE', requestId: req.requestId });
    }

    const { examId, questions } = req.body;
    if (!examId || !Array.isArray(questions)) {
        return res.status(400).json({ error: 'examId and questions array required', code: 'INVALID_PAYLOAD', requestId: req.requestId });
    }

    // Verify exam ownership
    const exam = await prisma.exam.findUnique({
        where: { id: Number(examId) },
        select: { id: true, course: { select: { instructorId: true } } }
    });
    if (!exam) {
        return res.status(404).json({ error: 'Exam not found', code: 'NOT_FOUND', requestId: req.requestId });
    }
    if (role === 'INSTRUCTOR' && exam.course.instructorId !== req.user.id) {
        return res.status(403).json({ error: 'Not authorized', code: 'FORBIDDEN', requestId: req.requestId });
    }

    const results = [];
    for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        try {
            if (!q.question_text?.trim()) {
                results.push({ index: i, success: false, error: 'Missing question_text' });
                continue;
            }
            const qType = String(q.type || 'MCQ').toUpperCase();
            const created = await prisma.question.create({
                data: {
                    examId: Number(examId),
                    question_text: q.question_text.trim(),
                    prompt: q.prompt?.trim() || null,
                    type: SUPPORTED_TYPES.includes(qType) ? qType : 'MCQ',
                    points: Number(q.points) || 1,
                    difficulty: q.difficulty ? Number(q.difficulty) : null,
                    data: q.data || null,
                    option_a: q.option_a || q.options?.[0] || '',
                    option_b: q.option_b || q.options?.[1] || '',
                    option_c: q.option_c || q.options?.[2] || '',
                    option_d: q.option_d || q.options?.[3] || '',
                    correct_answer: String(q.correct_answer || q.correct || ''),
                    tfCorrect: q.tfCorrect ?? null,
                    blankAnswer: q.blankAnswer || null,
                    orderingItems: q.orderingItems || []
                }
            });
            results.push({ index: i, success: true, id: created.id });
        } catch (err) {
            results.push({ index: i, success: false, error: err.message });
        }
    }

    const successCount = results.filter(r => r.success).length;
    return res.json({ imported: successCount, total: questions.length, results });
};

/**
 * GET /question-bank/export
 * Export questions as JSON
 */
const exportQuestions = async (req, res) => {
    const role = normalizeRole(req.user?.role);
    if (role !== 'INSTRUCTOR' && !isAdmin(role)) {
        return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN_ROLE', requestId: req.requestId });
    }

    const courseId = req.query.courseId ? Number(req.query.courseId) : null;
    const examId = req.query.examId ? Number(req.query.examId) : null;

    const where = {};
    if (examId) {
        where.examId = examId;
    } else if (courseId) {
        where.exam = { courseId };
    } else if (role === 'INSTRUCTOR') {
        where.exam = { course: { instructorId: req.user.id } };
    }

    const questions = await prisma.question.findMany({
        where,
        include: {
            categories: { include: { category: true } },
            tags: { include: { tag: true } }
        },
        orderBy: { id: 'asc' }
    });

    const exported = questions.map(q => ({
        question_text: q.question_text,
        prompt: q.prompt,
        type: q.type,
        points: q.points,
        difficulty: q.difficulty,
        option_a: q.option_a,
        option_b: q.option_b,
        option_c: q.option_c,
        option_d: q.option_d,
        correct_answer: q.correct_answer,
        tfCorrect: q.tfCorrect,
        blankAnswer: q.blankAnswer,
        orderingItems: q.orderingItems,
        data: q.data,
        categories: q.categories.map(c => c.category.name),
        tags: q.tags.map(t => t.tag.name)
    }));

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="questions_export_${Date.now()}.json"`);
    return res.json({ exportedAt: new Date().toISOString(), count: exported.length, questions: exported });
};

/**
 * POST /exams/:examId/questions/from-bank
 * Copy questions from bank to exam
 */
const addQuestionsFromBank = async (req, res) => {
    const role = normalizeRole(req.user?.role);
    if (role !== 'INSTRUCTOR' && !isAdmin(role)) {
        return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN_ROLE', requestId: req.requestId });
    }

    const examId = Number(req.params.examId);
    const { questionIds } = req.body;

    if (!Number.isInteger(examId) || examId <= 0) {
        return res.status(400).json({ error: 'Invalid examId', code: 'INVALID_ID', requestId: req.requestId });
    }
    if (!Array.isArray(questionIds) || questionIds.length === 0) {
        return res.status(400).json({ error: 'questionIds array required', code: 'INVALID_PAYLOAD', requestId: req.requestId });
    }

    // Verify exam ownership
    const exam = await prisma.exam.findUnique({
        where: { id: examId },
        select: { id: true, course: { select: { instructorId: true } } }
    });
    if (!exam) {
        return res.status(404).json({ error: 'Exam not found', code: 'NOT_FOUND', requestId: req.requestId });
    }
    if (role === 'INSTRUCTOR' && exam.course.instructorId !== req.user.id) {
        return res.status(403).json({ error: 'Not authorized', code: 'FORBIDDEN', requestId: req.requestId });
    }

    // Get source questions
    const sourceQuestions = await prisma.question.findMany({
        where: { id: { in: questionIds.map(Number) } },
        include: {
            categories: true,
            tags: true
        }
    });

    // Check existing questions in exam to prevent duplicates
    const existingTexts = new Set(
        (await prisma.question.findMany({
            where: { examId },
            select: { question_text: true }
        })).map(q => q.question_text)
    );

    const added = [];
    const skipped = [];

    for (const src of sourceQuestions) {
        if (existingTexts.has(src.question_text)) {
            skipped.push({ id: src.id, reason: 'duplicate' });
            continue;
        }

        const created = await prisma.question.create({
            data: {
                examId,
                question_text: src.question_text,
                prompt: src.prompt,
                type: src.type,
                points: src.points,
                difficulty: src.difficulty,
                data: src.data,
                option_a: src.option_a,
                option_b: src.option_b,
                option_c: src.option_c,
                option_d: src.option_d,
                correct_answer: src.correct_answer,
                tfCorrect: src.tfCorrect,
                blankAnswer: src.blankAnswer,
                orderingItems: src.orderingItems
            }
        });

        // Copy tags and categories
        if (src.tags.length > 0) {
            await prisma.questionTagQuestion.createMany({
                data: src.tags.map(t => ({ questionId: created.id, tagId: t.tagId })),
                skipDuplicates: true
            });
        }
        if (src.categories.length > 0) {
            await prisma.questionCategoryQuestion.createMany({
                data: src.categories.map(c => ({ questionId: created.id, categoryId: c.categoryId })),
                skipDuplicates: true
            });
        }

        added.push({ sourceId: src.id, newId: created.id });
        existingTexts.add(src.question_text);
    }

    return res.json({ added: added.length, skipped: skipped.length, details: { added, skipped } });
};

module.exports = {
    listQuestions,
    createQuestion,
    updateQuestion,
    deleteQuestion,
    importQuestions,
    exportQuestions,
    addQuestionsFromBank
};

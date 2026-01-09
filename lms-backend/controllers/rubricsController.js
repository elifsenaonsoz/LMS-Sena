const prisma = require('../prisma/client');

const getRubricByQuestion = async (req, res) => {
  try {
    const questionId = Number(req.params.questionId ?? req.params.id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      return res.status(400).json({ error: 'questionId must be an integer > 0' });
    }
    const rubric = await prisma.rubric.findUnique({
      where: { questionId },
    });
    if (!rubric) return res.status(404).json({ error: 'Rubric not found' });
    return res.json(rubric);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch rubric' });
  }
};

const upsertRubric = async (req, res) => {
  try {
    const questionId = Number(req.body.questionId ?? req.body.question_id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      return res.status(400).json({ error: 'questionId must be an integer > 0' });
    }
    const criteria = req.body.criteria ?? [];
    const descriptors = req.body.descriptors ?? null;
    const maxPoints = Number(req.body.maxPoints ?? req.body.max_points);
    if (!Number.isFinite(maxPoints) || maxPoints <= 0) {
      return res.status(400).json({ error: 'maxPoints must be a positive number' });
    }

    const rubric = await prisma.rubric.upsert({
      where: { questionId },
      update: { criteria, descriptors, maxPoints },
      create: { questionId, criteria, descriptors, maxPoints },
    });

    return res.status(201).json(rubric);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to save rubric' });
  }
};

const deleteRubric = async (req, res) => {
  try {
    const questionId = Number(req.params.questionId ?? req.params.id);
    if (!Number.isInteger(questionId) || questionId <= 0) {
      return res.status(400).json({ error: 'questionId must be an integer > 0' });
    }
    await prisma.rubric.delete({ where: { questionId } });
    return res.json({ ok: true, deletedQuestionId: questionId });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to delete rubric' });
  }
};

module.exports = {
  getRubricByQuestion,
  upsertRubric,
  deleteRubric,
};

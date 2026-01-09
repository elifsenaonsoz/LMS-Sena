const normalizeText = (value) => (typeof value === 'string' ? value.trim() : '');

const buildOptionsFromLegacy = (q) => {
  const optionA = q.option_a ?? q.optionA ?? q.option_a ?? q.optionA ?? q.optionA;
  const optionB = q.option_b ?? q.optionB ?? q.option_b ?? q.optionB;
  const optionC = q.option_c ?? q.optionC ?? q.option_c ?? q.optionC;
  const optionD = q.option_d ?? q.optionD ?? q.option_d ?? q.optionD;
  if (!optionA && !optionB && !optionC && !optionD) return [];
  return [
    { id: 'A', text: optionA ?? '' },
    { id: 'B', text: optionB ?? '' },
    { id: 'C', text: optionC ?? '' },
    { id: 'D', text: optionD ?? '' },
  ];
};

const coerceQuestionData = (q) => {
  if (q.data) return q.data;
  const type = typeof q.type === 'string' ? q.type : 'MCQ';
  if (type === 'MCQ') {
    return {
      options: buildOptionsFromLegacy(q),
      correct: q.correct_answer ?? q.correctAnswer ?? '',
    };
  }
  if (type === 'MULTI_SELECT') {
    return {
      options: buildOptionsFromLegacy(q),
      correct: Array.isArray(q.correct_answers) ? q.correct_answers : [],
    };
  }
  if (type === 'TRUE_FALSE') {
    const tf = typeof q.tfCorrect === 'boolean'
      ? q.tfCorrect
      : typeof q.tf_correct === 'boolean'
      ? q.tf_correct
      : (q.correct_answer ?? '').toUpperCase() === 'TRUE';
    return { correct: tf };
  }
  if (type === 'FILL_BLANK') {
    const blank = q.blankAnswer ?? q.blank_answer ?? '';
    return { blanks: blank ? [blank] : [] };
  }
  if (type === 'ORDERING') {
    return { items: q.orderingItems ?? q.ordering_items ?? [] };
  }
  return q.data ?? null;
};

const serializeQuestion = (q, { includeCorrect = false } = {}) => {
  const data = coerceQuestionData(q) || {};
  const type = typeof q.type === 'string' ? q.type : 'MCQ';
  const shaped = {
    id: q.id,
    exam_id: q.exam_id ?? q.examId,
    question_text: q.question_text ?? q.questionText ?? q.prompt ?? '',
    prompt: q.prompt ?? q.question_text ?? '',
    type,
    points: q.points ?? 1,
    difficulty: q.difficulty ?? null,
    data: data,
    option_a: q.option_a ?? q.optionA ?? null,
    option_b: q.option_b ?? q.optionB ?? null,
    option_c: q.option_c ?? q.optionC ?? null,
    option_d: q.option_d ?? q.optionD ?? null,
    correct_answer: q.correct_answer ?? q.correctAnswer ?? null,
    tf_correct: q.tf_correct ?? q.tfCorrect ?? null,
    blank_answer: q.blank_answer ?? q.blankAnswer ?? null,
    ordering_items: q.ordering_items ?? q.orderingItems ?? [],
    categoryIds: (q.categories || []).map((c) => c.categoryId),
    tagIds: (q.tags || []).map((t) => t.tagId),
    rubricId: q.rubric?.id ?? null,
    rubric: q.rubric
      ? { id: q.rubric.id, criteria: q.rubric.criteria, maxPoints: q.rubric.maxPoints }
      : null,
  };

  if (!includeCorrect) {
    if (type === 'MCQ' || type === 'MULTI_SELECT') {
      if (shaped.data) {
        const safe = { ...shaped.data };
        delete safe.correct;
        shaped.data = safe;
      }
      shaped.correct_answer = null;
    }
    if (type === 'TRUE_FALSE') {
      if (shaped.data) {
        const safe = { ...shaped.data };
        delete safe.correct;
        shaped.data = safe;
      }
      shaped.tf_correct = null;
    }
    if (type === 'FILL_BLANK') {
      if (shaped.data) {
        const safe = { ...shaped.data };
        delete safe.blanks;
        shaped.data = safe;
      }
      shaped.blank_answer = null;
    }
    if (type === 'ORDERING') {
      if (shaped.data) {
        const safe = { ...shaped.data };
        delete safe.items;
        shaped.data = safe;
      }
      shaped.ordering_items = [];
    }
    if (type === 'MATCHING') {
      if (shaped.data) {
        const safe = { ...shaped.data };
        delete safe.pairs;
        shaped.data = safe;
      }
    }
    if (type === 'CALCULATION') {
      if (shaped.data) {
        const safe = { ...shaped.data };
        delete safe.answer;
        shaped.data = safe;
      }
    }
    if (type === 'HOTSPOT') {
      if (shaped.data) {
        const safe = { ...shaped.data };
        delete safe.areas;
        shaped.data = safe;
      }
    }
  }

  return shaped;
};

const normalizeAnswer = (type, rawAnswer) => {
  if (rawAnswer === null || rawAnswer === undefined) return null;
  if (type === 'ORDERING' || type === 'MULTI_SELECT') {
    if (Array.isArray(rawAnswer)) return rawAnswer;
    if (typeof rawAnswer === 'string') {
      try {
        const parsed = JSON.parse(rawAnswer);
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
  }
  if (type === 'MATCHING') {
    if (Array.isArray(rawAnswer)) return rawAnswer;
    if (typeof rawAnswer === 'string') {
      try {
        const parsed = JSON.parse(rawAnswer);
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
  }
  if (type === 'CALCULATION' || type === 'NUMERIC') {
    if (typeof rawAnswer === 'number') return rawAnswer;
    const parsed = Number(rawAnswer);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (type === 'HOTSPOT') {
    if (typeof rawAnswer === 'object') return rawAnswer;
    if (typeof rawAnswer === 'string') {
      try {
        return JSON.parse(rawAnswer);
      } catch {
        return null;
      }
    }
  }
  return typeof rawAnswer === 'string' ? rawAnswer.trim() : rawAnswer;
};

const gradeAnswer = (question, rawAnswer) => {
  const type = typeof question.type === 'string' ? question.type : 'MCQ';
  const points = typeof question.points === 'number' ? question.points : 1;
  const data = coerceQuestionData(question) || {};
  const answer = normalizeAnswer(type, rawAnswer);
  const result = {
    autoScore: 0,
    maxScore: points,
    requiresManual: false,
  };

  if (answer === null || answer === undefined || answer === '') {
    return result;
  }

  if (type === 'MCQ') {
    const correct = data.correct ?? question.correct_answer ?? '';
    result.autoScore = String(answer).toUpperCase() === String(correct).toUpperCase() ? points : 0;
    return result;
  }

  if (type === 'MULTI_SELECT') {
    const correct = Array.isArray(data.correct) ? data.correct.map(String) : [];
    const given = Array.isArray(answer) ? answer.map(String) : [];
    if (correct.length === 0) return result;
    const allMatch = correct.length === given.length && correct.every((c) => given.includes(c));
    result.autoScore = allMatch ? points : 0;
    return result;
  }

  if (type === 'TRUE_FALSE') {
    const correct = typeof data.correct === 'boolean'
      ? data.correct
      : typeof question.tfCorrect === 'boolean'
      ? question.tfCorrect
      : String(question.correct_answer || '').toUpperCase() === 'TRUE';
    const given = typeof answer === 'boolean'
      ? answer
      : String(answer).toUpperCase() === 'TRUE';
    result.autoScore = given === correct ? points : 0;
    return result;
  }

  if (type === 'MATCHING') {
    const correctPairs = Array.isArray(data.pairs) ? data.pairs : [];
    const givenPairs = Array.isArray(answer) ? answer : [];
    if (!correctPairs.length || !givenPairs.length) return result;
    const normalizePair = (pair) => `${normalizeText(pair.left)}::${normalizeText(pair.right)}`;
    const correctSet = new Set(correctPairs.map(normalizePair));
    const givenSet = new Set(givenPairs.map(normalizePair));
    const allMatch = correctSet.size === givenSet.size && [...correctSet].every((p) => givenSet.has(p));
    result.autoScore = allMatch ? points : 0;
    return result;
  }

  if (type === 'ORDERING') {
    const correctItems = Array.isArray(data.items) ? data.items : question.orderingItems ?? [];
    const given = Array.isArray(answer) ? answer : [];
    if (!correctItems.length || !given.length) return result;
    const match = correctItems.length === given.length && correctItems.every((item, idx) => item === given[idx]);
    result.autoScore = match ? points : 0;
    return result;
  }

  if (type === 'FILL_BLANK') {
    const blanks = Array.isArray(data.blanks) ? data.blanks : [];
    const expected = blanks[0] ?? question.blankAnswer ?? '';
    const given = String(answer).trim().toLowerCase();
    result.autoScore = expected && given && expected.trim().toLowerCase() === given ? points : 0;
    return result;
  }

  if (type === 'CALCULATION' || type === 'NUMERIC') {
    const expected = typeof data.answer === 'number' ? data.answer : null;
    const tolerance = typeof data.tolerance === 'number' ? data.tolerance : 0;
    const numeric = typeof answer === 'number' ? answer : Number(answer);
    if (expected === null || !Number.isFinite(numeric)) return result;
    result.autoScore = Math.abs(numeric - expected) <= tolerance ? points : 0;
    return result;
  }

  if (type === 'HOTSPOT') {
    const areas = Array.isArray(data.areas) ? data.areas : [];
    if (!areas.length || !answer || typeof answer !== 'object') return result;
    const x = Number(answer.x);
    const y = Number(answer.y);
    const hit = areas.some((area) => {
      const ax = Number(area.x);
      const ay = Number(area.y);
      const w = Number(area.width);
      const h = Number(area.height);
      return Number.isFinite(x) && Number.isFinite(y) && x >= ax && y >= ay && x <= ax + w && y <= ay + h;
    });
    result.autoScore = hit ? points : 0;
    return result;
  }

  result.requiresManual = true;
  return result;
};

module.exports = {
  coerceQuestionData,
  serializeQuestion,
  gradeAnswer,
  normalizeAnswer,
};

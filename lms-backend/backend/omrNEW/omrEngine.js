const path = require("path");
const fsp = require("fs").promises;
const prisma = require("../../prisma/client");
const { runWorker } = require("./runWorker");

const DEFAULT_TEMPLATE = path.join(__dirname, "templates", "default_v1.json");

async function loadTemplate(sheetType) {
  const templatePath = DEFAULT_TEMPLATE;
  const raw = await fsp.readFile(templatePath, "utf8");
  const template = JSON.parse(raw);
  if (sheetType) template.sheetType = sheetType;
  return template;
}

function buildAnswerKey(questions, options) {
  const validOptions = options || ["A", "B", "C", "D", "E"];
  return questions.map((q) => {
    const qType = q.type?.toUpperCase() || "MCQ";
    if (qType === "MCQ" || qType === "MULTI_SELECT") {
      const key = (q.correct_answer || "").toUpperCase().trim();
      return validOptions.includes(key) ? key : "";
    }
    if (qType === "TRUE_FALSE") {
      const isTrue = q.tfCorrect === true || (q.correct_answer || "").toUpperCase() === "TRUE";
      return isTrue ? "A" : "B";
    }
    return "";
  });
}

function computeSummary(perQuestion) {
  let scorable = 0;
  let correct = 0;
  let wrong = 0;
  let blank = 0;
  let ambiguous = 0;
  let marked = 0;

  for (const q of perQuestion) {
    if (q.status === "MARKED" || q.status === "CORRECT" || q.status === "WRONG" || q.status === "AMBIGUOUS") {
      marked += 1;
    }
    if (q.status === "NO_KEY") continue;
    scorable += 1;
    if (q.status === "CORRECT") correct += 1;
    else if (q.status === "WRONG") wrong += 1;
    else if (q.status === "AMBIGUOUS") ambiguous += 1;
    else if (q.status === "BLANK") blank += 1;
  }

  const scorePct = scorable > 0 ? Math.round((correct / scorable) * 100) : 0;
  return { correct, wrong, blank, ambiguous, marked, scorePct, scorableQuestions: scorable };
}

async function processAndGrade({ filePath, examId, sheetType, templateOverrides }) {
  const template = await loadTemplate(sheetType);

  if (templateOverrides && typeof templateOverrides === "object") {
    for (const [key, value] of Object.entries(templateOverrides)) {
      if (value !== undefined) template[key] = value;
    }
  }

  let questions = null;
  if (examId) {
    questions = await prisma.question.findMany({
      where: { examId },
      orderBy: { id: "asc" },
      select: {
        id: true,
        type: true,
        correct_answer: true,
        tfCorrect: true,
        points: true,
      },
    });

    if (questions.length === 0) {
      return {
        ok: false,
        error: "Exam has no questions",
        code: "NO_QUESTIONS",
      };
    }

    const overrideNumQuestions = Number(templateOverrides?.numQuestions);
    if (Number.isInteger(overrideNumQuestions) && overrideNumQuestions > 0) {
      template.numQuestions = overrideNumQuestions;
    } else {
      template.numQuestions = questions.length;
    }
  }

  const { resultJson, previewBase64 } = await runWorker(filePath, template);

  const answers = Array.isArray(resultJson?.answers) ? resultJson.answers : [];
  const answerMap = new Map();
  for (const ans of answers) {
    if (Number.isInteger(ans.index)) answerMap.set(ans.index, ans);
  }

  let perQuestion = [];
  let summary = { correct: 0, wrong: 0, blank: 0, ambiguous: 0, marked: 0, scorePct: 0 };

  if (examId) {
    const answerKey = buildAnswerKey(questions, template.options);

    perQuestion = questions.map((q, idx) => {
      const ans = answerMap.get(idx + 1) || {};
      const marked = ans.marked || null;
      const ambiguous = Boolean(ans.ambiguous);
      const correctKey = answerKey[idx] || null;

      let status = "NO_KEY";
      if (correctKey) {
        if (!marked) status = ambiguous ? "AMBIGUOUS" : "BLANK";
        else if (ambiguous) status = "AMBIGUOUS";
        else if (String(marked).toUpperCase() === String(correctKey).toUpperCase()) status = "CORRECT";
        else status = "WRONG";
      }

      return {
        index: idx + 1,
        questionId: q.id,
        marked,
        correct: correctKey,
        status,
        confidence: ans.confidence || 0,
        ambiguous,
        points: q.points || 1,
        bubbleScores: ans.bubbleScores || {},
        // Frontend compatibility for ReviewPanel
        confidenceBreakdown: {
          fillRatio: ans.fillRatio || ans.confidence || 0,
          noisePenalty: 0,
          differenceScore: 0
        }
      };
    });

    summary = computeSummary(perQuestion);
  } else {
    perQuestion = answers.map((ans) => {
      const isMarked = ans.marked || (ans.fillRatio && ans.fillRatio > 0.08); // Fallback check using new threshold
      let status = "BLANK";
      if (ans.ambiguous) status = "AMBIGUOUS";
      else if (isMarked) status = "MARKED";
      return {
        index: ans.index,
        marked: ans.marked || null,
        correct: null,
        status,
        confidence: ans.confidence || 0,
        ambiguous: Boolean(ans.ambiguous),
        bubbleScores: ans.bubbleScores || {},
        // Frontend compatibility
        confidenceBreakdown: {
          fillRatio: ans.fillRatio || ans.confidence || 0,
          noisePenalty: 0,
          differenceScore: 0
        }
      };
    });

    const blank = perQuestion.filter((q) => q.status === "BLANK").length;
    const ambiguous = perQuestion.filter((q) => q.status === "AMBIGUOUS").length;
    const marked = perQuestion.filter((q) => q.status === "MARKED").length;
    summary = { correct: 0, wrong: 0, blank, ambiguous, marked, scorePct: 0 };
  }

  return {
    ok: true,
    engine: "omrNEW",
    overlayImage: previewBase64,
    summary,
    perQuestion,
    raw: resultJson,
  };
}

module.exports = { processAndGrade };

import { useEffect, useState } from "react";
import downloadJson from "../lib/downloadJson.js";

export default function ImportExportModal({ open, onClose, onExport, onImport }) {
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(null);
  const [inputKey, setInputKey] = useState(0);

  useEffect(() => {
    if (!open) {
      setFile(null);
      setStatus(null);
      setSummary(null);
      setLoading(false);
      setInputKey((k) => k + 1);
    }
  }, [open]);

  if (!open) return null;

  const handleExport = async () => {
    setLoading(true);
    setStatus(null);
    try {
      const message = await onExport();
      setStatus({ type: "success", message: message || "Export complete." });
    } catch (err) {
      setStatus({ type: "error", message: err?.message || "Export failed." });
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    if (!file) {
      setStatus({ type: "error", message: "Select a JSON file to import." });
      return;
    }
    setLoading(true);
    setStatus(null);
    setSummary(null);
    try {
      const rawText = await file.text();
      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch (err) {
        throw new Error("Invalid JSON file.");
      }
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && Array.isArray(parsed.questions)
          ? parsed.questions
          : null;
      if (!list) {
        throw new Error("Expected an array of questions or { questions: [...] }.");
      }
      if (list.length === 0) {
        setStatus({ type: "info", message: "No questions found to import." });
        return;
      }

      const payloads = list.map((item, index) => normalizeQuestionPayload(item, index));
      const result = await onImport(payloads);
      const imported = result?.imported ?? 0;
      const failed = result?.failed ?? 0;
      setSummary({
        imported,
        failed,
        failures: result?.failures ?? [],
      });
      setStatus({ type: "success", message: `Imported ${imported} questions. Failed ${failed}.` });
      setFile(null);
      setInputKey((k) => k + 1);
    } catch (err) {
      setStatus({ type: "error", message: err?.message || "Import failed." });
    } finally {
      setLoading(false);
    }
  };

  const handleTemplateDownload = () => {
    const template = [
      {
        question_text: "What is 2 + 2?",
        question_type: "MCQ",
        option_a: "3",
        option_b: "4",
        option_c: "5",
        option_d: "6",
        correct_answer: "B",
      },
      {
        question_text: "The sky is blue.",
        question_type: "TRUE_FALSE",
        tf_correct: true,
      },
      {
        question_text: "The capital of France is ___.",
        question_type: "FILL_BLANK",
        blank_answer: "Paris",
      },
      {
        question_text: "Order the steps of the process.",
        question_type: "ORDERING",
        ordering_items: ["Step 1", "Step 2", "Step 3"],
      },
    ];
    downloadJson("question_template.json", template);
    setStatus({ type: "success", message: "Template downloaded." });
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,.55)",
        display: "grid",
        placeItems: "center",
        padding: 16,
        zIndex: 50,
      }}
      onClick={onClose}
    >
      <div
        className="modal panel stack-lg"
        style={{ width: "min(560px, 100%)", padding: 18 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between">
          <div className="h2">Import / Export</div>
          <button className="btn btn-ghost" type="button" onClick={onClose} disabled={loading}>
            Close
          </button>
        </div>

        <div className="stack">
          <div className="h2">Export JSON</div>
          <div className="subtle small">Download a JSON snapshot of the current question list.</div>
          <div className="row">
            <button className="btn" type="button" onClick={handleExport} disabled={loading}>
              {loading ? "Working..." : "Export JSON"}
            </button>
            <button className="btn btn-ghost" type="button" onClick={handleTemplateDownload} disabled={loading}>
              Download Template JSON
            </button>
          </div>
        </div>

        <div className="divider" />

        <div className="stack">
          <div className="h2">Import JSON</div>
          <div className="subtle small">Upload a JSON file with questions to add.</div>
          <input
            key={inputKey}
            type="file"
            accept="application/json"
            className="input"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            disabled={loading}
          />
          <button className="btn" type="button" onClick={handleImport} disabled={loading}>
            {loading ? "Working..." : "Import JSON"}
          </button>
        </div>

        {status ? <div className={`notice ${status.type}`}>{status.message}</div> : null}
        {summary && summary.failed > 0 ? (
          <details className="notice error">
            <summary>View {summary.failed} errors</summary>
            <div className="stack" style={{ marginTop: 8 }}>
              {summary.failures.map((fail, idx) => (
                <div key={`${fail.index}-${idx}`} className="subtle small">
                  #{fail.index + 1} {fail.title ? `(${fail.title})` : ""}: {fail.reason}
                </div>
              ))}
            </div>
          </details>
        ) : null}
      </div>
    </div>
  );
}

function normalizeQuestionPayload(raw, index) {
  const questionText = raw.question_text ?? raw.questionText ?? raw.text ?? "";
  if (!questionText) {
    throw new Error(`Item ${index + 1}: question_text is required.`);
  }
  const rawType = raw.question_type ?? raw.questionType ?? raw.type ?? "MCQ";
  const type = typeof rawType === "string" ? rawType.toUpperCase() : "MCQ";

  if (type === "ORDERING") {
    const orderingRaw = raw.ordering_items ?? raw.orderingItems ?? raw.orderingItemsText ?? [];
    const orderingItems = Array.isArray(orderingRaw)
      ? orderingRaw.map((item) => String(item).trim()).filter(Boolean)
      : String(orderingRaw)
          .split(/\r?\n|,/)
          .map((item) => item.trim())
          .filter(Boolean);
    if (orderingItems.length < 2) {
      throw new Error(`Item ${index + 1}: ordering_items must have at least 2 entries.`);
    }
    return {
      question_text: questionText,
      question_type: "ORDERING",
      ordering_items: orderingItems,
    };
  }

  if (type === "FILL_BLANK") {
    const blank = raw.blank_answer ?? raw.blankAnswer ?? "";
    if (!blank) {
      throw new Error(`Item ${index + 1}: blank_answer is required.`);
    }
    return {
      question_text: questionText,
      question_type: "FILL_BLANK",
      blank_answer: blank,
    };
  }

  if (type === "TRUE_FALSE") {
    const tfRaw =
      raw.tf_correct ?? raw.tfCorrect ?? raw.correct_answer ?? raw.correctAnswer ?? raw.correctOption;
    const tfCorrect =
      typeof tfRaw === "boolean"
        ? tfRaw
        : String(tfRaw || "").toUpperCase() === "TRUE";
    return {
      question_text: questionText,
      question_type: "TRUE_FALSE",
      tf_correct: tfCorrect,
    };
  }

  const optionA = raw.option_a ?? raw.optionA ?? "";
  const optionB = raw.option_b ?? raw.optionB ?? "";
  const optionC = raw.option_c ?? raw.optionC ?? "";
  const optionD = raw.option_d ?? raw.optionD ?? "";
  const correct = raw.correct_answer ?? raw.correctAnswer ?? raw.correct_option ?? raw.correctOption ?? "";
  if (!optionA || !optionB || !optionC || !optionD) {
    throw new Error(`Item ${index + 1}: options A-D are required.`);
  }
  if (!correct) {
    throw new Error(`Item ${index + 1}: correct_answer is required.`);
  }
  return {
    question_text: questionText,
    question_type: "MCQ",
    option_a: optionA,
    option_b: optionB,
    option_c: optionC,
    option_d: optionD,
    correct_answer: String(correct).toUpperCase(),
  };
}

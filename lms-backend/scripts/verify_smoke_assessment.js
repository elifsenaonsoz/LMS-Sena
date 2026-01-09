const baseCandidates = process.env.BASE_URL
  ? [process.env.BASE_URL]
  : ["http://localhost:3000", "http://127.0.0.1:3000", "http://[::1]:3000"];
let baseUrl = baseCandidates[0];
const email = process.env.SEED_INSTRUCTOR_EMAIL || "instructor_demo@example.com";
const password = process.env.SEED_INSTRUCTOR_PASSWORD || "Instructor123!";

const fetchJson = async (path, options = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { res, data, text };
};

const waitForHealth = async () => {
  const timeoutMs = 8000;
  for (const candidate of baseCandidates) {
    baseUrl = candidate;
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const res = await fetch(`${baseUrl}/health`);
        if (res.ok) return true;
      } catch {
        // ignore
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  return false;
};

const loginOrRegister = async (role) => {
  const login = await fetchJson("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (login.res.ok && login.data?.token) return login.data.token;

  await fetchJson("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, name: role, role }),
  });

  const retry = await fetchJson("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (retry.res.ok && retry.data?.token) return retry.data.token;
  return null;
};

const decodePayload = (token) => {
  if (!token) return "";
  const parts = token.split(".");
  if (parts.length < 2) return "";
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
    return payload || {};
  } catch {
    return {};
  }
};

const report = (results, ok, label, status, extra) => {
  const suffix = extra ? ` ${extra}` : "";
  if (ok) results.push(`PASS ${label} (status ${status})${suffix}`);
  else results.push(`FAIL ${label} (status ${status})${suffix}`);
  return ok;
};

const readFailure = (result) => {
  const contentType = result.res.headers.get("content-type") || "unknown";
  const text = typeof result.text === "string" ? result.text : "";
  const body = text.slice(0, 800);
  const json =
    result.data && typeof result.data === "object" ? JSON.stringify(result.data).slice(0, 800) : null;
  const code = result.data?.code;
  return { contentType, body, json, data: result.data, code };
};

async function main() {
  const results = [];
  let allOk = true;
  let courses = null;
  let exams = null;
  let questions = null;
  let blueprint = null;
  let blueprintSave = null;
  let gradebook = null;
  try {
    const ready = await waitForHealth();
    if (!ready) {
      console.error("FAIL verify_smoke_assessment");
      console.error(`Backend not reachable. Tried: ${baseCandidates.join(", ")}`);
      process.exit(1);
    }
    console.log(`Using API base ${baseUrl}`);

    const token = await loginOrRegister("INSTRUCTOR");
    if (!token) {
      console.error("FAIL verify_smoke_assessment");
      console.error("Unable to login or register instructor.");
      process.exit(1);
    }
    const payload = decodePayload(token);
    const userId = payload?.id || payload?.userId || payload?.sub;
    const decodedRole = payload?.role;
    console.log(`Using user ${email} (role: ${decodedRole || "unknown"})`);

    const authHeaders = { Authorization: `Bearer ${token}` };

    courses = await fetchJson("/courses", { headers: authHeaders });
    allOk =
      report(
        results,
        courses.res.ok && Array.isArray(courses.data) && courses.data.length > 0,
        "/courses",
        courses.res.status,
        Array.isArray(courses.data) ? `(count ${courses.data.length})` : ""
      ) && allOk;
    const ownedCourse =
      Array.isArray(courses.data) && userId
        ? courses.data.find(
            (course) =>
              course?.instructor?.id === userId ||
              course?.instructorId === userId
          )
        : null;
    const courseId = ownedCourse?.id || courses.data?.[0]?.id;
    if (!ownedCourse?.id) {
      console.error("FAIL verify_smoke_assessment");
      console.error("No courses owned by instructor; run seed:demo");
      results.forEach((line) => console.log(line));
      process.exit(1);
    }

    exams = await fetchJson(`/exams?courseId=${courseId}`, { headers: authHeaders });
    allOk =
      report(
        results,
        exams.res.ok && Array.isArray(exams.data) && exams.data.length > 0,
        "/exams?courseId",
        exams.res.status,
        Array.isArray(exams.data) ? `(count ${exams.data.length})` : ""
      ) && allOk;
    const examId = exams.data?.[0]?.id;

    if (!examId) {
      console.error("FAIL verify_smoke_assessment");
      console.error("No exams returned; run seed:demo");
      results.forEach((line) => console.log(line));
      process.exit(1);
    }

    questions = await fetchJson(`/questions?examId=${examId}`, { headers: authHeaders });
    allOk =
      report(
        results,
        questions.res.ok,
        "/questions?examId",
        questions.res.status,
        Array.isArray(questions.data) ? `(count ${questions.data.length})` : ""
      ) && allOk;

    const questionIds = Array.isArray(questions.data)
      ? questions.data.map((q) => q.id).filter((id) => Number.isInteger(id) && id > 0)
      : [];

    blueprint = await fetchJson(`/exams/${examId}/blueprint`, { headers: authHeaders });
    allOk =
      report(
        results,
        blueprint.res.ok,
        "/exams/:examId/blueprint",
        blueprint.res.status
      ) && allOk;

    blueprintSave = await fetchJson(`/exams/${examId}/blueprint`, {
      method: "PUT",
      headers: authHeaders,
      body: JSON.stringify({ sections: [] }),
    });
    allOk =
      report(
        results,
        blueprintSave.res.ok,
        "PUT /exams/:examId/blueprint",
        blueprintSave.res.status
      ) && allOk;

    const blueprintReload = await fetchJson(`/exams/${examId}/blueprint`, { headers: authHeaders });
    const reloadOk =
      blueprintReload.res.ok &&
      Array.isArray(blueprintReload.data?.sections) &&
      blueprintReload.data.sections.length === 0;
    allOk =
      report(
        results,
        reloadOk,
        "GET /exams/:examId/blueprint (after save)",
        blueprintReload.res.status,
        Array.isArray(blueprintReload.data?.sections)
          ? `(sections ${blueprintReload.data.sections.length})`
          : ""
      ) && allOk;

    if (questionIds.length) {
      const filledPayload = { sections: [{ mode: "FIXED", count: 1, questionIds: [questionIds[0]] }] };
      const blueprintSaveFilled = await fetchJson(`/exams/${examId}/blueprint`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify(filledPayload),
      });
      allOk =
        report(
          results,
          blueprintSaveFilled.res.ok,
          "PUT /exams/:examId/blueprint (filled)",
          blueprintSaveFilled.res.status
        ) && allOk;

      const blueprintReloadFilled = await fetchJson(`/exams/${examId}/blueprint`, { headers: authHeaders });
      const filledOk =
        blueprintReloadFilled.res.ok &&
        Array.isArray(blueprintReloadFilled.data?.sections) &&
        blueprintReloadFilled.data.sections.some(
          (section) =>
            Array.isArray(section.questionIds) && section.questionIds.includes(questionIds[0])
        );
      allOk =
        report(
          results,
          filledOk,
          "GET /exams/:examId/blueprint (filled)",
          blueprintReloadFilled.res.status
        ) && allOk;
    }

    gradebook = await fetchJson(`/courses/${courseId}/gradebook`, { headers: authHeaders });
    allOk =
      report(results, gradebook.res.ok, "/courses/:courseId/gradebook", gradebook.res.status) &&
      allOk;

    if (allOk) {
      console.log("PASS verify_smoke_assessment");
      results.forEach((line) => console.log(line));
    } else {
      const failures = [];
      if (courses && !courses.res.ok) {
        const info = readFailure(courses);
        const detail = info.json || info.body;
        const codeSuffix = info.code ? ` code=${info.code}` : "";
        failures.push(`/courses ${courses.res.status} ${info.contentType}${codeSuffix} ${detail}`);
      }
      if (exams && !exams.res.ok) {
        const info = readFailure(exams);
        const detail = info.json || info.body;
        const codeSuffix = info.code ? ` code=${info.code}` : "";
        failures.push(`/exams?courseId ${exams.res.status} ${info.contentType}${codeSuffix} ${detail}`);
      }
      if (questions && !questions.res.ok) {
        const info = readFailure(questions);
        const detail = info.json || info.body;
        const codeSuffix = info.code ? ` code=${info.code}` : "";
        failures.push(`/questions?examId ${questions.res.status} ${info.contentType}${codeSuffix} ${detail}`);
      }
      if (blueprint && !blueprint.res.ok) {
        const info = readFailure(blueprint);
        const detail = info.json || info.body;
        const codeSuffix = info.code ? ` code=${info.code}` : "";
        failures.push(`/exams/:examId/blueprint ${blueprint.res.status} ${info.contentType}${codeSuffix} ${detail}`);
      }
      if (blueprintSave && !blueprintSave.res.ok) {
        const info = readFailure(blueprintSave);
        const detail = info.json || info.body;
        const codeSuffix = info.code ? ` code=${info.code}` : "";
        failures.push(`PUT /exams/:examId/blueprint ${blueprintSave.res.status} ${info.contentType}${codeSuffix} ${detail}`);
      }
      if (gradebook && !gradebook.res.ok) {
        const info = readFailure(gradebook);
        const detail = info.json || info.body;
        const codeSuffix = info.code ? ` code=${info.code}` : "";
        failures.push(`/courses/:courseId/gradebook ${gradebook.res.status} ${info.contentType}${codeSuffix} ${detail}`);
      }
      console.error("FAIL verify_smoke_assessment");
      results.forEach((line) => console.log(line));
      failures.forEach((line) => console.error(line));
      process.exit(1);
    }
  } catch (err) {
    console.error("FAIL verify_smoke_assessment");
    console.error(err.message);
    process.exit(1);
  }
}

main();

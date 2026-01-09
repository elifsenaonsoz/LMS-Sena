const baseUrl = process.env.API_BASE || "http://localhost:3000";
const instructorEmail = process.env.SEED_INSTRUCTOR_EMAIL || "instructor_demo@example.com";
const instructorPassword = process.env.SEED_INSTRUCTOR_PASSWORD || "Instructor123!";
const studentEmail = process.env.SEED_STUDENT_EMAIL || "student_demo@example.com";
const studentPassword = process.env.SEED_STUDENT_PASSWORD || "Student123!";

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

const decodePayload = (token) => {
  if (!token) return {};
  const parts = token.split(".");
  if (parts.length < 2) return {};
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    return JSON.parse(Buffer.from(padded, "base64").toString("utf8")) || {};
  } catch {
    return {};
  }
};

const loginOrRegister = async (email, password, role) => {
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

const readFailure = (result) => {
  const contentType = result.res.headers.get("content-type") || "unknown";
  const text = typeof result.text === "string" ? result.text : "";
  const body = text.slice(0, 800);
  const json =
    result.data && typeof result.data === "object" ? JSON.stringify(result.data).slice(0, 800) : null;
  return { contentType, body, json };
};

const report = (results, ok, label, status, extra) => {
  const suffix = extra ? ` ${extra}` : "";
  results.push(`${ok ? "PASS" : "FAIL"} ${label} (status ${status})${suffix}`);
  return ok;
};

async function main() {
  const results = [];
  const failures = [];
  let allOk = true;

  const instructorToken = await loginOrRegister(instructorEmail, instructorPassword, "INSTRUCTOR");
  if (!instructorToken) {
    console.error("FAIL verify_course_content_pack");
    console.error("Unable to login or register instructor.");
    process.exit(1);
  }

  const instructorPayload = decodePayload(instructorToken);
  const instructorId = instructorPayload?.id || instructorPayload?.userId;
  console.log(`Instructor: ${instructorEmail} (id: ${instructorId || "unknown"})`);

  const instructorHeaders = { Authorization: `Bearer ${instructorToken}` };

  const courses = await fetchJson("/courses", { headers: instructorHeaders });
  const hasCourses = courses.res.ok && Array.isArray(courses.data) && courses.data.length > 0;
  allOk = report(results, hasCourses, "/courses", courses.res.status) && allOk;
  if (!hasCourses) {
    failures.push(`/courses ${courses.res.status}`);
  }

  const ownedCourse =
    Array.isArray(courses.data) && instructorId
      ? courses.data.find(
          (course) => course?.instructor?.id === instructorId || course?.instructorId === instructorId
        )
      : null;
  const courseId = ownedCourse?.id || courses.data?.[0]?.id;
  if (!courseId) {
    console.error("FAIL verify_course_content_pack");
    console.error("No courses available; run seed:demo");
    results.forEach((line) => console.log(line));
    process.exit(1);
  }

  const createModule = await fetchJson(`/courses/${courseId}/modules`, {
    method: "POST",
    headers: instructorHeaders,
    body: JSON.stringify({ title: "API Module", description: "Module created by verify script" }),
  });
  allOk = report(results, createModule.res.ok, "POST /courses/:courseId/modules", createModule.res.status) && allOk;
  const moduleId = createModule.data?.module?.id || createModule.data?.moduleId || createModule.data?.id;
  if (!moduleId) {
    allOk = report(results, false, "moduleId missing", createModule.res.status) && allOk;
  }
  if (!moduleId) {
    console.error("FAIL verify_course_content_pack");
    results.forEach((line) => console.log(line));
    process.exit(1);
  }

  const createItem = await fetchJson(`/modules/${moduleId}/items`, {
    method: "POST",
    headers: instructorHeaders,
    body: JSON.stringify({
      title: "API Item",
      type: "MARKDOWN",
      content: "## API Note\nThis content was created by verify script.",
    }),
  });
  allOk = report(results, createItem.res.ok, "POST /modules/:moduleId/items", createItem.res.status) && allOk;
  const itemId = createItem.data?.item?.id || createItem.data?.id;
  if (!itemId) {
    allOk = report(results, false, "itemId missing", createItem.res.status) && allOk;
  }
  if (!itemId) {
    console.error("FAIL verify_course_content_pack");
    results.forEach((line) => console.log(line));
    process.exit(1);
  }

  const listModules = await fetchJson(`/courses/${courseId}/modules`, { headers: instructorHeaders });
  const modulesOk = listModules.res.ok && Array.isArray(listModules.data?.modules);
  allOk = report(results, modulesOk, "GET /courses/:courseId/modules", listModules.res.status) && allOk;

  const listItems = await fetchJson(`/modules/${moduleId}/items`, { headers: instructorHeaders });
  const itemsOk = listItems.res.ok && Array.isArray(listItems.data?.items);
  allOk = report(results, itemsOk, "GET /modules/:moduleId/items", listItems.res.status) && allOk;

  if (Array.isArray(listModules.data?.modules) && listModules.data.modules.length > 1) {
    const reordered = [...listModules.data.modules].reverse().map((mod, index) => ({
      id: mod.id,
      orderIndex: index + 1,
    }));
    const reorderModules = await fetchJson(`/modules/${moduleId}/reorder`, {
      method: "POST",
      headers: instructorHeaders,
      body: JSON.stringify(reordered),
    });
    allOk =
      report(results, reorderModules.res.ok, "POST /modules/:moduleId/reorder", reorderModules.res.status) &&
      allOk;
  }

  if (Array.isArray(listItems.data?.items) && listItems.data.items.length > 0) {
    const reorderedItems = [...listItems.data.items].reverse().map((item, index) => ({
      id: item.id,
      orderIndex: index + 1,
    }));
    const reorderItems = await fetchJson(`/modules/${moduleId}/items/reorder`, {
      method: "POST",
      headers: instructorHeaders,
      body: JSON.stringify(reorderedItems),
    });
    allOk =
      report(results, reorderItems.res.ok, "POST /modules/:moduleId/items/reorder", reorderItems.res.status) &&
      allOk;
  }

  const updateModule = await fetchJson(`/modules/${moduleId}`, {
    method: "PUT",
    headers: instructorHeaders,
    body: JSON.stringify({ title: "API Module Updated" }),
  });
  allOk = report(results, updateModule.res.ok, "PUT /modules/:moduleId", updateModule.res.status) && allOk;

  const updateItem = await fetchJson(`/items/${itemId}`, {
    method: "PUT",
    headers: instructorHeaders,
    body: JSON.stringify({ title: "API Item Updated" }),
  });
  allOk = report(results, updateItem.res.ok, "PUT /items/:itemId", updateItem.res.status) && allOk;

  const studentToken = await loginOrRegister(studentEmail, studentPassword, "STUDENT");
  if (!studentToken) {
    console.error("FAIL verify_course_content_pack");
    console.error("Unable to login or register student.");
    process.exit(1);
  }
  console.log(`Student: ${studentEmail}`);

  const studentHeaders = { Authorization: `Bearer ${studentToken}` };
  const studentModules = await fetchJson(`/courses/${courseId}/modules`, { headers: studentHeaders });
  allOk = report(results, studentModules.res.ok, "GET /courses/:courseId/modules (student)", studentModules.res.status) && allOk;

  const progress = await fetchJson(`/items/${itemId}/progress`, {
    method: "POST",
    headers: studentHeaders,
    body: JSON.stringify({ status: "DONE", progressPct: 100, lastPosition: { pct: 1 } }),
  });
  allOk = report(results, progress.res.ok, "POST /items/:itemId/progress", progress.res.status) && allOk;

  const deleteItem = await fetchJson(`/items/${itemId}`, {
    method: "DELETE",
    headers: instructorHeaders,
  });
  allOk = report(results, deleteItem.res.ok, "DELETE /items/:itemId", deleteItem.res.status) && allOk;

  const deleteModule = await fetchJson(`/modules/${moduleId}`, {
    method: "DELETE",
    headers: instructorHeaders,
  });
  allOk = report(results, deleteModule.res.ok, "DELETE /modules/:moduleId", deleteModule.res.status) && allOk;

  if (!allOk) {
    const failed = [courses, createModule, createItem, listModules, listItems, updateModule, updateItem, progress];
    failed.forEach((result) => {
      if (result && !result.res.ok) {
        const info = readFailure(result);
        failures.push(`${result.res.status} ${info.contentType} ${info.json || info.body}`);
      }
    });
    console.error("FAIL verify_course_content_pack");
    results.forEach((line) => console.log(line));
    failures.forEach((line) => console.error(line));
    process.exit(1);
  }

  console.log("PASS verify_course_content_pack");
  results.forEach((line) => console.log(line));
}

main().catch((err) => {
  console.error("FAIL verify_course_content_pack");
  console.error(err.message);
  process.exit(1);
});

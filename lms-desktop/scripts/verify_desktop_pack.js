const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const results = [];
let ok = true;

const requireFile = (rel) => {
  const full = path.join(root, rel);
  const exists = fs.existsSync(full);
  results.push(`${exists ? "PASS" : "FAIL"} ${rel}`);
  if (!exists) ok = false;
};

const readJson = (rel) => {
  const full = path.join(root, rel);
  return JSON.parse(fs.readFileSync(full, "utf8"));
};

requireFile("package.json");
requireFile("src/main.js");
requireFile("src/preload.js");
requireFile("src/offline_viewer/index.html");
requireFile("src/device_check/index.html");
requireFile("assets/icon.png");

const pkg = readJson("package.json");
const scripts = pkg.scripts || {};
const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };

const requireScript = (name) => {
  const exists = Boolean(scripts[name]);
  results.push(`${exists ? "PASS" : "FAIL"} script:${name}`);
  if (!exists) ok = false;
};

const requireDep = (name) => {
  const exists = Boolean(deps[name]);
  results.push(`${exists ? "PASS" : "FAIL"} dep:${name}`);
  if (!exists) ok = false;
};

requireScript("dev");
requireScript("build:web");
requireScript("dist");
requireScript("verify:desktop");

["electron", "electron-builder", "electron-updater", "electron-store", "electron-log"].forEach(requireDep);

const build = pkg.build || {};
const hasMac = Array.isArray(build.mac?.target) && build.mac.target.length > 0;
const hasWin = Array.isArray(build.win?.target) && build.win.target.length > 0;
const hasExtra = Array.isArray(build.extraResources) && build.extraResources.length > 0;
results.push(`${hasMac ? "PASS" : "FAIL"} build:mac targets`);
results.push(`${hasWin ? "PASS" : "FAIL"} build:win targets`);
results.push(`${hasExtra ? "PASS" : "FAIL"} build:extraResources`);
if (!hasMac || !hasWin || !hasExtra) ok = false;

if (ok) {
  console.log("PASS verify_desktop_pack");
  results.forEach((line) => console.log(line));
  process.exit(0);
}

console.error("FAIL verify_desktop_pack");
results.forEach((line) => console.log(line));
process.exit(1);

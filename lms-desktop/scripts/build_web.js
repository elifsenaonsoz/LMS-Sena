const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..", "..");
const webRoot = path.join(root, "lms-frontend");
const outDir = path.join(root, "lms-desktop", "resources", "web");

const copyDir = (src, dest) => {
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(srcPath, destPath);
    else fs.copyFileSync(srcPath, destPath);
  }
};

try {
  execSync("npm run build", { cwd: webRoot, stdio: "inherit" });
} catch (err) {
  console.error("Failed to build frontend.");
  process.exit(1);
}

const distDir = path.join(webRoot, "dist");
if (!fs.existsSync(distDir)) {
  console.error("Frontend dist folder missing.");
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
copyDir(distDir, outDir);
console.log("Web assets copied to", outDir);

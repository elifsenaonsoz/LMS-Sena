const { app, BrowserWindow, Menu, Tray, dialog, shell, session, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
// electron-store is loaded lazily after app.isReady() to avoid init issues
const log = require("electron-log");
// electron-updater is loaded lazily in setupAutoUpdater() to avoid init errors

const isDev = process.env.NODE_ENV === "development";
const apiBase = process.env.LMS_API_BASE || "http://localhost:3000";
let mainWindow = null;
let tray = null;
let activeDownload = null;
let store = null;
let Store = null; // Loaded lazily

// Simple prompt replacement using messageBox + input from webContents
const showInputPrompt = async (parentWindow, title, label) => {
  // For now, use a simple approach: ask via messageBox with buttons
  // In production, could create a small HTML window for proper input
  const result = await dialog.showMessageBox(parentWindow, {
    type: "question",
    title: title,
    message: label,
    detail: "Enter the Course ID in the web app's console and call: window.syncCourse(id)",
    buttons: ["OK"],
  });
  return null; // Return null, user will use console method
};

const getWebRoot = () => path.join(process.resourcesPath, "resources", "web", "index.html");

const createMainWindow = () => {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    show: true,
    title: "LMS Desktop",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false, // Allow loading from Vite dev server
    },
  });

  // Enable @electron/remote for this window (required by electron-prompt)
  // REMOVED: require("@electron/remote/main").enable(mainWindow.webContents);

  if (isDev) {
    mainWindow.loadURL("http://localhost:5173");
    // Open DevTools in dev mode to see errors
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(getWebRoot());
  }

  // Log page load events for debugging
  mainWindow.webContents.on("did-finish-load", () => {
    log.info("Page loaded successfully");
  });

  mainWindow.webContents.on("did-fail-load", (event, errorCode, errorDescription) => {
    log.error(`Page failed to load: ${errorCode} - ${errorDescription}`);
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
};

const openOfflineViewer = () => {
  const viewer = new BrowserWindow({
    width: 980,
    height: 720,
    title: "Offline Viewer",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  viewer.loadFile(path.join(__dirname, "offline_viewer", "index.html"));
};

const openDeviceCheck = () => {
  const viewer = new BrowserWindow({
    width: 860,
    height: 640,
    title: "Device Check",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  viewer.loadFile(path.join(__dirname, "device_check", "index.html"));
};

const createTray = () => {
  const iconPath = path.join(__dirname, "..", "assets", "icon.png");
  tray = new Tray(iconPath);
  tray.setToolTip("LMS Desktop");
  tray.on("double-click", () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  const menu = Menu.buildFromTemplate([
    {
      label: "Open LMS",
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: "Hide LMS",
      click: () => {
        if (mainWindow) mainWindow.hide();
      },
    },
    {
      label: "Open Offline Viewer",
      click: openOfflineViewer,
    },
    {
      label: "Device Check (Webcam/Mic)",
      click: openDeviceCheck,
    },
    { type: "separator" },
    {
      label: "Quit",
      click: () => app.quit(),
    },
  ]);
  tray.setContextMenu(menu);
};

const setDownloadFolder = async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openDirectory", "createDirectory"],
  });
  if (result.canceled || !result.filePaths?.length) return;
  store.set("downloadFolder", result.filePaths[0]);
};

const getAuthToken = async () => {
  if (!mainWindow) return null;
  try {
    const token = await mainWindow.webContents.executeJavaScript(
      "localStorage.getItem('token')",
      true
    );
    return token;
  } catch (err) {
    log.warn("Unable to read token", err);
    return null;
  }
};

const ensureDir = (dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
};

const downloadFile = async (url, destPath) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  ensureDir(path.dirname(destPath));
  fs.writeFileSync(destPath, buffer);
};

const syncCourseContent = async () => {
  if (!mainWindow) return;

  // Use simple dialog instead of electron-prompt
  await showInputPrompt(mainWindow, "Sync Course Content", "Course ID");
  // For now, sync is done via IPC from renderer. Show message:
  dialog.showMessageBox(mainWindow, {
    type: "info",
    title: "Sync Course Content",
    message: "Use the app's Courses page to sync content for offline use.",
  });
  return;

  /* Optimized Sync Logic */
  const token = await getAuthToken();
  if (!token) {
    dialog.showErrorBox("Missing token", "Please sign in to the LMS first.");
    return;
  }

  // Use the efficient endpoint (same as Mobile)
  const headers = { Authorization: `Bearer ${token}` };
  const res = await fetch(`${apiBase}/courses/${courseId}/content`, { headers });
  if (!res.ok) {
    dialog.showErrorBox("Sync failed", `Content request failed (${res.status})`);
    return;
  }
  const payload = await res.json();
  const modules = Array.isArray(payload.modules) ? payload.modules : [];

  const offlineRoot = path.join(app.getPath("userData"), "offline");
  const filesDir = path.join(offlineRoot, "files");
  ensureDir(filesDir);

  // Download logic remains similar but iterates specific items
  for (const mod of modules) {
    for (const item of mod.items || []) {
      const type = String(item.type || "").toUpperCase();
      if (!item.url) continue;
      // Only download offline-capable files (PDF, Video? File)
      // Note: Video files might be huge, check Article 6 "Download Manager" (0.8) supports large files.
      // We will perform the download.
      if (type !== "PDF" && type !== "FILE" && type !== "VIDEO") {
        continue;
      }
      try {
        const urlPath = new URL(item.url).pathname;
        const baseName = path.basename(urlPath) || `item_${item.id}.bin`;
        const dest = path.join(filesDir, `${item.id}_${baseName}`);

        // If file exists and size matches, maybe skip? For now, simplistic overwrite.
        await downloadFile(item.url, dest);
        item.url = `file://${dest}`; // Update URL to local path for offline viewer
        item.cached = true;
      } catch (err) {
        log.warn(`Download failed for item ${item.id}`, err);
      }
    }
  }

  const finalPayload = {
    courseId: Number(courseId),
    syncedAt: new Date().toISOString(),
    modules: modules,
  };
  ensureDir(offlineRoot);
  fs.writeFileSync(path.join(offlineRoot, `course_${courseId}.json`), JSON.stringify(finalPayload, null, 2));
  dialog.showMessageBox({ message: `Offline content cached (${modules.length} modules).`, type: "info" });
};

const setupDownloads = () => {
  session.defaultSession.on("will-download", (event, item) => {
    const folder = store.get("downloadFolder") || app.getPath("downloads");
    const filename = item.getFilename();
    item.setSavePath(path.join(folder, filename));
    activeDownload = item;

    item.on("updated", () => {
      if (!mainWindow) return;
      if (item.isPaused()) return;
      const received = item.getReceivedBytes();
      const total = item.getTotalBytes();
      const percent = total > 0 ? received / total : 0;
      mainWindow.setProgressBar(percent);
    });

    item.on("done", () => {
      if (mainWindow) mainWindow.setProgressBar(-1);
      activeDownload = null;
    });
  });
};

const cancelActiveDownload = () => {
  if (activeDownload && !activeDownload.isDestroyed()) {
    activeDownload.cancel();
  }
};

const buildMenu = () => {
  const template = [
    {
      label: "LMS",
      submenu: [
        { label: "Open LMS", click: () => mainWindow?.show() },
        { label: "Open Offline Viewer", click: openOfflineViewer },
        { label: "Device Check (Webcam/Mic)", click: openDeviceCheck },
        { type: "separator" },
        { label: "Sync Course Content for Offline...", click: syncCourseContent },
        { label: "Set Download Folder...", click: setDownloadFolder },
        { label: "Cancel Active Download", click: cancelActiveDownload },
        { type: "separator" },
        {
          label: "Check for Updates",
          click: () => {
            if (!isDev) {
              const { autoUpdater } = require("electron-updater");
              autoUpdater.checkForUpdatesAndNotify();
            }
          },
        },
        { type: "separator" },
        { label: "Quit", click: () => app.quit() },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
};

const setupAutoUpdater = () => {
  // Lazy load electron-updater to avoid initialization before app.isReady()
  const { autoUpdater } = require("electron-updater");
  autoUpdater.logger = log;
  autoUpdater.autoDownload = false;
  if (!isDev) {
    autoUpdater.checkForUpdatesAndNotify();
  }
};

const wireIpc = () => {
  const { ipcMain } = require("electron");
  ipcMain.handle("offline:getCourses", () => {
    const offlineDir = path.join(app.getPath("userData"), "offline");
    if (!fs.existsSync(offlineDir)) return [];
    return fs
      .readdirSync(offlineDir)
      .filter((name) => name.startsWith("course_") && name.endsWith(".json"))
      .map((name) => ({
        id: Number(name.replace("course_", "").replace(".json", "")),
        file: path.join(offlineDir, name),
      }));
  });

  ipcMain.handle("offline:getCourse", (event, courseId) => {
    const offlineDir = path.join(app.getPath("userData"), "offline");
    const filePath = path.join(offlineDir, `course_${courseId}.json`);
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  });

  ipcMain.handle("desktop:openExternal", (event, url) => {
    if (!url) return false;
    return shell.openExternal(url);
  });
};

app.whenReady().then(() => {
  // Lazy load electron-store after app is ready
  Store = require("electron-store");
  store = new Store({
    defaults: {
      downloadFolder: app.getPath("downloads"),
    },
  });
  createMainWindow();
  createTray();
  buildMenu();
  setupDownloads();
  setupAutoUpdater();
  wireIpc();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (!mainWindow) createMainWindow();
});

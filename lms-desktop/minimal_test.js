// Minimal Electron test - no dependencies
const electron = require("electron");
console.log("Electron module:", typeof electron);
console.log("Electron app:", electron.app);
console.log("Electron BrowserWindow:", electron.BrowserWindow);

if (electron.app) {
    electron.app.whenReady().then(() => {
        console.log("App ready!");
        new electron.BrowserWindow({ width: 400, height: 300 }).loadURL("data:text/html,<h1>Hello Electron</h1>");
    });
} else {
    console.log("ERROR: app is undefined");
    process.exit(1);
}

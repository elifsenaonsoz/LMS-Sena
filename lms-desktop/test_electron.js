// Minimal test to debug Electron app
console.log("Starting...");
console.log("Electron module:", require.resolve("electron"));
const electron = require("electron");
console.log("Electron object keys:", Object.keys(electron));
console.log("app:", electron.app);
if (electron.app) {
    electron.app.whenReady().then(() => {
        console.log("App is ready!");
        electron.app.quit();
    });
} else {
    console.log("app is undefined - exiting");
    process.exit(1);
}

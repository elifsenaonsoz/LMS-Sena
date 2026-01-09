const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  getOfflineCourses: () => ipcRenderer.invoke("offline:getCourses"),
  getOfflineCourse: (courseId) => ipcRenderer.invoke("offline:getCourse", courseId),
  openExternal: (url) => ipcRenderer.invoke("desktop:openExternal", url),
});

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("tubevault", {
  getVaultState: () => ipcRenderer.invoke("vault:getState"),
  chooseVault: () => ipcRenderer.invoke("vault:choose"),
  useDefaultVault: () => ipcRenderer.invoke("vault:useDefault"),
  listTracks: () => ipcRenderer.invoke("library:list"),
  fetchMetadata: (sourceUrl) => ipcRenderer.invoke("metadata:fetch", sourceUrl),
  startDownload: (sourceUrl) => ipcRenderer.invoke("downloads:start", sourceUrl)
});

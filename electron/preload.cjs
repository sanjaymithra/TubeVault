const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("tubevault", {
  setTheme: (theme) => ipcRenderer.invoke("theme:set", theme),
  getVaultState: () => ipcRenderer.invoke("vault:getState"),
  chooseVault: () => ipcRenderer.invoke("vault:choose"),
  useDefaultVault: () => ipcRenderer.invoke("vault:useDefault"),
  listTracks: () => ipcRenderer.invoke("library:list"),
  rescanLibrary: () => ipcRenderer.invoke("library:rescan"),
  deleteTrack: (trackId) => ipcRenderer.invoke("library:deleteTrack", trackId),
  markPlayed: (trackId) => ipcRenderer.invoke("library:markPlayed", trackId),
  resetListeningStats: () => ipcRenderer.invoke("stats:resetListening"),
  fetchMetadata: (sourceUrl) => ipcRenderer.invoke("metadata:fetch", sourceUrl),
  startDownload: (sourceUrl, prefetchedMetadata) => ipcRenderer.invoke("downloads:start", sourceUrl, prefetchedMetadata),
  listDownloads: () => ipcRenderer.invoke("downloads:list"),
  pauseDownload: (downloadId) => ipcRenderer.invoke("downloads:pause", downloadId),
  resumeDownload: (downloadId) => ipcRenderer.invoke("downloads:resume", downloadId),
  deleteDownload: (downloadId) => ipcRenderer.invoke("downloads:delete", downloadId),
  listMemes: () => ipcRenderer.invoke("memes:list"),
  startMemeDownload: (sourceUrl) => ipcRenderer.invoke("memes:startDownload", sourceUrl),
  importFiles: () => ipcRenderer.invoke("imports:files"),
  choosePlaylistCover: () => ipcRenderer.invoke("playlists:chooseCover"),
  getStats: () => ipcRenderer.invoke("stats:get"),
  openVault: () => ipcRenderer.invoke("storage:openVault"),
  listPlaylists: () => ipcRenderer.invoke("playlists:list"),
  getPlaylistCovers: () => ipcRenderer.invoke("playlists:getCovers"),
  setPlaylistCover: (playlistId, coverUrl) => ipcRenderer.invoke("playlists:setCover", playlistId, coverUrl),
  createPlaylist: (name) => ipcRenderer.invoke("playlists:create", name),
  deletePlaylist: (playlistId) => ipcRenderer.invoke("playlists:delete", playlistId),
  addTrackToPlaylist: (playlistId, trackId) => ipcRenderer.invoke("playlists:addTrack", playlistId, trackId),
  removeTrackFromPlaylist: (playlistId, trackId) => ipcRenderer.invoke("playlists:removeTrack", playlistId, trackId),
  onLibraryChanged: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("library:changed", listener);
    return () => ipcRenderer.removeListener("library:changed", listener);
  },
  onDownloadsChanged: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("downloads:changed", listener);
    return () => ipcRenderer.removeListener("downloads:changed", listener);
  },
  onMemesChanged: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("memes:changed", listener);
    return () => ipcRenderer.removeListener("memes:changed", listener);
  }
});

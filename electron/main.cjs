const { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } = require("electron");
const { DatabaseSync } = require("node:sqlite");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const ffmpegPath = require("ffmpeg-static");

const isDev = process.env.TUBEVAULT_DEV === "1";
const appData = path.join(os.homedir(), ".tubevault");
const configPath = path.join(appData, "config.json");
const playlistCoversPath = path.join(appData, "playlist-covers.json");
const appIconPath = path.join(__dirname, "..", "assets", "brand", "tubevault-icon.png");
const packagedResourcesPath = process.resourcesPath || process.cwd();
const resolvedFfmpegPath = ffmpegPath ? ffmpegPath.replace("app.asar", "app.asar.unpacked") : "";
const toolsBinDir = process.platform === "win32" ? "Scripts" : "bin";
const ytDlpExecutable = process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp";
const supportedAudio = new Set([".mp3", ".wav", ".flac", ".m4a", ".aac", ".ogg", ".opus", ".webm"]);
const supportedVideo = new Set([".mp4", ".mov", ".m4v", ".webm"]);
const ytDlpPath =
  process.env.TUBEVAULT_YTDLP_PATH ||
  (app.isPackaged
    ? path.join(packagedResourcesPath, ".tubevault-tools", toolsBinDir, ytDlpExecutable)
    : path.join(process.cwd(), ".tubevault-tools", toolsBinDir, ytDlpExecutable));
const ytDlpPythonPath = app.isPackaged
  ? path.join(packagedResourcesPath, ".tubevault-tools", toolsBinDir, process.platform === "win32" ? "python.exe" : "python")
  : "";

let mainWindow = null;
let db = null;
let vaultDirectory = "";
let mediaServer = null;
let mediaBaseUrl = "";
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const hasVault = () => Boolean(db && vaultDirectory);
const mimeTypes = new Map([
  [".aac", "audio/aac"],
  [".flac", "audio/flac"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".m4a", "audio/mp4"],
  [".m4v", "video/mp4"],
  [".mov", "video/quicktime"],
  [".mp4", "video/mp4"],
  [".mp3", "audio/mpeg"],
  [".ogg", "audio/ogg"],
  [".opus", "audio/ogg"],
  [".png", "image/png"],
  [".webm", "audio/webm"],
  [".webp", "image/webp"],
  [".wav", "audio/wav"]
]);

const sanitizeFileName = (value) =>
  value
    .replace(/[<>:"/\\|?*]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "Untitled";

const ensureDir = async (dir) => {
  await fsp.mkdir(dir, { recursive: true });
};

const vaultPaths = () => ({
  audio: path.join(vaultDirectory, "audio"),
  thumbnails: path.join(vaultDirectory, "thumbnails"),
  memes: path.join(vaultDirectory, "memes"),
  backups: path.join(vaultDirectory, "backups"),
  database: path.join(vaultDirectory, "database")
});

const loadPlaylistCovers = async () => {
  try {
    return JSON.parse(await fsp.readFile(playlistCoversPath, "utf8"));
  } catch {
    return {};
  }
};

const savePlaylistCovers = async (covers) => {
  await ensureDir(appData);
  await fsp.writeFile(playlistCoversPath, JSON.stringify(covers, null, 2), "utf8");
};

const loadConfig = async () => {
  try {
    return JSON.parse(await fsp.readFile(configPath, "utf8"));
  } catch {
    return {};
  }
};

const saveConfig = async (config) => {
  await ensureDir(appData);
  await fsp.writeFile(configPath, JSON.stringify(config, null, 2));
};

const createSchema = () => {
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS tracks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      album TEXT,
      duration INTEGER,
      thumbnailPath TEXT,
      audioPath TEXT NOT NULL UNIQUE,
      sourceUrl TEXT,
      sourceType TEXT NOT NULL,
      fileSize INTEGER NOT NULL DEFAULT 0,
      downloadDate TEXT,
      addedAt TEXT NOT NULL,
      playCount INTEGER NOT NULL DEFAULT 0,
      lastPlayed TEXT
    );
    CREATE TABLE IF NOT EXISTS playlists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS playlistTracks (
      playlistId TEXT NOT NULL,
      trackId TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (playlistId, trackId),
      FOREIGN KEY (playlistId) REFERENCES playlists(id) ON DELETE CASCADE,
      FOREIGN KEY (trackId) REFERENCES tracks(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS downloads (
      id TEXT PRIMARY KEY,
      sourceUrl TEXT NOT NULL,
      status TEXT NOT NULL,
      progress REAL NOT NULL DEFAULT 0,
      speed TEXT,
      eta TEXT,
      errorMessage TEXT,
      createdAt TEXT NOT NULL,
      completedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS memes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      creator TEXT NOT NULL,
      duration INTEGER,
      thumbnailPath TEXT,
      videoPath TEXT NOT NULL UNIQUE,
      sourceUrl TEXT,
      fileSize INTEGER NOT NULL DEFAULT 0,
      addedAt TEXT NOT NULL,
      playCount INTEGER NOT NULL DEFAULT 0,
      lastPlayed TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tracks_added ON tracks(addedAt DESC);
    CREATE INDEX IF NOT EXISTS idx_tracks_search ON tracks(title, artist, album);
  `);
};

const initVault = async (dir) => {
  vaultDirectory = dir;
  await ensureDir(vaultDirectory);
  const paths = vaultPaths();
  await Promise.all(Object.values(paths).map(ensureDir));
  db = new DatabaseSync(path.join(paths.database, "tubevault.sqlite"));
  createSchema();
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run("vaultDirectory", vaultDirectory);
  db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)").run("theme", "dark");
  db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)").run("audioQuality", "best");
  db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)").run("scanOnStartup", "true");
  await saveConfig({ vaultDirectory });
  await recoverLibrary();
  await ensureMediaServer();
};

const rowToTrack = (row) => ({
  ...row,
  audioUrl: mediaBaseUrl ? `${mediaBaseUrl}/track/${encodeURIComponent(row.id)}/audio` : "",
  thumbnailUrl: row.thumbnailPath && mediaBaseUrl ? `${mediaBaseUrl}/track/${encodeURIComponent(row.id)}/thumbnail` : "",
  duration: row.duration ?? null,
  album: row.album ?? "",
  thumbnailPath: row.thumbnailPath ?? "",
  sourceUrl: row.sourceUrl ?? "",
  downloadDate: row.downloadDate ?? "",
  lastPlayed: row.lastPlayed ?? ""
});

const rowToMeme = (row) => ({
  ...row,
  videoUrl: mediaBaseUrl ? `${mediaBaseUrl}/meme/${encodeURIComponent(row.id)}/video` : "",
  thumbnailUrl: row.thumbnailPath && mediaBaseUrl ? `${mediaBaseUrl}/meme/${encodeURIComponent(row.id)}/thumbnail` : "",
  duration: row.duration ?? null,
  thumbnailPath: row.thumbnailPath ?? "",
  sourceUrl: row.sourceUrl ?? "",
  lastPlayed: row.lastPlayed ?? ""
});

const sendJson = (response, status, body) => {
  response.writeHead(status, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Range, Content-Type",
    "Access-Control-Allow-Methods": "GET,HEAD,OPTIONS",
    "Content-Type": "application/json"
  });
  response.end(JSON.stringify(body));
};

const getTrackMediaPath = (requestUrl) => {
  if (!hasVault()) return "";
  const match = requestUrl.match(/^\/(track|meme)\/([^/]+)\/(audio|video|thumbnail)$/);
  if (!match) return "";
  const mediaType = match[1];
  const mediaId = decodeURIComponent(match[2]);
  const kind = match[3];
  const row =
    mediaType === "track"
      ? db.prepare("SELECT audioPath, thumbnailPath FROM tracks WHERE id = ?").get(mediaId)
      : db.prepare("SELECT videoPath, thumbnailPath FROM memes WHERE id = ?").get(mediaId);
  if (!row) return "";
  const filePath = kind === "thumbnail" ? row.thumbnailPath : mediaType === "track" ? row.audioPath : row.videoPath;
  if (!filePath) return "";
  const resolved = path.resolve(filePath);
  const allowedRoots = [path.resolve(vaultPaths().audio), path.resolve(vaultPaths().memes), path.resolve(vaultPaths().thumbnails)];
  return allowedRoots.some((root) => resolved.startsWith(root)) ? resolved : "";
};

const serveMediaFile = async (request, response, filePath) => {
  const stats = await fsp.stat(filePath);
  const contentType = mimeTypes.get(path.extname(filePath).toLowerCase()) || "application/octet-stream";
  const range = request.headers.range;
  const commonHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Accept-Ranges": "bytes",
    "Content-Type": contentType
  };

  if (range) {
    const [startRaw, endRaw] = range.replace("bytes=", "").split("-");
    const start = Number.parseInt(startRaw, 10);
    const end = endRaw ? Number.parseInt(endRaw, 10) : stats.size - 1;
    response.writeHead(206, {
      ...commonHeaders,
      "Content-Length": end - start + 1,
      "Content-Range": `bytes ${start}-${end}/${stats.size}`
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    fs.createReadStream(filePath, { start, end }).pipe(response);
    return;
  }

  response.writeHead(200, {
    ...commonHeaders,
    "Content-Length": stats.size
  });
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  fs.createReadStream(filePath).pipe(response);
};

const ensureMediaServer = async () => {
  if (mediaServer) return;
  mediaServer = http.createServer(async (request, response) => {
    try {
      if (request.method === "OPTIONS") {
        sendJson(response, 204, {});
        return;
      }
      if (request.method !== "GET" && request.method !== "HEAD") {
        sendJson(response, 405, { error: "Method not allowed" });
        return;
      }
      const filePath = getTrackMediaPath(request.url || "");
      if (!filePath || !fs.existsSync(filePath)) {
        sendJson(response, 404, { error: "Media not found" });
        return;
      }
      await serveMediaFile(request, response, filePath);
    } catch (error) {
      sendJson(response, 500, { error: error instanceof Error ? error.message : "Media server error" });
    }
  });
  await new Promise((resolve, reject) => {
    mediaServer.once("error", reject);
    mediaServer.listen(0, "127.0.0.1", resolve);
  });
  const address = mediaServer.address();
  mediaBaseUrl = typeof address === "object" && address ? `http://127.0.0.1:${address.port}` : "";
};

const listTracks = () =>
  hasVault()
    ? db
        .prepare("SELECT * FROM tracks ORDER BY datetime(addedAt) DESC")
        .all()
        .map(rowToTrack)
    : [];

const listMemes = () =>
  hasVault()
    ? db
        .prepare("SELECT * FROM memes ORDER BY datetime(addedAt) DESC")
        .all()
        .map(rowToMeme)
    : [];

const walkMedia = async (dir, extensions) => {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const filePath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walkMedia(filePath, extensions)));
    if (entry.isFile() && extensions.has(path.extname(entry.name).toLowerCase())) files.push(filePath);
  }
  return files;
};

const walkAudio = async (dir) => walkMedia(dir, supportedAudio);

const recoverLibrary = async () => {
  const paths = vaultPaths();
  await Promise.all(Object.values(paths).map(ensureDir));
  const files = await walkAudio(paths.audio);
  const existing = new Map(db.prepare("SELECT id, audioPath FROM tracks").all().map((row) => [row.audioPath, row.id]));

  for (const filePath of files) {
    if (existing.has(filePath)) continue;

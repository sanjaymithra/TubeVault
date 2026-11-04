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

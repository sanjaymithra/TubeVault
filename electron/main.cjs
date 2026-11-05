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
    const stats = await fsp.stat(filePath);
    const title = path.basename(filePath, path.extname(filePath));
    db.prepare(
      `INSERT INTO tracks
       (id, title, artist, album, duration, thumbnailPath, audioPath, sourceUrl, sourceType, fileSize, downloadDate, addedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id(), title, "Unknown Artist", "", null, "", filePath, "", "filesystem", stats.size, "", now());
  }

  const tracked = db.prepare("SELECT id, audioPath FROM tracks").all();
  for (const track of tracked) {
    if (!fs.existsSync(track.audioPath)) {
      db.prepare("DELETE FROM tracks WHERE id = ?").run(track.id);
    }
  }

  const memeFiles = await walkMedia(paths.memes, supportedVideo);
  const existingMemes = new Map(db.prepare("SELECT id, videoPath FROM memes").all().map((row) => [row.videoPath, row.id]));
  for (const filePath of memeFiles) {
    if (existingMemes.has(filePath)) continue;
    const stats = await fsp.stat(filePath);
    const title = path.basename(filePath, path.extname(filePath));
    db.prepare(
      `INSERT INTO memes
       (id, title, creator, duration, thumbnailPath, videoPath, sourceUrl, fileSize, addedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id(), title, "Unknown Creator", null, "", filePath, "", stats.size, now());
  }
  const trackedMemes = db.prepare("SELECT id, videoPath FROM memes").all();
  for (const meme of trackedMemes) {
    if (!fs.existsSync(meme.videoPath)) {
      db.prepare("DELETE FROM memes WHERE id = ?").run(meme.id);
    }
  }
};

const getStats = async () => {
  if (!hasVault()) {
    return {
      totalTracks: 0,
      storageUsed: 0,
      totalPlayTime: 0,
      recentlyAdded: [],
      vaultDirectory: "",
      encryptionLabel: "Local Storage",
      diskFreeBytes: 0,
      diskTotalBytes: 0
    };
  }
  const tracks = listTracks();
  const memes = listMemes();
  const totalBytes = tracks.reduce((sum, track) => sum + Number(track.fileSize || 0), 0);
  const totalMemeBytes = memes.reduce((sum, meme) => sum + Number(meme.fileSize || 0), 0);
  const totalDuration = tracks.reduce((sum, track) => sum + Number(track.duration || 0), 0);
  let diskFreeBytes = 0;
  let diskTotalBytes = 0;
  try {
    const fsStats = await fsp.statfs(vaultDirectory);
    diskFreeBytes = Number(fsStats.bavail) * Number(fsStats.bsize);
    diskTotalBytes = Number(fsStats.blocks) * Number(fsStats.bsize);
  } catch {
    // ignore statfs errors
  }
  return {
    totalTracks: tracks.length,
    storageUsed: totalBytes + totalMemeBytes,
    totalPlayTime: totalDuration,
    recentlyAdded: tracks.slice(0, 6),
    vaultDirectory,
    encryptionLabel: "Local Storage",
    diskFreeBytes,
    diskTotalBytes
  };
};

const runCommand = (command, args, onData, onSpawn) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: process.cwd() });
    onSpawn?.(child);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      stdout += text;
      onData?.(text);
    });
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      onData?.(text);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stdout.trim());
      else reject(new Error(stderr.trim() || `${command} exited with code ${code}`));
    });
  });

const isPythonScript = (filePath) => {
  try {
    const fd = fs.openSync(filePath, "r");
    const buf = Buffer.alloc(128);
    const bytesRead = fs.readSync(fd, buf, 0, 128, 0);
    fs.closeSync(fd);
    const header = buf.subarray(0, bytesRead).toString("utf8");
    return header.startsWith("#!") && header.toLowerCase().includes("python");
  } catch {
    return false;
  }
};

const findNodeRuntime = () => {
  const candidates = [
    process.env.TUBEVAULT_NODE_PATH,
    "/opt/homebrew/bin/node",
    "/usr/local/bin/node",
    "/usr/bin/node"
  ].filter(Boolean);

  try {
    const nvmDir = path.join(os.homedir(), ".nvm", "versions", "node");
    if (fs.existsSync(nvmDir)) {
      const versions = fs.readdirSync(nvmDir).sort().reverse();
      for (const version of versions) {
        candidates.push(path.join(nvmDir, version, "bin", "node"));
      }
    }
  } catch {
    // ignore nvm lookup errors
  }

  return candidates.find((candidate) => fs.existsSync(candidate)) || "";
};

const nodeRuntimePath = findNodeRuntime();

const formatFriendlyError = (err) => {
  const raw = err instanceof Error ? err.message : String(err || "");
  const lower = raw.toLowerCase();
  if (lower.includes("duplicate")) return "This item is already in your vault.";
  if (lower.includes("403") || lower.includes("forbidden")) {
    return "YouTube blocked this download. Please try again in a moment.";
  }
  if (lower.includes("404") || lower.includes("unavailable") || lower.includes("private")) {
    return "This video is private or no longer available.";
  }
  if (lower.includes("sign in") || lower.includes("age") || lower.includes("members-only")) {
    return "This video requires sign-in and cannot be downloaded.";
  }
  if (lower.includes("enotfound") || lower.includes("etimedout") || lower.includes("econnrefused") || lower.includes("network")) {
    return "No internet connection. Please check your network and try again.";
  }
  if (lower.includes("unsupported url") || lower.includes("not a valid url") || lower.includes("invalid url")) {
    return "This link isn't supported. Please paste a valid media link.";
  }
  if (lower.includes("no audio file")) return "Could not save the audio file. Please try again.";
  return "Something went wrong. Please try again.";
};

const runYtDlp = (args, onData, onSpawn) => {
  const runtimeArgs = ["--no-warnings", ...(nodeRuntimePath ? ["--js-runtimes", `node:${nodeRuntimePath}`] : [])];
  const fullArgs = [...runtimeArgs, ...args];
  return app.isPackaged && !process.env.TUBEVAULT_YTDLP_PATH && ytDlpPythonPath && fs.existsSync(ytDlpPythonPath) && isPythonScript(ytDlpPath)
    ? runCommand(ytDlpPythonPath, [ytDlpPath, ...fullArgs], onData, onSpawn)
    : runCommand(ytDlpPath, fullArgs, onData, onSpawn);
};

const activeDownloads = new Map();

const extractYouTubeId = (rawUrl) => {
  try {
    const parsed = new globalThis.URL(rawUrl);
    if (parsed.hostname.includes("youtu.be")) return parsed.pathname.slice(1).split("/")[0] || null;
    if (parsed.hostname.includes("youtube.com")) {
      return parsed.searchParams.get("v") || parsed.pathname.split("/").filter(Boolean).pop() || null;
    }
  } catch {
    return null;
  }
  return null;
};

const fetchYouTubeFastMetadata = async (sourceUrl) => {
  const videoId = extractYouTubeId(sourceUrl);
  if (!videoId) return null;
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const controller = new globalThis.AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 3500);
  try {
    const [oembedRes, pageRes] = await Promise.allSettled([
      fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`, { signal: controller.signal }),
      fetch(canonicalUrl, { signal: controller.signal, headers: { "Accept-Language": "en-US,en;q=0.9" } })
    ]);
    if (oembedRes.status !== "fulfilled" || !oembedRes.value.ok) return null;
    const oembed = await oembedRes.value.json();
    let duration = null;
    if (pageRes.status === "fulfilled" && pageRes.value.ok) {
      const html = await pageRes.value.text();
      const match = html.match(/"lengthSeconds":"(\d+)"/);
      if (match) duration = Number(match[1]) * 1000;
    }
    return {
      title: oembed.title || "Untitled audio",
      artist: oembed.author_name || "Unknown creator",
      album: "",
      duration,
      thumbnail: oembed.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      sourceUrl,
      sourceType: "youtube"
    };
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
};

const fetchMetadata = async (sourceUrl) => {
  const fast = await fetchYouTubeFastMetadata(sourceUrl);
  if (fast) return fast;
  try {
    const raw = await runYtDlp(["--dump-single-json", "--no-playlist", sourceUrl]);
    const data = JSON.parse(raw);
    return {
      title: data.title || "Untitled audio",
      artist: data.uploader || data.channel || "Unknown creator",
      album: "",
      duration: typeof data.duration === "number" ? Math.round(data.duration * 1000) : null,
      thumbnail: data.thumbnail || "",
      sourceUrl,
      sourceType: "youtube"
    };
  } catch (err) {
    throw new Error(formatFriendlyError(err));
  }
};

const downloadThumbnail = async (thumbnailUrl, trackId) => {
  if (!thumbnailUrl) return "";
  try {
    const response = await fetch(thumbnailUrl);
    if (!response.ok) return "";
    const ext = thumbnailUrl.includes(".webp") ? ".webp" : ".jpg";
    const output = path.join(vaultPaths().thumbnails, `${trackId}${ext}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    await fsp.writeFile(output, bytes);
    return output;
  } catch {
    return "";
  }
};

const parseProgress = (line) => {
  const percent = line.match(/(\d+(?:\.\d+)?)%/);
  const speed = line.match(/at\s+([^\s]+)/);
  const eta = line.match(/ETA\s+([^\s]+)/);
  return {
    progress: percent ? Math.min(0.96, 0.12 + (Number(percent[1]) / 100) * 0.84) : undefined,
    speed: speed?.[1],
    eta: eta?.[1]
  };
};

const startDownload = async (sourceUrl, prefetchedMetadata = null) => {
  const existing = db.prepare("SELECT id FROM tracks WHERE sourceUrl = ?").get(sourceUrl);
  if (existing) throw new Error("Duplicate media already exists in your vault.");

  const downloadId = id();
  db.prepare(
    "INSERT INTO downloads (id, sourceUrl, status, progress, createdAt) VALUES (?, ?, ?, ?, ?)"
  ).run(downloadId, sourceUrl, "queued", 0.04, now());

  queueMicrotask(async () => {
    try {
      let metadata = prefetchedMetadata && prefetchedMetadata.title ? prefetchedMetadata : null;
      if (!metadata) {
        updateDownload(downloadId, "fetching_metadata", 0.06);
        metadata = await fetchMetadata(sourceUrl);
      }
      const trackId = id();
      const fileBase = `${sanitizeFileName(metadata.artist)} - ${sanitizeFileName(metadata.title)} - ${trackId}`;
      const outputTemplate = path.join(vaultPaths().audio, `${fileBase}.%(ext)s`);

      const entry = { child: null, paused: false, cancelled: false, trackId };
      activeDownloads.set(downloadId, entry);

      updateDownload(downloadId, "downloading", 0.12);
      const thumbnailPromise = downloadThumbnail(metadata.thumbnail, trackId);
      await runYtDlp(
        [
          "--newline",
          "--no-playlist",
          "--no-mtime",
          "--no-cache-dir",
          "--concurrent-fragments",
          "4",
          "--http-chunk-size",
          "10M",
          "-f",
          "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio/best",
          "-o",
          outputTemplate,
          sourceUrl
        ],
        (line) => {
          if (entry.cancelled) return;
          const progress = parseProgress(line);
          if (progress.progress !== undefined) {
            db.prepare("UPDATE downloads SET progress = ?, speed = ?, eta = ? WHERE id = ?").run(
              progress.progress,
              progress.speed || "",
              progress.eta || "",
              downloadId
            );
            mainWindow?.webContents.send("downloads:changed");
          }
        },
        (child) => {
          entry.child = child;
        }
      );

      if (entry.cancelled) {
        activeDownloads.delete(downloadId);
        return;
      }
      activeDownloads.delete(downloadId);

      updateDownload(downloadId, "processing", 0.97);
      const [files, thumbnailPath] = await Promise.all([
        fsp.readdir(vaultPaths().audio),
        thumbnailPromise
      ]);
      const audioFile = files.find((file) => file.includes(trackId));
      if (!audioFile) throw new Error("Download finished but no audio file was written.");
      const audioPath = path.join(vaultPaths().audio, audioFile);
      const stats = await fsp.stat(audioPath);

      updateDownload(downloadId, "indexing", 0.99);
      db.prepare(
        `INSERT INTO tracks
         (id, title, artist, album, duration, thumbnailPath, audioPath, sourceUrl, sourceType, fileSize, downloadDate, addedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        trackId,
        metadata.title,
        metadata.artist,
        metadata.album,
        metadata.duration,
        thumbnailPath,
        audioPath,
        sourceUrl,
        metadata.sourceType,
        stats.size,
        now(),
        now()
      );
      updateDownload(downloadId, "completed", 1, "", now());
      mainWindow?.webContents.send("library:changed");
    } catch (error) {
      const entry = activeDownloads.get(downloadId);
      activeDownloads.delete(downloadId);
      if (entry?.cancelled) return;
      db.prepare("UPDATE downloads SET status = ?, errorMessage = ? WHERE id = ?").run(
        "failed",
        formatFriendlyError(error),
        downloadId
      );
      mainWindow?.webContents.send("downloads:changed");
    }
  });

  return downloadId;
};

const startMemeDownload = async (sourceUrl) => {
  const existing = db.prepare("SELECT id FROM memes WHERE sourceUrl = ?").get(sourceUrl);
  if (existing) throw new Error("Duplicate meme already exists in your vault.");

  const downloadId = id();
  db.prepare(
    "INSERT INTO downloads (id, sourceUrl, status, progress, createdAt) VALUES (?, ?, ?, ?, ?)"
  ).run(downloadId, sourceUrl, "queued", 0, now());

  queueMicrotask(async () => {
    try {
      updateDownload(downloadId, "fetching_metadata", 0.05);
      const metadata = await fetchMetadata(sourceUrl);
      const memeId = id();
      const fileBase = `${sanitizeFileName(metadata.artist)} - ${sanitizeFileName(metadata.title)} - ${memeId}`;
      const outputTemplate = path.join(vaultPaths().memes, `${fileBase}.%(ext)s`);

      updateDownload(downloadId, "downloading", 0.1);
      await runYtDlp(
        [
          "--newline",
          "--no-playlist",
          "--no-mtime",
          "--ffmpeg-location",
          resolvedFfmpegPath,
          "--merge-output-format",
          "mp4",
          "-f",
          "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best[ext=mp4]/best",
          "-o",
          outputTemplate,
          sourceUrl
        ].filter(Boolean),
        (line) => {
          const progress = parseProgress(line);
          if (progress.progress !== undefined) {
            db.prepare("UPDATE downloads SET progress = ?, speed = ?, eta = ? WHERE id = ?").run(
              progress.progress,
              progress.speed || "",
              progress.eta || "",
              downloadId
            );
            mainWindow?.webContents.send("downloads:changed");
          }
        }
      );

      updateDownload(downloadId, "processing", 0.98);
      const files = await fsp.readdir(vaultPaths().memes);
      const videoFile = files.find((file) => file.includes(memeId));
      if (!videoFile) throw new Error("Download finished but no MP4 file was written.");
      const videoPath = path.join(vaultPaths().memes, videoFile);
      const stats = await fsp.stat(videoPath);
      const thumbnailPath = await downloadThumbnail(metadata.thumbnail, memeId);

      updateDownload(downloadId, "indexing", 0.99);
      db.prepare(
        `INSERT INTO memes
         (id, title, creator, duration, thumbnailPath, videoPath, sourceUrl, fileSize, addedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        memeId,
        metadata.title,
        metadata.artist,
        metadata.duration,
        thumbnailPath,
        videoPath,
        sourceUrl,
        stats.size,
        now()
      );
      updateDownload(downloadId, "completed", 1, "", now());
      mainWindow?.webContents.send("memes:changed");
      mainWindow?.webContents.send("library:changed");
    } catch (error) {
      db.prepare("UPDATE downloads SET status = ?, errorMessage = ? WHERE id = ?").run(
        "failed",
        error instanceof Error ? error.message : "Meme download failed",
        downloadId
      );
      mainWindow?.webContents.send("downloads:changed");
    }
  });

  return downloadId;
};

const updateDownload = (downloadId, status, progress, errorMessage = "", completedAt = "") => {
  db.prepare(
    "UPDATE downloads SET status = ?, progress = ?, errorMessage = ?, completedAt = ? WHERE id = ?"
  ).run(status, progress, errorMessage, completedAt, downloadId);
  mainWindow?.webContents.send("downloads:changed");
};

const importFiles = async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openFile", "multiSelections"],
    filters: [{ name: "Audio", extensions: Array.from(supportedAudio).map((ext) => ext.slice(1)) }]
  });
  if (result.canceled) return [];

  const imported = [];
  for (const file of result.filePaths) {
    const trackId = id();
    const ext = path.extname(file);
    const title = path.basename(file, ext);
    const target = path.join(vaultPaths().audio, `${sanitizeFileName(title)} - ${trackId}${ext}`);
    await fsp.copyFile(file, target);
    const stats = await fsp.stat(target);
    db.prepare(
      `INSERT INTO tracks
       (id, title, artist, album, duration, thumbnailPath, audioPath, sourceUrl, sourceType, fileSize, downloadDate, addedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(trackId, title, "Unknown Artist", "", null, "", target, "", "local_import", stats.size, "", now());
    imported.push(trackId);
  }
  mainWindow?.webContents.send("library:changed");
  return imported;
};

const listDownloads = () =>
  hasVault() ? db.prepare("SELECT * FROM downloads ORDER BY datetime(createdAt) DESC LIMIT 20").all() : [];

const listPlaylists = () =>
  hasVault()
    ? db.prepare("SELECT * FROM playlists ORDER BY datetime(updatedAt) DESC").all().map((playlist) => ({
        ...playlist,
        trackIds: db.prepare("SELECT trackId FROM playlistTracks WHERE playlistId = ? ORDER BY position ASC").all(playlist.id).map((row) => row.trackId)
      }))
    : [];

const createPlaylist = (name) => {
  const playlistId = id();
  db.prepare("INSERT INTO playlists (id, name, createdAt, updatedAt) VALUES (?, ?, ?, ?)").run(
    playlistId,
    name || "New Playlist",
    now(),
    now()
  );
  return playlistId;
};

const createWindow = async () => {
  nativeTheme.themeSource = "light";
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 980,
    minWidth: 1100,
    minHeight: 720,
    title: "TubeVault",
    icon: appIconPath,
    backgroundColor: "#d8dad4",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (isDev) await mainWindow.loadURL("http://127.0.0.1:5173");
  else await mainWindow.loadFile(path.join(__dirname, "..", "dist-desktop", "index.html"));
};

ipcMain.handle("theme:set", async (_event, theme) => {
  const next = theme === "dark" ? "dark" : "light";
  nativeTheme.themeSource = next;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setBackgroundColor(next === "dark" ? "#171a19" : "#d8dad4");
  }
});
ipcMain.handle("vault:getState", async () => ({ configured: Boolean(vaultDirectory), vaultDirectory }));
ipcMain.handle("vault:choose", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Choose TubeVault Location",
    properties: ["openDirectory", "createDirectory"]
  });
  if (result.canceled || !result.filePaths[0]) return { configured: false };
  await initVault(result.filePaths[0]);
  return { configured: true, vaultDirectory };
});
ipcMain.handle("vault:useDefault", async () => {
  await initVault(path.join(os.homedir(), "Music", "TubeVault"));
  return { configured: true, vaultDirectory };
});
ipcMain.handle("library:list", async () => listTracks());
ipcMain.handle("library:rescan", async () => {
  await recoverLibrary();
  return listTracks();
});
ipcMain.handle("library:deleteTrack", async (_event, trackId) => {
  const track = db.prepare("SELECT * FROM tracks WHERE id = ?").get(trackId);
  if (track) {
    await fsp.rm(track.audioPath, { force: true });
    if (track.thumbnailPath) await fsp.rm(track.thumbnailPath, { force: true });
    db.prepare("DELETE FROM playlistTracks WHERE trackId = ?").run(trackId);
    if (track.sourceUrl) {
      db.prepare("DELETE FROM downloads WHERE sourceUrl = ?").run(track.sourceUrl);
    }
    db.prepare("DELETE FROM tracks WHERE id = ?").run(trackId);
    mainWindow?.webContents.send("downloads:changed");
    mainWindow?.webContents.send("library:changed");
  }
  return listTracks();
});
ipcMain.handle("library:markPlayed", async (_event, trackId) => {
  db.prepare("UPDATE tracks SET playCount = playCount + 1, lastPlayed = ? WHERE id = ?").run(now(), trackId);
});
ipcMain.handle("stats:resetListening", async () => {
  if (hasVault()) {
    db.prepare("UPDATE tracks SET playCount = 0, lastPlayed = ''").run();
  }
});
ipcMain.handle("metadata:fetch", async (_event, sourceUrl) => fetchMetadata(sourceUrl));
ipcMain.handle("downloads:start", async (_event, sourceUrl, prefetchedMetadata) =>
  startDownload(sourceUrl, prefetchedMetadata)
);
ipcMain.handle("downloads:list", async () => listDownloads());
ipcMain.handle("downloads:pause", async (_event, downloadId) => {
  const entry = activeDownloads.get(downloadId);
  if (entry?.child && !entry.paused) {
    entry.paused = true;
    try {
      entry.child.kill("SIGSTOP");
    } catch {
      // ignore if process already ended
    }
    db.prepare("UPDATE downloads SET status = ? WHERE id = ?").run("paused", downloadId);
    mainWindow?.webContents.send("downloads:changed");
  }
});
ipcMain.handle("downloads:resume", async (_event, downloadId) => {
  const entry = activeDownloads.get(downloadId);
  if (entry?.child && entry.paused) {
    entry.paused = false;
    try {
      entry.child.kill("SIGCONT");
    } catch {
      // ignore if process already ended
    }
    db.prepare("UPDATE downloads SET status = ? WHERE id = ?").run("downloading", downloadId);
    mainWindow?.webContents.send("downloads:changed");
  }
});
ipcMain.handle("downloads:delete", async (_event, downloadId) => {
  const entry = activeDownloads.get(downloadId);
  if (entry) {
    entry.cancelled = true;
    if (entry.child) {
      try {
        if (entry.paused) entry.child.kill("SIGCONT");
        entry.child.kill("SIGTERM");
      } catch {
        // ignore
      }
    }
    activeDownloads.delete(downloadId);
    if (entry.trackId && hasVault()) {
      try {
        const files = await fsp.readdir(vaultPaths().audio);
        for (const file of files) {
          if (file.includes(entry.trackId)) {
            await fsp.rm(path.join(vaultPaths().audio, file), { force: true });
          }
        }
      } catch {
        // ignore
      }
    }
  }
  db.prepare("DELETE FROM downloads WHERE id = ?").run(downloadId);
  mainWindow?.webContents.send("downloads:changed");
});
ipcMain.handle("memes:list", async () => listMemes());
ipcMain.handle("memes:startDownload", async (_event, sourceUrl) => startMemeDownload(sourceUrl));
ipcMain.handle("imports:files", async () => importFiles());
ipcMain.handle("playlists:chooseCover", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Choose Playlist Cover",
    properties: ["openFile"],
    filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }]
  });
  if (result.canceled || !result.filePaths[0]) return "";
  const filePath = result.filePaths[0];
  const ext = path.extname(filePath).toLowerCase().replace(".", "") || "png";
  const mime = ext === "jpg" ? "jpeg" : ext;
  const bytes = await fsp.readFile(filePath);
  return `data:image/${mime};base64,${bytes.toString("base64")}`;
});
ipcMain.handle("stats:get", async () => getStats());
ipcMain.handle("storage:openVault", async () => shell.openPath(vaultDirectory));
ipcMain.handle("playlists:list", async () => listPlaylists());
ipcMain.handle("playlists:getCovers", async () => loadPlaylistCovers());
ipcMain.handle("playlists:setCover", async (_event, playlistId, coverUrl) => {
  const covers = await loadPlaylistCovers();
  if (coverUrl) covers[playlistId] = coverUrl;
  else delete covers[playlistId];
  await savePlaylistCovers(covers);
  return covers;
});
ipcMain.handle("playlists:create", async (_event, name) => createPlaylist(name));
ipcMain.handle("playlists:delete", async (_event, playlistId) => {
  db.prepare("DELETE FROM playlists WHERE id = ?").run(playlistId);
});
ipcMain.handle("playlists:addTrack", async (_event, playlistId, trackId) => {
  const max = db.prepare("SELECT COALESCE(MAX(position), -1) AS max FROM playlistTracks WHERE playlistId = ?").get(playlistId).max;
  db.prepare("INSERT OR IGNORE INTO playlistTracks (playlistId, trackId, position) VALUES (?, ?, ?)").run(playlistId, trackId, max + 1);
  db.prepare("UPDATE playlists SET updatedAt = ? WHERE id = ?").run(now(), playlistId);
});
ipcMain.handle("playlists:removeTrack", async (_event, playlistId, trackId) => {
  db.prepare("DELETE FROM playlistTracks WHERE playlistId = ? AND trackId = ?").run(playlistId, trackId);
  db.prepare("UPDATE playlists SET updatedAt = ? WHERE id = ?").run(now(), playlistId);
});

app.whenReady().then(async () => {
  const config = await loadConfig();
  if (config.vaultDirectory) {
    try {
      await initVault(config.vaultDirectory);
    } catch {
      vaultDirectory = "";
    }
  }
  await createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

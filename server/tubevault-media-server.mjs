import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { mkdir, readdir, stat } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";

const root = resolve(process.cwd(), ".tubevault-media");
const host = "127.0.0.1";
const port = Number(process.env.TUBEVAULT_MEDIA_PORT ?? 4317);
const ytDlpCommand = process.env.TUBEVAULT_YTDLP_PATH ?? resolve(process.cwd(), ".tubevault-tools/bin/yt-dlp");

const mimeTypes = new Map([
  [".m4a", "audio/mp4"],
  [".mp3", "audio/mpeg"],
  [".webm", "audio/webm"],
  [".opus", "audio/ogg"],
  [".ogg", "audio/ogg"],
  [".wav", "audio/wav"],
  [".json", "application/json"]
]);

const sendJson = (response, status, body) => {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS"
  });
  response.end(JSON.stringify(body));
};

const readJson = async (request) => {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
};

const run = (command, args) =>
  new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { cwd: process.cwd() });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolvePromise(stdout.trim());
      } else {
        reject(new Error(stderr.trim() || `${command} exited with code ${code}`));
      }
    });
  });

const getMetadata = async (url) => {
  const raw = await run(ytDlpCommand, ["--dump-single-json", "--no-playlist", url]);
  const data = JSON.parse(raw);
  return {
    title: typeof data.title === "string" ? data.title : "Untitled audio",
    artist: typeof data.uploader === "string" ? data.uploader : "Unknown channel",
    thumbnail: typeof data.thumbnail === "string" ? data.thumbnail : "",
    durationMs: typeof data.duration === "number" ? Math.round(data.duration * 1000) : null
  };
};

const downloadAudio = async (url) => {
  await mkdir(root, { recursive: true });
  const id = randomUUID();
  const outputTemplate = join(root, `${id}.%(ext)s`);
  const metadata = await getMetadata(url);

  await run(ytDlpCommand, [
    "--no-playlist",
    "--no-mtime",
    "-f",
    "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio/best",
    "-o",
    outputTemplate,
    url
  ]);

  const files = await readdir(root);
  const fileName = files.find((file) => file.startsWith(`${id}.`));
  if (!fileName) {
    throw new Error("Download finished, but no audio file was written.");
  }

  return {
    id,
    ...metadata,
    fileName,
    localFilePath: `http://${host}:${port}/media/${encodeURIComponent(fileName)}`,
    savedPath: join(root, fileName)
  };
};

const serveMedia = async (request, response) => {
  const encoded = request.url?.replace("/media/", "") ?? "";
  const fileName = decodeURIComponent(encoded);
  const filePath = resolve(root, fileName);

  if (!filePath.startsWith(root)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }

  const fileStat = await stat(filePath);
  const range = request.headers.range;
  const contentType = mimeTypes.get(extname(filePath).toLowerCase()) ?? "application/octet-stream";

  if (range) {
    const [startRaw, endRaw] = range.replace(/bytes=/, "").split("-");
    const start = Number.parseInt(startRaw, 10);
    const end = endRaw ? Number.parseInt(endRaw, 10) : fileStat.size - 1;
    response.writeHead(206, {
      "Access-Control-Allow-Origin": "*",
      "Accept-Ranges": "bytes",
      "Content-Type": contentType,
      "Content-Length": end - start + 1,
      "Content-Range": `bytes ${start}-${end}/${fileStat.size}`
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    createReadStream(filePath, { start, end }).pipe(response);
    return;
  }

  response.writeHead(200, {
    "Access-Control-Allow-Origin": "*",
    "Accept-Ranges": "bytes",
    "Content-Type": contentType,
    "Content-Length": fileStat.size
  });
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  createReadStream(filePath).pipe(response);
};

await mkdir(root, { recursive: true });

createServer(async (request, response) => {
  try {
    if (request.method === "OPTIONS") {
      sendJson(response, 204, {});
      return;
    }

    if (request.url === "/health") {
      sendJson(response, 200, { ok: true, mediaDirectory: root });
      return;
    }

    if (request.method === "POST" && request.url === "/api/download") {
      const body = await readJson(request);
      if (!body || typeof body.url !== "string") {
        sendJson(response, 400, { error: "A url string is required." });
        return;
      }
      sendJson(response, 200, await downloadAudio(body.url));
      return;
    }

    if ((request.method === "GET" || request.method === "HEAD") && request.url?.startsWith("/media/")) {
      await serveMedia(request, response);
      return;
    }

    sendJson(response, 404, { error: "Not found" });
  } catch (error) {
    sendJson(response, 500, { error: error instanceof Error ? error.message : "Unexpected server error." });
  }
}).listen(port, host, () => {
  console.log(`TubeVault media server running at http://${host}:${port}`);
  console.log(`Saving audio files to ${root}`);
  console.log(`Using downloader ${ytDlpCommand}`);
});

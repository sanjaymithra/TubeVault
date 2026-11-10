import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const toolsDir = path.join(root, ".tubevault-tools");
const isWindows = process.platform === "win32";
const isMac = process.platform === "darwin";
const binDir = path.join(toolsDir, isWindows ? "Scripts" : "bin");
const ytDlpTarget = path.join(binDir, isWindows ? "yt-dlp.exe" : "yt-dlp");
const pythonCandidates = isWindows ? ["py", "python"] : ["python3", "python"];

const run = (command, args) => {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", shell: isWindows });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed`);
  }
};

const downloadStandaloneBinary = async (url, destination) => {
  mkdirSync(path.dirname(destination), { recursive: true });
  console.log(`Downloading standalone yt-dlp from ${url}...`);
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) {
    throw new Error(`Failed to download yt-dlp (${response.status} ${response.statusText})`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  writeFileSync(destination, bytes);
  if (!isWindows) {
    chmodSync(destination, 0o755);
  }
};

const findPython311Plus = () => {
  for (const candidate of pythonCandidates) {
    const args = candidate === "py"
      ? ["-3", "-c", "import sys; print(f'{sys.version_info[0]}.{sys.version_info[1]}')"]
      : ["-c", "import sys; print(f'{sys.version_info[0]}.{sys.version_info[1]}')"];
    const result = spawnSync(candidate, args, { cwd: root, encoding: "utf8", shell: isWindows });
    if (result.status !== 0) continue;
    const [major, minor] = result.stdout.trim().split(".").map(Number);
    if (major > 3 || (major === 3 && minor >= 11)) {
      return candidate;
    }
  }
  return null;
};

if (isMac) {
  await downloadStandaloneBinary(
    "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos",
    ytDlpTarget
  );
} else {
  const python = findPython311Plus();
  if (python) {
    if (!existsSync(toolsDir)) {
      console.log("Creating TubeVault downloader environment...");
      if (python === "py") run("py", ["-3", "-m", "venv", ".tubevault-tools"]);
      else run(python, ["-m", "venv", ".tubevault-tools"]);
    }
    const venvPython = path.join(binDir, isWindows ? "python.exe" : "python");
    console.log("Installing yt-dlp...");
    run(venvPython, ["-m", "pip", "install", "--upgrade", "pip", "yt-dlp"]);
  } else if (isWindows) {
    await downloadStandaloneBinary(
      "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe",
      ytDlpTarget
    );
  } else {
    await downloadStandaloneBinary(
      "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux",
      ytDlpTarget
    );
  }
}

console.log("TubeVault downloader tools are ready.");

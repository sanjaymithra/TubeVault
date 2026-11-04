import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const venvDir = path.join(root, ".tubevault-tools");
const isWindows = process.platform === "win32";
const python = isWindows ? "py" : "python3";

if (!existsSync(venvDir)) {
  spawnSync(python, ["-m", "venv", ".tubevault-tools"], { cwd: root, stdio: "inherit" });
}
const venvPython = path.join(venvDir, isWindows ? "Scripts/python.exe" : "bin/python");
spawnSync(venvPython, ["-m", "pip", "install", "--upgrade", "pip", "yt-dlp"], { cwd: root, stdio: "inherit" });

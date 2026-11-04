import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname, "..");
const electronCli = resolve(projectRoot, "node_modules/electron/cli.js");

const run = (command, args, env = {}) =>
  spawn(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, ...env }
  });

const vite = run("npx", ["vite", "--host", "127.0.0.1", "--port", "5173"]);

await new Promise((resolve) => setTimeout(resolve, 1800));

const electron = run(process.execPath, [electronCli, projectRoot], { TUBEVAULT_DEV: "1" });

electron.on("exit", () => {
  vite.kill();
});

await once(electron, "exit");

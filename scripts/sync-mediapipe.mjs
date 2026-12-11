// Copies the MediaPipe WASM runtime from node_modules into public/ so the app
// works offline. Must match the installed @mediapipe/tasks-vision version.
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";

const src = "node_modules/@mediapipe/tasks-vision/wasm";
const dest = "public/mediapipe/wasm";

if (!existsSync(src)) {
  console.warn("sync-mediapipe: @mediapipe/tasks-vision is not installed, skipping");
  process.exit(0);
}

mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log(`sync-mediapipe: copied ${readdirSync(dest).length} files to ${dest}`);

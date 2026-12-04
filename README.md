# TubeVault

**TubeVault** (`v2.0.0`) is an offline-first desktop media vault for saving YouTube audio and MP4 videos locally, organizing playlists with custom covers, and playing tracks offline with a real-time 60fps audio visualizer.

It stores standard media files, thumbnails, backups, and a portable SQLite database inside a folder you own (defaulting to `~/Music/TubeVault`).

---

## Cinematic Showcase

![TubeVault cinematic preview](docs/media/tubevault-cinematic-preview.gif)

[Watch the full TubeVault Cinematic (MP4)](docs/media/tubevault-cinematic.mp4)

---

## Latest Release & Packed Edition

- **Latest Version:** `v2.0.0` (macOS Apple Silicon `arm64`)
- **Packed Installer:** `TubeVault-2.0.0-arm64.dmg` (generated in `release/` via `npm run desktop:dist`)
- **GitHub Releases:** [Download Latest Release](https://github.com/sanjaymithra/TubeVault/releases/latest)

### Installing the Packed `.app` / `.dmg`
1. Download `TubeVault-2.0.0-arm64.dmg` from [Releases](https://github.com/sanjaymithra/TubeVault/releases/latest) (or build locally with `npm run desktop:dist`).
2. Open the `.dmg` and drag **TubeVault** into **Applications**.
3. **macOS Gatekeeper Note:** Because the local DMG is not Apple Developer signed or notarized yet, right-click **TubeVault.app** and choose **Open** on first launch.

| Platform | Status |
| --- | --- |
| macOS (`arm64`) | Supported for development, `.app` bundle, and `.dmg` packaging |
| Windows | Development works with Node.js + `yt-dlp`; installer packaging not finalized yet |
| Android / iOS | Planned separately (legacy Expo scaffolding in `src/app/`) |

---

## Features

- **Tactile Soft-Neumorphic UI + Light/Dark Mode:** Dual-theme design system with smooth transitions, an animated sun/moon `SkyToggle`, and synced macOS `nativeTheme` titlebar.
- **Fast Metadata & Chunked Downloads:** Instant YouTube oEmbed metadata preview paired with multi-fragment `yt-dlp` audio downloads (`--concurrent-fragments 4`, `--http-chunk-size 10M`) and Node.js JS runtime detection.
- **Download Controls & History:** Live progress bar on **Home** (latest active download) and full **Pause / Resume / Delete** controls plus **Download History** in the **Downloads** tab.
- **Home Listening Dashboard:** Tracks **Songs Listened**, **Time Spent**, **Most Played** track, and **Listening Log** (with a confirmation-gated Reset), alongside **Recently Played** and **Recently Vaulted** horizontal rails.
- **Library Context Menu:** Every track card includes a `⋯` menu for **Play**, **Play Next**, **Add to Playlist**, **Favorite**, **Get Info** (format, estimated bitrate/audio quality, file size, play count), and **Delete from Library**.
- **Playlists & Favorites:** Create/edit playlists with searchable track selection, custom cover upload from disk, a dedicated non-editable **Favorites** mix, and per-playlist search.
- **60fps Audio Visualizer:** Canvas-based bar visualizer (`AudioVisualizer`) driven by Web Audio `AnalyserNode` FFT data, with seekable progress bar and auto-advance on track deletion.
- **Memes Vault:** Download and play MP4 clips locally inside the **Memes** tab.
- **System Storage & Allocation:** Configurable storage limit in **Settings** (default `5 GB`) validated against real device free space (`statfs`), low-space alerts, and top 5 largest files.

---

## Tech Stack

- **Desktop & UI:** Electron (`39.x`), React (`19.2`), TypeScript, Zustand, `styled-components`, Vite
- **Database & Media Server:** Node built-in `node:sqlite` (`DatabaseSync`, WAL mode), embedded `127.0.0.1` HTTP `206` range-request media server
- **Media Tooling:** Standalone `yt-dlp` binary, `ffmpeg-static`, `electron-builder`

---

## Architecture

```text
React Desktop UI (src/desktop/main.tsx + Zustand)
  ├── Web Audio AnalyserNode ──► 60fps Canvas AudioVisualizer
  └── window.tubevault (electron/preload.cjs)
        │
        ▼ Electron IPC
Electron Main Process (electron/main.cjs)
  ├── SQLite (<vault>/database/tubevault.sqlite)
  ├── Local Vault (~/Music/TubeVault/{audio,thumbnails,memes,backups})
  ├── yt-dlp standalone + Node JS runtime
  └── Embedded HTTP Range Server (127.0.0.1)
```

---

## Development & Packaging

### Requirements
- macOS (`arm64` for DMG packaging)
- Node.js 22+ & npm

### Run in Development
```bash
git clone https://github.com/sanjaymithra/TubeVault.git
cd TubeVault
npm install
npm run setup:tools
npm run desktop:dev
```

### Build & Package Packed Edition (`.dmg`)
```bash
npm run setup:tools
npm run desktop:dist
```
The packaged `TubeVault.app` and `TubeVault-2.0.0-arm64.dmg` are generated in `release/`.

### Verification Commands
```bash
npm run typecheck      # Run TypeScript compiler checks
npm run lint           # Run ESLint
npm run build          # Typecheck and bundle renderer to dist-desktop/
```

---

## Project Structure

```text
electron/             Electron main process (SQLite, HTTP range server, yt-dlp, IPC) and preload bridge
src/desktop/          Active React desktop application, Zustand store, types, and tactile CSS
src/components/ui/    Canvas AudioVisualizer and animated SkyToggle components
scripts/              setup-ytdlp.mjs (standalone binary downloader) and dev-electron.mjs
server/               Standalone local media server for browser dev
assets/brand/         TubeVault app icons
docs/media/           Cinematic showcase video and preview GIF
release/              Packaged TubeVault.app and TubeVault-2.0.0-arm64.dmg
```

---

## Disclaimer

TubeVault is intended for personal offline media organization. Users are responsible for following platform terms of service and copyright laws for any media they download or store.

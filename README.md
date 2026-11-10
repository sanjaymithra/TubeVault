# TubeVault

TubeVault is a desktop offline media vault for saving YouTube audio locally, organizing a personal library, and playing tracks without a browser or internet connection.

It started as a Stitch-generated UI and was rebuilt into a working Electron application with local storage, real downloads, playback, thumbnails, queue controls, and a Mac DMG build.

## Demo

![TubeVault desktop demo](docs/media/tubevault-demo-preview.gif)

Full walkthrough:

[Watch the TubeVault demo](docs/media/tubevault-demo.mp4)

## Current Status

TubeVault currently ships as a macOS desktop app. The Android mobile version is actively being designed and built next, with YouTube downloading remaining the core feature.

| Platform | Status |
| --- | --- |
| macOS | Supported for development and DMG packaging |
| Windows | Development should be possible, but packaging is not finalized yet |
| Android | In progress |
| iOS | Planned later |

## Features

- Paste a YouTube URL and fetch metadata.
- Download real audio files into a local vault.
- Store track title, artist, duration, thumbnail, source URL, local path, and download date.
- Browse a local music library.
- Play, pause, seek, go next/previous, shuffle, and autoplay.
- Use a beat-reactive player visualizer.
- Download and store MP4 videos in a memes section.
- Keep media files in a folder you own.
- Package as a normal macOS app with a custom TubeVault icon.

## Tech Stack

- Electron
- React
- TypeScript
- Vite
- Zustand
- SQLite through Electron's Node runtime
- `yt-dlp`
- `ffmpeg-static`
- Electron Builder

## Architecture

```text
React desktop UI
  -> Electron preload API
  -> Electron main process
  -> SQLite database
  -> local filesystem vault
  -> yt-dlp + ffmpeg
  -> local media server
  -> audio/video playback in the UI
```

The app stores downloaded files outside the repo, by default:

```text
~/Music/TubeVault
```

The vault contains audio, thumbnails, memes/videos, backups, and the SQLite database.

## macOS Setup

### Requirements

- macOS
- Node.js 20 or newer
- npm
- Python 3

### Run In Development

```bash
git clone https://github.com/sanjaymithra/TubeVault.git
cd TubeVault
npm install
npm run setup:tools
npm run desktop:dev
```

`npm run setup:tools` creates a local `.tubevault-tools` environment and installs `yt-dlp`. This folder is intentionally ignored by Git because it is generated per machine.

### Build A macOS DMG

```bash
npm install
npm run setup:tools
npm run desktop:dist
```

The DMG will be generated in:

```text
release/
```

Current macOS packaging targets Apple Silicon:

```text
TubeVault-2.0.0-arm64.dmg
```

### macOS Security Note

The local DMG is not Apple Developer signed or notarized yet. macOS may show an "unidentified developer" warning the first time you open it.

For personal testing, right-click the app and choose **Open**. For public distribution, the next step is Apple Developer signing and notarization.

## Windows Notes

TubeVault is built with Electron, so the core app can be adapted for Windows. Development mode should work after installing Node.js, npm, and Python 3:

```powershell
git clone https://github.com/sanjaymithra/TubeVault.git
cd TubeVault
npm install
npm run setup:tools
npm run desktop:dev
```

Windows installer packaging is not finalized yet. The current packaging configuration is focused on macOS DMG output. A future Windows release should add an Electron Builder target such as `nsis` or `portable`.

## Android Roadmap

The mobile version is being built separately instead of forcing the desktop Electron app onto Android.

Planned Android direction:

- React Native / Expo mobile app
- Android APK distribution for friends and testers
- YouTube download flow as the main feature
- Offline music library
- Local playback
- Playlist support
- Memes/video vault
- Mobile design based on the Stitch Android UI

## Development Commands

```bash
npm run setup:tools    # install local yt-dlp tooling
npm run desktop:dev    # run Electron + Vite in development
npm run build          # typecheck and build the React desktop UI
npm run typecheck      # run TypeScript checks
npm run lint           # run ESLint
npm run desktop:dist   # build macOS DMG
```

## Project Structure

```text
electron/        Electron main process and preload API
src/desktop/     React desktop application
assets/brand/    TubeVault icon and branding assets
scripts/         local setup and dev scripts
docs/media/      README demo media
```

## Disclaimer

TubeVault is intended for personal offline media organization. Users are responsible for following platform terms of service and copyright laws for any media they download or store.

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

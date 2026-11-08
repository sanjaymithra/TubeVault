import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import AudioVisualizer from "../components/ui/audio-visualizer";
import SkyToggle from "../components/ui/sky-toggle";
import { useAppStore } from "./store";
import type { Meme, Track } from "./types";
import { filterTracks, formatBytes, formatDuration, isValidUrl } from "./utils";
import "./styles/app.css";

const api = window.tubevault;

const shuffled = <T,>(items: T[]): T[] => {
  const output = [...items];
  for (let index = output.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [output[index], output[swapIndex]] = [output[swapIndex], output[index]];
  }
  return output;
};

const shufflePlayTracks = (tracks: Track[], setCurrentTrack: (trackId: string | null, queue?: string[]) => void) => {
  const queue = shuffled(tracks.map((track) => track.id));
  if (queue[0]) setCurrentTrack(queue[0], queue);
};

const refreshAll = async () => {
  const [tracks, downloads, playlists, stats, playlistCovers] = await Promise.all([
    api.listTracks(),
    api.listDownloads(),
    api.listPlaylists(),
    api.getStats(),
    api.getPlaylistCovers()
  ]);
  const memes = await api.listMemes();
  useAppStore.getState().setTracks(tracks);
  useAppStore.getState().setDownloads(downloads);
  useAppStore.getState().setPlaylists(playlists);
  useAppStore.getState().setMemes(memes);
  useAppStore.getState().setStats(stats);
  useAppStore.getState().setPlaylistCovers(playlistCovers);
};

function App() {
  const configured = useAppStore((state) => state.configured);
  const setConfigured = useAppStore((state) => state.setConfigured);
  const theme = useAppStore((state) => state.theme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    void api.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    let ready = false;
    void api.getVaultState().then(async (state) => {
      setConfigured(state.configured, state.vaultDirectory);
      ready = state.configured;
      if (ready) await refreshAll();
    });
    const offLibrary = api.onLibraryChanged(() => {
      if (ready) void refreshAll();
    });
    const offDownloads = api.onDownloadsChanged(() => {
      if (ready) void refreshAll();
    });
    const offMemes = api.onMemesChanged(() => {
      if (ready) void refreshAll();
    });
    const interval = window.setInterval(() => {
      if (ready) void refreshAll();
    }, 1200);
    return () => {
      offLibrary();
      offDownloads();
      offMemes();
      window.clearInterval(interval);
    };
  }, [setConfigured]);

  return configured ? <Shell /> : <Onboarding />;
}

function ThemeToggle() {
  const theme = useAppStore((state) => state.theme);
  const setTheme = useAppStore((state) => state.setTheme);

  return (
    <SkyToggle
      checked={theme === "dark"}
      onChange={(isDark) => setTheme(isDark ? "dark" : "light")}
      size={16}
    />
  );
}

function Onboarding() {
  const setConfigured = useAppStore((state) => state.setConfigured);
  const setError = useAppStore((state) => state.setError);
  const error = useAppStore((state) => state.error);

  const configure = async (mode: "default" | "custom") => {
    try {
      const result = mode === "default" ? await api.useDefaultVault() : await api.chooseVault();
      setConfigured(result.configured, result.vaultDirectory);
      if (result.configured) await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not configure vault.");
    }
  };

  return (
    <main className="onboarding">
      <section className="onboarding-panel tactile-card">
        <div className="split">
          <p className="eyebrow">First Launch</p>
          <ThemeToggle />
        </div>
        <h1>Choose Your TubeVault</h1>
        <p className="muted">
          TubeVault stores audio, thumbnails, backups, and SQLite metadata in a folder you own. It will keep working
          after refreshes, restarts, and reboots.
        </p>
        <div className="button-row">
          <button className="pill-btn pill-btn--sage" onClick={() => void configure("default")}>Use ~/Music/TubeVault</button>
          <button className="pill-btn" onClick={() => void configure("custom")}>Choose Folder</button>
        </div>
        {error ? <p className="error">{error}</p> : null}
      </section>
    </main>
  );
}

function Shell() {
  const activeView = useAppStore((state) => state.activeView);
  return (
    <div className="app">
      <Sidebar />
      <main className="main">
        <TopBar />
        {activeView === "dashboard" ? <Dashboard /> : null}
        {activeView === "library" ? <Library /> : null}
        {activeView === "downloads" ? <Downloads /> : null}
        {activeView === "playlists" ? <Playlists /> : null}
        {activeView === "memes" ? <Memes /> : null}
        {activeView === "settings" ? <Settings /> : null}
      </main>
      <Player />
    </div>
  );
}

function Sidebar() {
  const activeView = useAppStore((state) => state.activeView);
  const setActiveView = useAppStore((state) => state.setActiveView);
  const stats = useAppStore((state) => state.stats);
  const allocatedStorageGb = useAppStore((state) => state.allocatedStorageGb);
  const allocatedBytes = allocatedStorageGb * 1024 * 1024 * 1024;
  const usedPercent = Math.min(100, ((stats?.storageUsed ?? 0) / Math.max(1, allocatedBytes)) * 100);
  const items = [
    ["dashboard", "⌂", "Home"],
    ["library", "♬", "Library"],
    ["downloads", "⇩", "Downloads"],
    ["playlists", "☷", "Playlists"],
    ["memes", "▣", "Memes"],
    ["settings", "⚙", "Settings"]
  ] as const;

  return (
    <aside className="sidebar tactile-card">
      <div className="brand">
        <div className="brand-badge">TV</div>
        <div>
          <h1>TubeVault</h1>
          <p>Personal Offline Vault</p>
        </div>
      </div>

      <nav className="nav-list">
        {items.map(([view, icon, label]) => (
          <button
            key={view}
            className={activeView === view ? "nav-item active" : "nav-item"}
            onClick={() => setActiveView(view)}
          >
            <span className="nav-item__left">
              <span className="nav-item__icon">{icon}</span>
              {label}
            </span>
            <span className="nav-item__chevron">›</span>
          </button>
        ))}
      </nav>

      <div className="storage-card">
        <span className="eyebrow">System Storage</span>
        <strong style={{ fontSize: "13px", whiteSpace: "nowrap" }}>
          {stats ? `${formatBytes(stats.storageUsed)} / ${allocatedStorageGb} GB` : "--"}
        </strong>
        <div className="meter">
          <span style={{ width: `${usedPercent}%` }} />
        </div>
        {stats?.diskFreeBytes && (allocatedBytes - (stats.storageUsed ?? 0)) > stats.diskFreeBytes ? (
          <small className="danger">Device storage low — check Settings</small>
        ) : (
          <small>{stats?.vaultDirectory ?? "No vault configured"}</small>
        )}
      </div>
    </aside>
  );
}

function TopBar() {
  const query = useAppStore((state) => state.query);
  const setQuery = useAppStore((state) => state.setQuery);
  return (
    <header className="topbar tactile-card">
      <div className="topbar-search">
        <input
          className="pill-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search title, artist, album..."
        />
      </div>
      <ThemeToggle />
    </header>
  );
}

const formatListeningTime = (ms: number): string => {

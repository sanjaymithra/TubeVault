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
  const totalMinutes = Math.floor(ms / 60000);
  if (totalMinutes < 60) return `${totalMinutes} ${totalMinutes === 1 ? "min" : "mins"}`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hrLabel = `${hours} ${hours === 1 ? "hr" : "hrs"}`;
  return minutes > 0 ? `${hrLabel} ${minutes} ${minutes === 1 ? "min" : "mins"}` : hrLabel;
};

const formatSinceDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "From today";
  return `From ${date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
};

const toFriendlyUiError = (err: unknown, fallback: string): string => {
  const raw = err instanceof Error ? err.message : String(err || "");
  const cleaned = raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, "").trim();
  const lower = cleaned.toLowerCase();
  if (!cleaned) return fallback;
  if (lower.includes("already exists") || lower.includes("duplicate")) return "This song is already in your vault.";
  if (lower.includes("403") || lower.includes("forbidden")) return "YouTube blocked this download. Please try again.";
  if (lower.includes("http") || lower.includes("traceback") || lower.includes("warning:")) return fallback;
  return cleaned.length > 140 ? fallback : cleaned;
};

function Dashboard() {
  const stats = useAppStore((state) => state.stats);
  const tracks = useAppStore((state) => state.tracks);
  const downloads = useAppStore((state) => state.downloads);
  const query = useAppStore((state) => state.query);
  const listeningSince = useAppStore((state) => state.listeningSince);
  const totalListeningMs = useAppStore((state) => state.totalListeningMs);
  const resetListening = useAppStore((state) => state.resetListening);
  const allocatedStorageGb = useAppStore((state) => state.allocatedStorageGb);
  const setActiveView = useAppStore((state) => state.setActiveView);
  const setCurrentTrack = useAppStore((state) => state.setCurrentTrack);

  const [confirmReset, setConfirmReset] = useState(false);

  const allocatedBytes = allocatedStorageGb * 1024 * 1024 * 1024;
  const usedBytes = stats?.storageUsed ?? 0;
  const diskFreeBytes = stats?.diskFreeBytes ?? 0;
  const isStorageOverAllocated = diskFreeBytes > 0 && (allocatedBytes - usedBytes) > diskFreeBytes;

  const activeDownloads = useMemo(
    () => downloads.filter((download) => download.status !== "completed"),
    [downloads]
  );
  const latestDownload = activeDownloads[0] ?? null;

  const searchResults = useMemo(
    () => (query.trim() ? filterTracks(tracks, query) : []),
    [tracks, query]
  );

  const totalListened = useMemo(
    () => tracks.reduce((sum, track) => sum + (track.playCount || 0), 0),
    [tracks]
  );

  const mostPlayed = useMemo(() => {
    const played = tracks.filter((track) => track.playCount > 0);
    if (played.length === 0) return null;
    return [...played].sort((a, b) => b.playCount - a.playCount)[0];
  }, [tracks]);

  const recentlyPlayed = useMemo(
    () =>
      [...tracks]
        .filter((track) => Boolean(track.lastPlayed))
        .sort((a, b) => b.lastPlayed.localeCompare(a.lastPlayed))
        .slice(0, 12),
    [tracks]
  );

  const recentlyVaulted = stats?.recentlyAdded ?? [];

  const handleResetStats = async () => {
    await api.resetListeningStats();
    resetListening();
    await refreshAll();
  };

  return (
    <div className="content">
      {isStorageOverAllocated ? (
        <section className="tactile-card panel" style={{ borderColor: "rgba(184, 86, 86, 0.4)" }}>
          <div className="split">
            <div>
              <strong className="danger">Storage Warning</strong>
              <p className="muted" style={{ marginTop: "4px" }}>
                Other apps used space on your Mac, leaving {formatBytes(diskFreeBytes)} free while you allocated{" "}
                {allocatedStorageGb} GB. Lower your storage limit in Settings or free up space on your device.
              </p>
            </div>
            <button type="button" className="pill-btn" onClick={() => setActiveView("settings")}>
              Fix in Settings
            </button>
          </div>
        </section>
      ) : null}
      {query.trim() ? (
        <section>
          <SectionTitle
            title={`Search Results (${searchResults.length})`}
            action={
              searchResults.length > 0 ? (
                <button className="pill-btn" onClick={() => shufflePlayTracks(searchResults, setCurrentTrack)}>
                  Shuffle Play
                </button>
              ) : undefined
            }
          />
          {searchResults.length === 0 ? (
            <EmptyState text={`No songs matching "${query.trim()}".`} />
          ) : (
            <TrackGrid tracks={searchResults} rail />
          )}
        </section>
      ) : null}
      <ImportToVault />
      {latestDownload ? <Downloads showImport={false} showHistory={false} onlyLatest /> : null}
      <section className="stat-grid">
        <Stat label="Songs Listened" value={String(totalListened)} sub="Total plays" tone="sage" />
        <Stat label="Time Spent" value={formatListeningTime(totalListeningMs)} sub="Listening time" tone="stone" />
        <Stat
          label="Most Played"
          value={mostPlayed ? mostPlayed.title : "None yet"}
          sub={mostPlayed ? `${mostPlayed.playCount} plays` : "Play a track to start"}
          tone="slate"
        />
        <div className="stat-card stat-card--sand">
          <div className="stat-reset-row">
            <span className="eyebrow">Listening Log</span>
            <button type="button" className="stat-reset-btn" onClick={() => setConfirmReset(true)}>
              Reset
            </button>
          </div>
          <strong>{formatSinceDate(listeningSince)}</strong>
          <span className="stat-card__sub">Since install / reset</span>
        </div>
      </section>

      {confirmReset ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setConfirmReset(false)}>
          <div className="modal-dialog tactile-card" style={{ width: "min(400px, 100%)" }} onClick={(e) => e.stopPropagation()}>
            <h3>Reset Listening Stats?</h3>
            <p className="muted">
              This will reset your songs listened count, time spent, most played song, and start a fresh log from today. Your saved songs will not be deleted.
            </p>
            <div className="split" style={{ marginTop: "6px" }}>
              <button type="button" className="pill-btn" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="pill-btn pill-btn--sage"
                onClick={() => {
                  setConfirmReset(false);
                  void handleResetStats();
                }}
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <section>
        <SectionTitle
          title="Recently Played"
          action={
            recentlyPlayed.length > 0 ? (
              <button className="pill-btn" onClick={() => shufflePlayTracks(recentlyPlayed, setCurrentTrack)}>
                Shuffle Play
              </button>
            ) : undefined
          }
        />
        {recentlyPlayed.length === 0 ? (
          <EmptyState text="No tracks played yet. Pick any track to start listening." />
        ) : (
          <TrackGrid tracks={recentlyPlayed} rail />
        )}
      </section>

      <section>
        <SectionTitle
          title="Recently Vaulted"
          action={
            recentlyVaulted.length > 0 ? (
              <button className="pill-btn" onClick={() => shufflePlayTracks(recentlyVaulted, setCurrentTrack)}>
                Shuffle Play
              </button>
            ) : undefined
          }
        />
        {recentlyVaulted.length === 0 ? (
          <EmptyState text="No tracks yet. Import local files or download your first URL." />
        ) : (
          <TrackGrid tracks={recentlyVaulted} rail />
        )}
      </section>

      {tracks.length > 0 ? null : null}
    </div>
  );
}

function ImportToVault() {
  const [url, setUrl] = useState("");
  const preview = useAppStore((state) => state.preview);
  const setPreview = useAppStore((state) => state.setPreview);
  const error = useAppStore((state) => state.error);
  const setError = useAppStore((state) => state.setError);
  const [loading, setLoading] = useState(false);

  const fetchPreview = async () => {
    setError("");
    setPreview(null);
    if (!isValidUrl(url)) {
      setError("Paste a valid supported media URL.");
      return;
    }
    setLoading(true);
    try {
      setPreview(await api.fetchMetadata(url));
    } catch (err) {
      setError(toFriendlyUiError(err, "Could not load details for this link. Please check it and try again."));
    } finally {
      setLoading(false);
    }
  };

  const startDownload = async () => {
    setError("");
    try {
      await api.startDownload(url, preview);
      setPreview(null);
      await refreshAll();
    } catch (err) {
      setError(toFriendlyUiError(err, "Could not start the download. Please try again."));
    }
  };

  return (
    <section className="tactile-card import-panel">
      <div>
        <h2>Import to Vault</h2>
        <p className="muted">Paste a supported media URL, preview metadata, then download a real audio file into your vault.</p>
      </div>
      <div className="import-row">
        <input
          className="pill-input"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://www.youtube.com/watch?v=..."
        />
        <button className="pill-btn pill-btn--slate" onClick={() => void fetchPreview()} disabled={loading}>
          {loading ? "Fetching..." : "Fetch Metadata"}
        </button>
        <button className="pill-btn pill-btn--sage" onClick={() => void startDownload()} disabled={!preview}>
          Download
        </button>
        <button className="pill-btn pill-btn--lavender" onClick={() => void api.importFiles().then(refreshAll)}>
          Import Local Files
        </button>
      </div>
      {error ? <p className="error">{error}</p> : null}
      {preview ? (
        <div className="preview-card">
          {preview.thumbnail ? <img src={preview.thumbnail} alt="" /> : <div className="art-placeholder">♬</div>}
          <div>
            <strong>{preview.title}</strong>
            <p>{preview.artist} • {formatDuration(preview.duration)}</p>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Downloads({
  showImport = true,
  showHistory = true,
  onlyLatest = false
}: {
  showImport?: boolean;
  showHistory?: boolean;
  onlyLatest?: boolean;
}) {
  const downloads = useAppStore((state) => state.downloads);
  const tracks = useAppStore((state) => state.tracks);
  const setCurrentTrack = useAppStore((state) => state.setCurrentTrack);

  const activeDownloads = useMemo(() => {
    const list = downloads.filter((download) => download.status !== "completed");
    return onlyLatest ? list.slice(0, 1) : list;
  }, [downloads, onlyLatest]);

  const completedHistory = useMemo(
    () => downloads.filter((download) => download.status === "completed"),
    [downloads]
  );

  const trackBySource = useMemo(
    () => new Map(tracks.map((track) => [track.sourceUrl, track])),
    [tracks]
  );

  return (
    <div className="content">
      {showImport ? <ImportToVault /> : null}
      <section className="tactile-card panel">
        <SectionTitle title={onlyLatest ? "Current Download" : "Active Downloads"} />
        {activeDownloads.length === 0 ? (
          <EmptyState text="Nothing downloading right now — paste a link above to download some music." />
        ) : (
          activeDownloads.map((download) => {
            const isPaused = download.status === "paused";
            const canPause = download.status === "downloading" || download.status === "paused";
            return (
              <div className="download-row" key={download.id}>
                <div className="split">
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "13px", fontWeight: 600 }}>
                    {download.sourceUrl}
                  </span>
                  <div className="dl-actions">
                    <span className={download.status === "failed" ? "status-badge status-badge--failed" : "status-badge"}>
                      {download.status.replace("_", " ")}
                    </span>
                    {canPause ? (
                      <button
                        type="button"
                        className="dl-btn"
                        onClick={() =>
                          void (isPaused ? api.resumeDownload(download.id) : api.pauseDownload(download.id)).then(refreshAll)
                        }
                      >
                        {isPaused ? "▶ Resume" : "⏸ Pause"}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="dl-btn dl-btn--danger"
                      onClick={() => void api.deleteDownload(download.id).then(refreshAll)}
                    >
                      ✕ Delete
                    </button>
                  </div>
                </div>
                <div className="meter">
                  <span style={{ width: `${Math.round(download.progress * 100)}%` }} />
                </div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>
                  {Math.round(download.progress * 100)}% {download.speed ? `• ${download.speed}` : ""}{" "}
                  {download.eta ? `• ETA ${download.eta}` : ""}
                </small>
                {download.errorMessage ? <p className="error">{download.errorMessage}</p> : null}
              </div>
            );
          })
        )}
      </section>

      {showHistory ? (
        <section className="tactile-card panel">
          <SectionTitle title={`Download History (${completedHistory.length})`} />
          {completedHistory.length === 0 ? (
            <EmptyState text="Your completed downloads will appear here with full details." />
          ) : (
            <div className="history-list">
              {completedHistory.map((download) => {
                const track = trackBySource.get(download.sourceUrl);
                return (
                  <div className="history-row" key={download.id}>
                    <div className="history-row__main">
                      {track?.thumbnailUrl ? (
                        <img className="song-row__thumb" src={track.thumbnailUrl} alt="" />
                      ) : (
                        <div className="song-row__thumb">♬</div>
                      )}
                      <div className="history-row__text">
                        <strong>{track ? track.title : download.sourceUrl}</strong>
                        <span>
                          {track ? `${track.artist} • ${formatDuration(track.duration)} • ${formatBytes(track.fileSize)}` : "Completed"}
                          {download.completedAt ? ` • ${new Date(download.completedAt).toLocaleDateString()}` : ""}
                        </span>
                      </div>
                    </div>
                    <div className="dl-actions">
                      <span className="status-badge status-badge--done">Completed</span>
                      {track ? (
                        <button
                          type="button"
                          className="dl-btn"
                          onClick={() => setCurrentTrack(track.id, [track.id])}
                        >
                          ▶ Play
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}

function Library() {
  const tracks = useAppStore((state) => state.tracks);
  const query = useAppStore((state) => state.query);
  const setCurrentTrack = useAppStore((state) => state.setCurrentTrack);
  const visible = useMemo(() => filterTracks(tracks, query), [tracks, query]);
  return (
    <div className="content">
      <SectionTitle
        title="Library"
        action={
          <div className="button-row">
            <button
              className="pill-btn"
              onClick={() => shufflePlayTracks(visible, setCurrentTrack)}
              disabled={visible.length === 0}
            >
              Shuffle Play
            </button>
            <button className="pill-btn pill-btn--sage" onClick={() => void api.importFiles().then(refreshAll)}>
              Import Files
            </button>
          </div>
        }
      />
      {visible.length === 0 ? <EmptyState text="No matching tracks in your vault." /> : <TrackGrid tracks={visible} />}
    </div>
  );
}

const getAudioQualityLabel = (track: Track): string => {
  const extMatch = track.audioPath.match(/\.([a-z0-9]+)$/i);
  const ext = extMatch ? extMatch[1].toUpperCase() : "AUDIO";
  if (ext === "FLAC" || ext === "WAV") return `${ext} • Lossless`;
  if (track.duration && track.duration > 0 && track.fileSize > 0) {
    const kbps = Math.round((track.fileSize * 8) / (track.duration / 1000) / 1000);
    return `${ext} • ~${kbps} kbps`;
  }
  return ext;
};

function TrackGrid({ tracks, rail = false }: { tracks: Track[]; rail?: boolean }) {
  const currentTrackId = useAppStore((state) => state.currentTrackId);
  const playlists = useAppStore((state) => state.playlists);
  const setCurrentTrack = useAppStore((state) => state.setCurrentTrack);
  const playNext = useAppStore((state) => state.playNext);
  const [menuState, setMenuState] = useState<{ track: Track; top: number; left: number } | null>(null);
  const [infoTrack, setInfoTrack] = useState<Track | null>(null);
  const [playlistTarget, setPlaylistTarget] = useState<Track | null>(null);

  const favoritesPlaylist = useMemo(
    () => playlists.find((p) => p.name.toLowerCase() === "favorites"),
    [playlists]
  );

  useEffect(() => {
    if (!menuState) return;
    const close = () => setMenuState(null);
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [menuState]);

  const toggleFavorite = async (track: Track) => {
    let favId = favoritesPlaylist?.id;
    if (!favId) {
      favId = await api.createPlaylist("Favorites");
      await api.addTrackToPlaylist(favId, track.id);
    } else if (favoritesPlaylist?.trackIds.includes(track.id)) {
      await api.removeTrackFromPlaylist(favId, track.id);
    } else {
      await api.addTrackToPlaylist(favId, track.id);
    }
    await refreshAll();
  };

  const queue = tracks.map((item) => item.id);

  return (
    <>
      <div className={rail ? "track-rail" : "track-grid"}>
        {tracks.map((track) => {
          return (
            <article
              className={track.id === currentTrackId ? "tactile-card track-card is-playing" : "tactile-card track-card"}
              key={track.id}
              role="button"
              tabIndex={0}
              onClick={() => setCurrentTrack(track.id, queue)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") setCurrentTrack(track.id, queue);
              }}
            >
              {track.thumbnailUrl ? <img src={track.thumbnailUrl} alt="" /> : <div className="art-placeholder">♬</div>}
              <h3>{track.title}</h3>
              <p>{track.artist} • {formatDuration(track.duration)}</p>
              <div className="track-card__footer">
                <small>{new Date(track.addedAt).toLocaleDateString()} • {formatBytes(track.fileSize)}</small>
                <button
                  type="button"
                  className="track-menu-btn"
                  aria-label="Track options"
                  onClick={(event) => {
                    event.stopPropagation();
                    if (menuState?.track.id === track.id) {
                      setMenuState(null);
                      return;
                    }
                    const rect = event.currentTarget.getBoundingClientRect();
                    const menuW = 200;
                    const menuH = 228;
                    const left = Math.min(window.innerWidth - menuW - 12, Math.max(12, rect.right + 8));
                    const top = Math.min(window.innerHeight - menuH - 12, Math.max(12, rect.top));
                    setMenuState({ track, top, left });
                  }}
                >
                  ⋯
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {menuState ? (
        <div
          className="track-menu-popover"
          style={{ top: menuState.top, left: menuState.left }}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            className="track-menu-item"
            onClick={() => {
              const target = menuState.track;
              setMenuState(null);
              setCurrentTrack(target.id, queue);
            }}
          >
            ▶ Play
          </button>
          <button
            type="button"
            className="track-menu-item"
            onClick={() => {
              const target = menuState.track;
              setMenuState(null);
              playNext(target.id);
            }}
          >
            ⏭ Play Next
          </button>
          <button
            type="button"
            className="track-menu-item"
            onClick={() => {
              const target = menuState.track;
              setMenuState(null);
              setPlaylistTarget(target);
            }}
          >
            ☰ Add to Playlist
          </button>
          <button
            type="button"
            className="track-menu-item"
            onClick={() => {
              const target = menuState.track;
              setMenuState(null);
              void toggleFavorite(target);
            }}
          >
            {favoritesPlaylist?.trackIds.includes(menuState.track.id) ? "♥ Remove Favorite" : "♡ Favorite"}
          </button>
          <button
            type="button"
            className="track-menu-item"
            onClick={() => {
              const target = menuState.track;
              setMenuState(null);
              setInfoTrack(target);
            }}
          >
            ℹ Get Info
          </button>
          <button
            type="button"
            className="track-menu-item track-menu-item--danger"
            onClick={() => {
              const target = menuState.track;
              setMenuState(null);
              void api.deleteTrack(target.id).then(refreshAll);
            }}
          >
            ✕ Delete from Library
          </button>
        </div>
      ) : null}

      {infoTrack ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setInfoTrack(null)}>
          <div className="modal-dialog tactile-card" style={{ width: "min(480px, 100%)" }} onClick={(e) => e.stopPropagation()}>
            <div className="split">
              <h3>Song Info</h3>
              <button type="button" className="icon-pill-btn" onClick={() => setInfoTrack(null)}>×</button>
            </div>
            <div className="info-grid">
              <span className="info-label">Title</span><span>{infoTrack.title}</span>
              <span className="info-label">Artist</span><span>{infoTrack.artist}</span>
              <span className="info-label">Album</span><span>{infoTrack.album || "—"}</span>
              <span className="info-label">Audio Quality</span><strong>{getAudioQualityLabel(infoTrack)}</strong>
              <span className="info-label">Duration</span><span>{formatDuration(infoTrack.duration)}</span>
              <span className="info-label">File Size</span><span>{formatBytes(infoTrack.fileSize)}</span>
              <span className="info-label">Play Count</span><span>{infoTrack.playCount}</span>
              <span className="info-label">Added</span><span>{new Date(infoTrack.addedAt).toLocaleString()}</span>
            </div>
          </div>
        </div>
      ) : null}

      {playlistTarget ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setPlaylistTarget(null)}>
          <div className="modal-dialog tactile-card" style={{ width: "min(420px, 100%)" }} onClick={(e) => e.stopPropagation()}>
            <div className="split">
              <h3>Add to Playlist</h3>
              <button type="button" className="icon-pill-btn" onClick={() => setPlaylistTarget(null)}>×</button>
            </div>
            <p className="muted">{playlistTarget.title}</p>
            <div className="song-picker-list">
              {playlists.length === 0 ? (
                <p className="muted" style={{ padding: "10px", textAlign: "center" }}>No playlists yet.</p>
              ) : (
                playlists.map((pl) => {
                  const hasTrack = pl.trackIds.includes(playlistTarget.id);
                  return (
                    <button
                      type="button"
                      key={pl.id}
                      className={hasTrack ? "song-picker-row selected" : "song-picker-row"}
                      onClick={() =>
                        void (hasTrack
                          ? api.removeTrackFromPlaylist(pl.id, playlistTarget.id)
                          : api.addTrackToPlaylist(pl.id, playlistTarget.id)
                        ).then(refreshAll)
                      }
                    >
                      <span>{pl.name}</span>
                      <small>{hasTrack ? "✓ Added" : "+ Add"}</small>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Memes() {
  const memes = useAppStore((state) => state.memes);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  const startDownload = async () => {
    setError("");
    if (!isValidUrl(url)) {
      setError("Paste a valid meme/video URL.");
      return;
    }
    setDownloading(true);
    try {
      await api.startMemeDownload(url);
      setUrl("");
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Meme download failed.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="content">
      <section className="tactile-card import-panel">
        <div>
          <h2>Memes Vault</h2>
          <p className="muted">Download the highest-quality MP4 YouTube provides and store it locally in your vault.</p>
        </div>
        <div className="import-row">
          <input
            className="pill-input"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
          />
          <button className="pill-btn pill-btn--sage" onClick={() => void startDownload()} disabled={downloading}>
            {downloading ? "Starting..." : "Download MP4"}
          </button>
        </div>
        {error ? <p className="error">{error}</p> : null}
      </section>
      {memes.length === 0 ? <EmptyState text="No memes saved yet." /> : <MemeGrid memes={memes} />}
    </div>
  );
}

function MemeGrid({ memes }: { memes: Meme[] }) {
  return (
    <div className="meme-grid">
      {memes.map((meme) => (
        <article className="tactile-card meme-card" key={meme.id}>
          <video src={meme.videoUrl} poster={meme.thumbnailUrl} controls preload="metadata" />
          <h3>{meme.title}</h3>
          <p>{meme.creator} • {formatDuration(meme.duration)}</p>
          <small>{new Date(meme.addedAt).toLocaleDateString()} • {formatBytes(meme.fileSize)}</small>
        </article>
      ))}
    </div>
  );
}

type PlaylistEditorState =
  | { mode: "create" }
  | { mode: "edit"; playlistId: string; initialName: string; initialTrackIds: string[]; initialCover: string };

const isFavoritesName = (name: string) => name.trim().toLowerCase() === "favorites";

function PlaylistCover({ name, coverUrl, className = "playlist-cover" }: { name: string; coverUrl?: string; className?: string }) {
  if (isFavoritesName(name)) {
    return (
      <div className={`${className} playlist-cover--favorites`}>
        <span className="fav-heart">♥</span>
        <span>Favorites</span>
      </div>
    );
  }
  if (coverUrl) {
    return <img className={className} src={coverUrl} alt={name} />;
  }
  return <div className={`${className} playlist-cover--gradient`}>{name || "Playlist"}</div>;
}

function PlaylistModal({
  editor,
  tracks,
  onClose,
  onSaved
}: {
  editor: PlaylistEditorState;
  tracks: Track[];
  onClose: () => void;
  onSaved: (playlistId: string) => void;
}) {
  const setPlaylistCovers = useAppStore((state) => state.setPlaylistCovers);
  const isFavEdit = editor.mode === "edit" && isFavoritesName(editor.initialName);
  const [name, setName] = useState(editor.mode === "edit" ? editor.initialName : "");
  const [songQuery, setSongQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(
    editor.mode === "edit" ? editor.initialTrackIds : []
  );
  const [selectedCover, setSelectedCover] = useState<string>(
    editor.mode === "edit" ? editor.initialCover : ""
  );
  const [saving, setSaving] = useState(false);

  const filteredTracks = useMemo(() => filterTracks(tracks, songQuery), [tracks, songQuery]);
  const coverCandidates = useMemo(() => {
    const selectedTracks = tracks.filter((t) => selectedIds.includes(t.id) && t.thumbnailUrl);
    const pool = selectedTracks.length > 0 ? selectedTracks : tracks.filter((t) => Boolean(t.thumbnailUrl));
    const seen = new Set<string>();
    return pool.filter((t) => {
      if (seen.has(t.thumbnailUrl)) return false;
      seen.add(t.thumbnailUrl);
      return true;
    });
  }, [tracks, selectedIds]);

  const toggleSong = (trackId: string) => {
    setSelectedIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [...prev, trackId]
    );
  };

  const handleSave = async () => {
    const trimmed = name.trim() || "New Playlist";
    setSaving(true);
    try {
      if (editor.mode === "create") {
        const newId = await api.createPlaylist(trimmed);
        for (const trackId of selectedIds) {
          await api.addTrackToPlaylist(newId, trackId);
        }
        if (selectedCover) {
          const covers = await api.setPlaylistCover(newId, selectedCover);
          setPlaylistCovers(covers);
        }
        await refreshAll();
        onSaved(newId);
      } else {
        const toAdd = selectedIds.filter((id) => !editor.initialTrackIds.includes(id));
        const toRemove = editor.initialTrackIds.filter((id) => !selectedIds.includes(id));
        for (const trackId of toAdd) {
          await api.addTrackToPlaylist(editor.playlistId, trackId);
        }
        for (const trackId of toRemove) {
          await api.removeTrackFromPlaylist(editor.playlistId, trackId);
        }
        if (!isFavEdit) {
          const covers = await api.setPlaylistCover(editor.playlistId, selectedCover);
          setPlaylistCovers(covers);
        }
        await refreshAll();
        onSaved(editor.playlistId);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-dialog tactile-card" onClick={(event) => event.stopPropagation()}>
        <div className="split">
          <h3>{editor.mode === "create" ? "Create Playlist" : `Edit "${editor.initialName}"`}</h3>
          <button type="button" className="icon-pill-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {editor.mode === "create" ? (
          <input
            className="pill-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Playlist name..."
            autoFocus
          />
        ) : null}

        <div className="split">
          <span className="eyebrow">Select Songs ({selectedIds.length})</span>
          <input
            className="pill-input"
            style={{ width: "220px", height: "34px", fontSize: "12px" }}
            value={songQuery}
            onChange={(event) => setSongQuery(event.target.value)}
            placeholder="Filter library..."
          />
        </div>

        <div className="song-picker-list">
          {filteredTracks.length === 0 ? (
            <p className="muted" style={{ padding: "12px", textAlign: "center" }}>No songs in library.</p>
          ) : (
            filteredTracks.map((track) => {
              const isSelected = selectedIds.includes(track.id);
              return (
                <button
                  type="button"
                  key={track.id}
                  className={isSelected ? "song-picker-row selected" : "song-picker-row"}
                  onClick={() => toggleSong(track.id)}
                >
                  <span className="song-picker-row__left">
                    <span>{isSelected ? "✓" : "+"}</span>
                    <span>{track.title}</span>
                  </span>
                  <small>{formatDuration(track.duration)}</small>
                </button>
              );
            })
          )}
        </div>

        {isFavEdit ? (
          <p className="muted">Favorites uses a dedicated custom cover.</p>
        ) : (
          <>
            <div className="split">
              <span className="eyebrow">Select Playlist Cover</span>
              <button
                type="button"
                className="dl-btn"
                onClick={() =>
                  void api.choosePlaylistCover().then((dataUrl) => {
                    if (dataUrl) setSelectedCover(dataUrl);
                  })
                }
              >
                + Upload Cover
              </button>
            </div>
            <div className="cover-grid">
              <button
                type="button"
                className={!selectedCover ? "cover-option selected" : "cover-option"}
                onClick={() => setSelectedCover("")}
                title="Default gradient cover"
              >
                <div className="playlist-cover--gradient" style={{ width: "100%", height: "100%", fontSize: "10px", padding: "8px" }}>
                  Auto
                </div>
              </button>
              {selectedCover && !coverCandidates.some((t) => t.thumbnailUrl === selectedCover) ? (
                <button
                  type="button"
                  className="cover-option selected"
                  onClick={() => setSelectedCover(selectedCover)}
                  title="Custom cover"
                >
                  <img src={selectedCover} alt="Custom cover" />
                </button>
              ) : null}
              {coverCandidates.map((track) => (
                <button
                  type="button"
                  key={track.id}
                  className={selectedCover === track.thumbnailUrl ? "cover-option selected" : "cover-option"}
                  onClick={() => setSelectedCover(track.thumbnailUrl)}
                  title={track.title}
                >
                  <img src={track.thumbnailUrl} alt={track.title} />
                </button>
              ))}
            </div>
          </>
        )}

        <div className="split" style={{ marginTop: "4px" }}>
          <button type="button" className="pill-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="pill-btn pill-btn--sage" onClick={() => void handleSave()} disabled={saving}>
            {saving ? "Saving..." : "Save Playlist"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Playlists() {
  const playlists = useAppStore((state) => state.playlists);
  const tracks = useAppStore((state) => state.tracks);
  const query = useAppStore((state) => state.query);
  const playlistCovers = useAppStore((state) => state.playlistCovers);
  const currentTrackId = useAppStore((state) => state.currentTrackId);
  const setCurrentTrack = useAppStore((state) => state.setCurrentTrack);

  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [playlistQuery, setPlaylistQuery] = useState("");
  const [editor, setEditor] = useState<PlaylistEditorState | null>(null);

  const visiblePlaylists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return playlists;
    const byId = new Map(tracks.map((t) => [t.id, t]));
    return playlists.filter((pl) => {
      if (pl.name.toLowerCase().includes(q)) return true;
      return pl.trackIds.some((id) => {
        const t = byId.get(id);
        if (!t) return false;
        return (
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q)
        );
      });
    });
  }, [playlists, tracks, query]);

  const activePlaylist = playlists.find((p) => p.id === selectedPlaylistId) ?? null;

  const playlistTracks = useMemo(() => {
    if (!activePlaylist) return [];
    const byId = new Map(tracks.map((t) => [t.id, t]));
    return activePlaylist.trackIds
      .map((id) => byId.get(id))
      .filter((t): t is Track => Boolean(t));
  }, [activePlaylist, tracks]);

  const filteredPlaylistTracks = useMemo(
    () => filterTracks(playlistTracks, playlistQuery),
    [playlistTracks, playlistQuery]
  );

  const totalPlaylistMs = useMemo(
    () => playlistTracks.reduce((sum, t) => sum + (t.duration || 0), 0),
    [playlistTracks]
  );

  if (activePlaylist) {
    const coverUrl = playlistCovers[activePlaylist.id] || playlistTracks.find((t) => t.thumbnailUrl)?.thumbnailUrl;
    const queue = filteredPlaylistTracks.map((t) => t.id);

    return (
      <div className="content">
        <div className="playlist-toolbar">
          <div className="button-row">
            <button
              type="button"
              className="pill-btn"
              onClick={() => {
                setSelectedPlaylistId(null);
                setPlaylistQuery("");
              }}
            >
              ← Playlists
            </button>
            <input
              className="pill-input playlist-search"
              style={{ width: "180px", height: "36px", fontSize: "12px" }}
              value={playlistQuery}
              onChange={(event) => setPlaylistQuery(event.target.value)}
              placeholder="Find in playlist..."
            />
          </div>
          <div className="button-row">
            <button
              type="button"
              className="pill-btn pill-btn--lavender"
              onClick={() =>
                setEditor({
                  mode: "edit",
                  playlistId: activePlaylist.id,
                  initialName: activePlaylist.name,
                  initialTrackIds: activePlaylist.trackIds,
                  initialCover: playlistCovers[activePlaylist.id] || ""
                })
              }
            >
              Edit Songs / Cover
            </button>
            {!isFavoritesName(activePlaylist.name) ? (
              <button
                type="button"
                className="pill-btn"
                onClick={() =>
                  void api.deletePlaylist(activePlaylist.id).then(async () => {
                    setSelectedPlaylistId(null);
                    await refreshAll();
                  })
                }
              >
                Delete
              </button>
            ) : null}
          </div>
        </div>

        <section className="tactile-card playlist-hero">
          <PlaylistCover name={activePlaylist.name} coverUrl={coverUrl} className="playlist-cover playlist-hero__art" />
          <div className="playlist-hero__meta">
            {isFavoritesName(activePlaylist.name) ? (
              <span className="fav-pill-badge">♥ Favorite Mix</span>
            ) : (
              <span className="eyebrow">Playlist</span>
            )}
            <h2>{activePlaylist.name}</h2>
            <p className="muted">
              {playlistTracks.length} {playlistTracks.length === 1 ? "song" : "songs"}
              {totalPlaylistMs > 0 ? `, ${Math.max(1, Math.round(totalPlaylistMs / 60000))} minutes` : ""}
            </p>
            <div className="playlist-actions">
              <button
                type="button"
                className="pill-btn pill-btn--sage"
                disabled={filteredPlaylistTracks.length === 0}
                onClick={() => {
                  if (filteredPlaylistTracks[0]) {
                    setCurrentTrack(filteredPlaylistTracks[0].id, queue);
                  }
                }}
              >
                ▶ Play
              </button>
              <button
                type="button"
                className="pill-btn pill-btn--slate"
                disabled={filteredPlaylistTracks.length === 0}
                onClick={() => shufflePlayTracks(filteredPlaylistTracks, setCurrentTrack)}
              >
                ⇄ Shuffle
              </button>
            </div>
          </div>
        </section>

        <section className="tactile-card panel">
          {filteredPlaylistTracks.length === 0 ? (
            <EmptyState
              text={
                playlistTracks.length === 0
                  ? "No songs in this playlist yet. Click 'Edit Songs / Cover' to add tracks."
                  : `No songs matching "${playlistQuery}".`
              }
            />
          ) : (
            <div className="song-table">
              <div className="song-table__header">
                <span />
                <span>Song</span>
                <span style={{ textAlign: "right" }}>Time</span>
                <span />
              </div>
              {filteredPlaylistTracks.map((track) => (
                <div
                  key={track.id}
                  className={track.id === currentTrackId ? "song-row is-playing" : "song-row"}
                  role="button"
                  tabIndex={0}
                  onClick={() => setCurrentTrack(track.id, queue)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") setCurrentTrack(track.id, queue);
                  }}
                >
                  {track.thumbnailUrl ? (
                    <img className="song-row__thumb" src={track.thumbnailUrl} alt="" />
                  ) : (
                    <div className="song-row__thumb">♬</div>
                  )}
                  <div className="song-row__info">
                    <strong>{track.title}</strong>
                    <span>{track.artist}</span>
                  </div>
                  <span className="song-row__time">{formatDuration(track.duration)}</span>
                  <button
                    type="button"
                    className="icon-pill-btn"
                    style={{ width: "30px", height: "30px" }}
                    title="Remove from playlist"
                    onClick={(event) => {
                      event.stopPropagation();
                      void api.removeTrackFromPlaylist(activePlaylist.id, track.id).then(refreshAll);
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {editor ? (
          <PlaylistModal
            editor={editor}
            tracks={tracks}
            onClose={() => setEditor(null)}
            onSaved={(id) => {
              setEditor(null);
              setSelectedPlaylistId(id);
            }}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="content">
      <SectionTitle
        title="Playlists"
        action={
          <button type="button" className="pill-btn pill-btn--sage" onClick={() => setEditor({ mode: "create" })}>
            + Create Playlist
          </button>
        }
      />

      {visiblePlaylists.length === 0 ? (
        <EmptyState
          text={
            playlists.length === 0
              ? "No playlists yet. Click '+ Create Playlist' to build your first mix."
              : `No playlists or songs matching "${query.trim()}".`
          }
        />
      ) : (
        <div className="playlist-grid">
          {visiblePlaylists.map((playlist) => {
            const firstTrackCover = tracks.find((t) => playlist.trackIds.includes(t.id) && t.thumbnailUrl)?.thumbnailUrl;
            const coverUrl = playlistCovers[playlist.id] || firstTrackCover;
            const isFav = isFavoritesName(playlist.name);
            return (
              <article
                key={playlist.id}
                className={isFav ? "tactile-card playlist-tile playlist-tile--favorites" : "tactile-card playlist-tile"}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedPlaylistId(playlist.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") setSelectedPlaylistId(playlist.id);
                }}
              >
                <PlaylistCover name={playlist.name} coverUrl={coverUrl} />
                <div className="split">
                  <h3>{playlist.name}</h3>
                  {isFav ? <span className="fav-pill-badge">♥</span> : null}
                </div>
                <p>
                  {playlist.trackIds.length} {playlist.trackIds.length === 1 ? "song" : "songs"}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {editor ? (
        <PlaylistModal
          editor={editor}
          tracks={tracks}
          onClose={() => setEditor(null)}
          onSaved={(id) => {
            setEditor(null);
            setSelectedPlaylistId(id);
          }}
        />
      ) : null}
    </div>
  );
}

function Settings() {
  const vaultDirectory = useAppStore((state) => state.vaultDirectory);
  const stats = useAppStore((state) => state.stats);
  const tracks = useAppStore((state) => state.tracks);
  const memes = useAppStore((state) => state.memes);
  const allocatedStorageGb = useAppStore((state) => state.allocatedStorageGb);
  const setAllocatedStorageGb = useAppStore((state) => state.setAllocatedStorageGb);
  const [gbInput, setGbInput] = useState(String(allocatedStorageGb));
  const [storageError, setStorageError] = useState("");

  const totalFiles = tracks.length + memes.length;
  const usedBytes = stats?.storageUsed ?? 0;
  const diskFreeBytes = stats?.diskFreeBytes ?? 0;
  const maxAllocatableBytes = diskFreeBytes > 0 ? diskFreeBytes + usedBytes : 0;
  const maxAllocatableGb = maxAllocatableBytes > 0 ? Math.floor((maxAllocatableBytes / (1024 * 1024 * 1024)) * 10) / 10 : 0;
  const allocatedBytes = allocatedStorageGb * 1024 * 1024 * 1024;
  const effectiveLeftBytes =
    diskFreeBytes > 0 ? Math.min(Math.max(0, allocatedBytes - usedBytes), diskFreeBytes) : Math.max(0, allocatedBytes - usedBytes);
  const isStorageOverAllocated = diskFreeBytes > 0 && (allocatedBytes - usedBytes) > diskFreeBytes;
  const usedPct = Math.min(100, (usedBytes / Math.max(1, allocatedBytes)) * 100);
  const largest = useMemo(() => [...tracks].sort((a, b) => b.fileSize - a.fileSize).slice(0, 5), [tracks]);

  return (
    <div className="content">
      <section className="tactile-card panel">
        <SectionTitle
          title="Settings"
          action={<button className="pill-btn" onClick={() => void api.openVault()}>Open Vault</button>}
        />
        <div className="split">
          <div>
            <strong>Appearance</strong>
            <p className="muted">Switch between soft tactile Light and matte Dark mode.</p>
          </div>
          <ThemeToggle />
        </div>
        <p className="muted">Vault location</p>
        <p className="path">{vaultDirectory}</p>
      </section>

      <section className="tactile-card panel">
        <SectionTitle title="Storage" />
        {isStorageOverAllocated ? (
          <div className="error">
            <div className="split" style={{ flexWrap: "wrap" }}>
              <span>
                Your device only has {formatBytes(diskFreeBytes)} free, which is less than your remaining{" "}
                {allocatedStorageGb} GB limit. Other apps may have used disk space. Free up space on your Mac or lower
                your limit below.
              </span>
              {maxAllocatableGb >= 0.5 ? (
                <button
                  type="button"
                  className="dl-btn"
                  onClick={() => {
                    setAllocatedStorageGb(maxAllocatableGb);
                    setGbInput(String(maxAllocatableGb));
                    setStorageError("");
                  }}
                >
                  Set to {maxAllocatableGb} GB
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="stat-grid">
          <Stat label="Total Files" value={String(totalFiles)} sub="Audio & video" tone="sage" />
          <Stat label="Memory Used" value={formatBytes(usedBytes)} sub={`${usedPct.toFixed(1)}% used`} tone="stone" />
          <Stat label="Memory Allocated" value={`${allocatedStorageGb} GB`} sub="Editable limit" tone="slate" />
          <Stat
            label="Memory Left"
            value={formatBytes(effectiveLeftBytes)}
            sub={diskFreeBytes > 0 ? `${formatBytes(diskFreeBytes)} free on device` : "Available space"}
            tone="sand"
          />
        </div>

        <div className="meter">
          <span style={{ width: `${usedPct}%` }} />
        </div>

        <div className="split" style={{ flexWrap: "wrap" }}>
          <div>
            <strong>Allocate Storage Limit (GB)</strong>
            <p className="muted">
              {maxAllocatableGb > 0
                ? `Default 5 GB • Max available on your device: ${maxAllocatableGb} GB`
                : "Set how much storage TubeVault can use (default 5 GB)."}
            </p>
          </div>
          <div className="button-row">
            <input
              type="number"
              min="0.5"
              max={maxAllocatableGb > 0 ? maxAllocatableGb : undefined}
              step="0.5"
              className="pill-input"
              style={{ width: "110px", height: "38px" }}
              value={gbInput}
              onChange={(event) => {
                setGbInput(event.target.value);
                setStorageError("");
              }}
            />
            <button
              type="button"
              className="pill-btn pill-btn--sage"
              style={{ height: "38px" }}
              onClick={() => {
                const parsed = Number(gbInput);
                if (!Number.isFinite(parsed) || parsed <= 0) {
                  setStorageError("Enter a valid storage size greater than 0 GB.");
                  return;
                }
                if (maxAllocatableGb > 0 && parsed > maxAllocatableGb) {
                  setStorageError(
                    `You only have ${maxAllocatableGb} GB available on your device. Please choose ${maxAllocatableGb} GB or less.`
                  );
                  return;
                }
                setStorageError("");
                setAllocatedStorageGb(parsed);
                setGbInput(String(Math.round(parsed * 100) / 100));
              }}
            >
              Save
            </button>
          </div>
        </div>
        {storageError ? <p className="error">{storageError}</p> : null}
      </section>

      <section className="tactile-card panel">
        <SectionTitle title="Largest Files" />
        {largest.length === 0 ? (
          <EmptyState text="No files in your vault yet." />
        ) : (
          largest.map((track) => (
            <div className="split list-row" key={track.id}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{track.title}</span>
              <strong>{formatBytes(track.fileSize)}</strong>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

function Player() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const animationRef = useRef<number | null>(null);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioEnergy, setAudioEnergy] = useState({ bass: 0, mid: 0, high: 0, beat: 0 });
  const bandsRef = useRef<Float32Array>(new Float32Array(20));
  const getBands = useCallback((count: number) => {
    const src = bandsRef.current;
    const out = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      out[i] = src[Math.min(src.length - 1, Math.floor((i / Math.max(1, count)) * src.length))] ?? 0;
    }
    return out;
  }, []);
  const tracks = useAppStore((state) => state.tracks);
  const currentTrackId = useAppStore((state) => state.currentTrackId);
  const queue = useAppStore((state) => state.queue);
  const playing = useAppStore((state) => state.playing);
  const setPlaying = useAppStore((state) => state.setPlaying);
  const setCurrentTrack = useAppStore((state) => state.setCurrentTrack);
  const addListeningMs = useAppStore((state) => state.addListeningMs);
  const current = currentTrackId ? tracks.find((track) => track.id === currentTrackId) : undefined;
  const effectiveQueue = queue.length > 0 ? queue : tracks.map((track) => track.id);
  const currentIndex = current ? effectiveQueue.indexOf(current.id) : -1;

  const stopAnalyser = () => {
    if (animationRef.current !== null) {
      window.cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
  };

  const ensureAnalyser = async () => {
    const audio = audioRef.current;
    if (!audio) return null;

    const AudioContextConstructor =
      window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return null;

    if (!audioContextRef.current) {
      const context = new AudioContextConstructor();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      const source = context.createMediaElementSource(audio);
      source.connect(analyser);
      analyser.connect(context.destination);
      audioContextRef.current = context;
      analyserRef.current = analyser;
      sourceRef.current = source;
    }

    if (audioContextRef.current.state === "suspended") {
      await audioContextRef.current.resume();
    }

    return analyserRef.current;
  };

  const startAnalyser = async () => {
    const analyser = await ensureAnalyser();
    if (!analyser) return;
    stopAnalyser();

    const bins = new Uint8Array(analyser.frequencyBinCount);
    let beatMemory = 0;

    const readFrame = () => {
      analyser.getByteFrequencyData(bins);
      const averageRange = (start: number, end: number) => {
        let total = 0;
        for (let index = start; index < end; index += 1) total += bins[index] ?? 0;
        return total / Math.max(1, end - start) / 255;
      };

      const bass = averageRange(1, 8);
      const mid = averageRange(8, 24);
      const high = averageRange(24, bins.length);
      beatMemory = beatMemory * 0.82 + bass * 0.18;
      const beat = Math.max(0, Math.min(1, (bass - beatMemory) * 4 + bass * 0.62));
      const nextBands = bandsRef.current;
      for (let i = 0; i < nextBands.length; i += 1) {
        const binIndex = Math.min(bins.length - 1, 1 + i * 2);
        nextBands[i] = (bins[binIndex] ?? 0) / 255;
      }
      setAudioEnergy({ bass, mid, high, beat });
      animationRef.current = window.requestAnimationFrame(readFrame);
    };

    readFrame();
  };

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      addListeningMs(1000);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing, addListeningMs]);

  useEffect(() => {
    if (!currentTrackId) return;
    if (tracks.some((t) => t.id === currentTrackId)) return;
    const remainingQueue = queue.filter((id) => id !== currentTrackId && tracks.some((t) => t.id === id));
    const nextId = remainingQueue[0] ?? tracks[0]?.id ?? null;
    if (nextId) {
      setCurrentTrack(nextId, remainingQueue.length > 0 ? remainingQueue : tracks.map((t) => t.id));
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
        audioRef.current.load();
      }
      setPlaying(false);
      setCurrentTrack(null, []);
    }
  }, [tracks, currentTrackId, queue, setCurrentTrack, setPlaying]);

  useEffect(() => {
    if (!current || !audioRef.current) return;
    audioRef.current.crossOrigin = "anonymous";
    audioRef.current.src = current.audioUrl;
    void audioRef.current.play().then(() => {
      setPlaying(true);
      void startAnalyser();
      void api.markPlayed(current.id);
    }).catch(() => setPlaying(false));
  }, [current?.id, setPlaying]);

  useEffect(() => {
    return () => {
      stopAnalyser();
      void audioContextRef.current?.close();
    };
  }, []);

  const next = () => {
    if (effectiveQueue.length === 0) return;
    const nextId = currentIndex >= 0 ? effectiveQueue[currentIndex + 1] ?? effectiveQueue[0] : effectiveQueue[0];
    setCurrentTrack(nextId, effectiveQueue);
  };

  const previous = () => {
    if (effectiveQueue.length === 0) return;
    const previousId = currentIndex > 0 ? effectiveQueue[currentIndex - 1] : effectiveQueue[effectiveQueue.length - 1];
    setCurrentTrack(previousId, effectiveQueue);
  };

  const seekFromPointer = (event: React.PointerEvent<HTMLButtonElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const seekDuration = duration || (current?.duration ? current.duration / 1000 : 0);
    if (!seekDuration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * seekDuration;
    setPosition(audio.currentTime);
  };

  return (
    <footer className="player tactile-card">
      <audio
        ref={audioRef}
        onEnded={next}
        crossOrigin="anonymous"
        onPlay={() => {
          setPlaying(true);
          void startAnalyser();
        }}
        onPause={() => {
          setPlaying(false);
          stopAnalyser();
          setAudioEnergy({ bass: 0, mid: 0, high: 0, beat: 0 });
          bandsRef.current.fill(0);
        }}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
      />
      <div className="player-meta">
        {current?.thumbnailUrl ? <img src={current.thumbnailUrl} alt="" /> : <div className="mini-art">♬</div>}
        <div>
          <strong>{current?.title ?? "No track selected"}</strong>
          <p>{current?.artist ?? "Import or download audio"}</p>
        </div>
      </div>
      <div className={playing ? "pulse-visualizer playing" : "pulse-visualizer"}>
        <span>{formatDuration(position * 1000)}</span>
        <button
          className="wave-lane"
          type="button"
          onPointerDown={seekFromPointer}
          aria-label="Seek through current song"
          style={{
            "--bass": audioEnergy.bass.toFixed(3),
            "--mid": audioEnergy.mid.toFixed(3),
            "--high": audioEnergy.high.toFixed(3),
            "--beat": audioEnergy.beat.toFixed(3)
          } as React.CSSProperties}
        >
          <span className="pulse-orbit" />
          <span className="pulse-orbit secondary" />
          <AudioVisualizer
            variant="bars"
            state={playing ? "speaking" : "idle"}
            count={18}
            bands={getBands}
            style={{ width: "100%", height: "26px", position: "relative", zIndex: 2, color: "var(--accent-sage)" }}
          />
          <div className="playhead" style={{ width: `${duration ? Math.min(100, (position / duration) * 100) : 0}%` }} />
        </button>
        <span>{formatDuration((duration || current?.duration || 0) * (duration ? 1000 : 1))}</span>
      </div>
      <div className="transport">
        <button className="icon-pill-btn" onClick={previous} aria-label="Previous track">⏮</button>
        <button
          className="icon-pill-btn pill-btn--sage"
          aria-label={playing ? "Pause" : "Play"}
          onClick={() => {
            const audio = audioRef.current;
            if (!audio) return;
            if (playing) {
              audio.pause();
            } else if (!current && tracks[0]) {
              setCurrentTrack(tracks[0].id, tracks.map((track) => track.id));
            } else {
              void audio.play();
            }
          }}
        >
          {playing ? "⏸" : "▶"}
        </button>
        <button className="icon-pill-btn" onClick={next} aria-label="Next track">⏭</button>
      </div>
    </footer>
  );
}

function Stat({
  label,
  value,
  sub,
  tone = "stone"
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "sage" | "stone" | "slate" | "sand";
}) {
  return (
    <div className={`stat-card stat-card--${tone}`}>
      <span className="eyebrow">{label}</span>
      <strong title={value}>{value}</strong>
      {sub ? <span className="stat-card__sub">{sub}</span> : null}
    </div>
  );
}

function SectionTitle({ title, action }: { title: string; action?: React.ReactNode }) {
  return <div className="section-title"><h2>{title}</h2>{action}</div>;
}

function EmptyState({ text }: { text: string }) {
  return <div className="empty tactile-card">{text}</div>;
}

createRoot(document.getElementById("root")!).render(<App />);

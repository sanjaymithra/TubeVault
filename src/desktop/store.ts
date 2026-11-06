import { create } from "zustand";
import type { Download, Meme, MetadataPreview, Playlist, Track, VaultStats } from "./types";

export type ThemeMode = "light" | "dark";
type RepeatMode = "off" | "one" | "all";
type View = "dashboard" | "library" | "downloads" | "playlists" | "memes" | "settings";

const ALLOCATED_GB_KEY = "tubevault-allocated-gb";

const loadAllocatedGb = (): number => {
  try {
    const raw = window.localStorage.getItem(ALLOCATED_GB_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return 5;
};

const saveAllocatedGb = (gb: number) => {
  try {
    window.localStorage.setItem(ALLOCATED_GB_KEY, String(gb));
  } catch {
    // ignore
  }
};

const LISTENING_STORAGE_KEY = "tubevault-listening-stats";

type ListeningSnapshot = {
  listeningSince: string;
  totalListeningMs: number;
};

const loadListeningSnapshot = (): ListeningSnapshot => {
  try {
    const raw = window.localStorage.getItem(LISTENING_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ListeningSnapshot>;
      if (typeof parsed.listeningSince === "string" && typeof parsed.totalListeningMs === "number") {
        return { listeningSince: parsed.listeningSince, totalListeningMs: parsed.totalListeningMs };
      }
    }
  } catch {
    // ignore storage errors
  }
  const initial: ListeningSnapshot = {
    listeningSince: new Date().toISOString(),
    totalListeningMs: 0
  };
  try {
    window.localStorage.setItem(LISTENING_STORAGE_KEY, JSON.stringify(initial));
  } catch {
    // ignore storage errors
  }
  return initial;
};

const saveListeningSnapshot = (snapshot: ListeningSnapshot) => {
  try {
    window.localStorage.setItem(LISTENING_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage errors
  }
};

const getInitialTheme = (): ThemeMode => {
  try {
    const saved = window.localStorage.getItem("tubevault-theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors
  }
  return "light";
};

const persistTheme = (theme: ThemeMode) => {
  try {
    window.localStorage.setItem("tubevault-theme", theme);
  } catch {
    // ignore storage errors
  }
};

const PLAYLIST_COVERS_KEY = "tubevault-playlist-covers";

const loadPlaylistCovers = (): Record<string, string> => {
  try {
    const raw = window.localStorage.getItem(PLAYLIST_COVERS_KEY);
    if (raw) return JSON.parse(raw) as Record<string, string>;
  } catch {
    // ignore storage errors
  }
  return {};
};

const savePlaylistCovers = (covers: Record<string, string>) => {
  try {
    window.localStorage.setItem(PLAYLIST_COVERS_KEY, JSON.stringify(covers));
  } catch {
    // ignore storage errors
  }
};

const initialListening = loadListeningSnapshot();
const initialPlaylistCovers = loadPlaylistCovers();

type AppState = {
  theme: ThemeMode;
  configured: boolean;
  vaultDirectory: string;
  activeView: View;
  tracks: Track[];
  downloads: Download[];
  playlists: Playlist[];
  memes: Meme[];
  stats: VaultStats | null;
  query: string;
  preview: MetadataPreview | null;
  error: string;
  currentTrackId: string | null;
  queue: string[];
  playing: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  listeningSince: string;
  totalListeningMs: number;
  playlistCovers: Record<string, string>;
  allocatedStorageGb: number;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setActiveView: (view: View) => void;
  setQuery: (query: string) => void;
  setPreview: (preview: MetadataPreview | null) => void;
  setError: (error: string) => void;
  setConfigured: (configured: boolean, vaultDirectory?: string) => void;
  setTracks: (tracks: Track[]) => void;
  setDownloads: (downloads: Download[]) => void;
  setPlaylists: (playlists: Playlist[]) => void;
  setMemes: (memes: Meme[]) => void;
  setStats: (stats: VaultStats) => void;
  setCurrentTrack: (trackId: string | null, queue?: string[]) => void;
  playNext: (trackId: string) => void;
  setPlaying: (playing: boolean) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addListeningMs: (deltaMs: number) => void;
  resetListening: () => void;
  setPlaylistCovers: (covers: Record<string, string>) => void;
  setPlaylistCover: (playlistId: string, coverUrl: string) => void;
  setAllocatedStorageGb: (gb: number) => void;
};

export const useAppStore = create<AppState>((set) => ({
  theme: getInitialTheme(),
  configured: false,
  vaultDirectory: "",
  activeView: "dashboard",
  tracks: [],
  downloads: [],
  playlists: [],
  memes: [],
  stats: null,
  query: "",
  preview: null,
  error: "",
  currentTrackId: null,
  queue: [],
  playing: false,
  shuffle: false,
  repeat: "off",
  listeningSince: initialListening.listeningSince,
  totalListeningMs: initialListening.totalListeningMs,
  playlistCovers: initialPlaylistCovers,
  allocatedStorageGb: loadAllocatedGb(),
  setTheme: (theme) => {
    persistTheme(theme);
    set({ theme });
  },
  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.theme === "light" ? "dark" : "light";
      persistTheme(next);
      return { theme: next };
    }),
  setActiveView: (activeView) => set({ activeView }),
  setQuery: (query) => set({ query }),
  setPreview: (preview) => set({ preview }),
  setError: (error) => set({ error }),
  setConfigured: (configured, vaultDirectory = "") => set({ configured, vaultDirectory }),
  setTracks: (tracks) => set({ tracks }),
  setDownloads: (downloads) => set({ downloads }),
  setPlaylists: (playlists) => set({ playlists }),
  setMemes: (memes) => set({ memes }),
  setStats: (stats) => set({ stats }),
  setCurrentTrack: (currentTrackId, queue) => set((state) => ({ currentTrackId, queue: queue ?? state.queue })),
  playNext: (trackId) =>
    set((state) => {
      if (!state.currentTrackId) {
        return { currentTrackId: trackId, queue: [trackId] };
      }
      const baseQueue = state.queue.length > 0 ? state.queue : state.tracks.map((t) => t.id);
      const filtered = baseQueue.filter((id) => id !== trackId);
      const currentIdx = filtered.indexOf(state.currentTrackId);
      const insertAt = currentIdx >= 0 ? currentIdx + 1 : 0;
      filtered.splice(insertAt, 0, trackId);
      return { queue: filtered };
    }),
  setPlaying: (playing) => set({ playing }),
  toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),
  cycleRepeat: () => set((state) => ({ repeat: state.repeat === "off" ? "all" : state.repeat === "all" ? "one" : "off" })),
  addListeningMs: (deltaMs) =>
    set((state) => {
      const totalListeningMs = state.totalListeningMs + deltaMs;
      saveListeningSnapshot({ listeningSince: state.listeningSince, totalListeningMs });
      return { totalListeningMs };
    }),
  resetListening: () => {
    const resetSnapshot: ListeningSnapshot = {
      listeningSince: new Date().toISOString(),
      totalListeningMs: 0
    };
    saveListeningSnapshot(resetSnapshot);
    set(resetSnapshot);
  },
  setPlaylistCovers: (covers) => set({ playlistCovers: covers }),
  setPlaylistCover: (playlistId, coverUrl) =>
    set((state) => {
      const next = { ...state.playlistCovers };
      if (coverUrl) next[playlistId] = coverUrl;
      else delete next[playlistId];
      savePlaylistCovers(next);
      return { playlistCovers: next };
    }),
  setAllocatedStorageGb: (gb) => {
    const safe = Number.isFinite(gb) && gb > 0 ? Math.round(gb * 100) / 100 : 5;
    saveAllocatedGb(safe);
    set({ allocatedStorageGb: safe });
  }
}));

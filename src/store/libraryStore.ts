import { create } from "zustand";
import * as Sharing from "expo-sharing";
import { deleteLocalFile } from "@/services/fileSystem";
import { getJson, setJson } from "@/services/storage";
import type { LibraryLayout, MediaId, MediaItem, SortMode } from "@/types/media";

const STORAGE_KEY = "tubevault.library";

type LibraryState = {
  items: MediaItem[];
  query: string;
  sortMode: SortMode;
  layout: LibraryLayout;
  addMedia: (item: MediaItem) => void;
  deleteMedia: (id: MediaId) => Promise<void>;
  renameMedia: (id: MediaId, title: string) => void;
  shareMedia: (id: MediaId) => Promise<void>;
  setQuery: (query: string) => void;
  setSortMode: (sortMode: SortMode) => void;
  setLayout: (layout: LibraryLayout) => void;
  hasSourceUrl: (url: string) => boolean;
};

const persist = (items: MediaItem[]): void => setJson(STORAGE_KEY, items);

export const useLibraryStore = create<LibraryState>((set, get) => ({
  items: getJson<MediaItem[]>(STORAGE_KEY, []),
  query: "",
  sortMode: "recent",
  layout: "grid",
  addMedia: (item) =>
    set((state) => {
      const items = [item, ...state.items.filter((existing) => existing.id !== item.id)];
      persist(items);
      return { items };
    }),
  deleteMedia: async (id) => {
    const item = get().items.find((media) => media.id === id);
    if (item) {
      await deleteLocalFile(item.localFilePath);
    }
    set((state) => {
      const items = state.items.filter((media) => media.id !== id);
      persist(items);
      return { items };
    });
  },
  renameMedia: (id, title) =>
    set((state) => {
      const items = state.items.map((media) => (media.id === id ? { ...media, title: title.trim() } : media));
      persist(items);
      return { items };
    }),
  shareMedia: async (id) => {
    const item = get().items.find((media) => media.id === id);
    if (!item || !(await Sharing.isAvailableAsync())) {
      return;
    }
    await Sharing.shareAsync(item.localFilePath, {
      dialogTitle: `Share ${item.title}`,
      mimeType: "audio/mpeg"
    });
  },
  setQuery: (query) => set({ query }),
  setSortMode: (sortMode) => set({ sortMode }),
  setLayout: (layout) => set({ layout }),
  hasSourceUrl: (url) => get().items.some((item) => item.sourceUrl === url)
}));

export const getVisibleLibrary = (items: MediaItem[], queryValue: string, sortMode: SortMode): MediaItem[] => {
  const query = queryValue.trim().toLowerCase();
  const filtered = query
    ? items.filter(
        (item) =>
          item.title.toLowerCase().includes(query) ||
          item.artist.toLowerCase().includes(query) ||
          item.sourceUrl.toLowerCase().includes(query)
      )
    : items;

  return [...filtered].sort((a, b) => {
    if (sortMode === "title") return a.title.localeCompare(b.title);
    if (sortMode === "artist") return a.artist.localeCompare(b.artist);
    if (sortMode === "duration") return (b.durationMs ?? 0) - (a.durationMs ?? 0);
    return Date.parse(b.downloadDate) - Date.parse(a.downloadDate);
  });
};

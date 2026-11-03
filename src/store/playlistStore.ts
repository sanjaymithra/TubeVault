import { create } from "zustand";
import { getJson, setJson } from "@/services/storage";
import { createId } from "@/utils/id";
import type { MediaId, Playlist } from "@/types/media";

const STORAGE_KEY = "tubevault.playlists";

type PlaylistState = {
  playlists: Playlist[];
  createPlaylist: (name: string) => Playlist;
  renamePlaylist: (id: string, name: string) => void;
  deletePlaylist: (id: string) => void;
  addSong: (playlistId: string, mediaId: MediaId) => void;
  removeSong: (playlistId: string, mediaId: MediaId) => void;
};

const persist = (playlists: Playlist[]): void => setJson(STORAGE_KEY, playlists);

export const usePlaylistStore = create<PlaylistState>((set, get) => ({
  playlists: getJson<Playlist[]>(STORAGE_KEY, []),
  createPlaylist: (name) => {
    const now = new Date().toISOString();
    const playlist: Playlist = {
      id: createId("playlist"),
      name: name.trim() || "New Playlist",
      mediaIds: [],
      createdAt: now,
      updatedAt: now
    };
    const playlists = [playlist, ...get().playlists];
    persist(playlists);
    set({ playlists });
    return playlist;
  },
  renamePlaylist: (id, name) =>
    set((state) => {
      const playlists = state.playlists.map((playlist) =>
        playlist.id === id ? { ...playlist, name: name.trim(), updatedAt: new Date().toISOString() } : playlist
      );
      persist(playlists);
      return { playlists };
    }),
  deletePlaylist: (id) =>
    set((state) => {
      const playlists = state.playlists.filter((playlist) => playlist.id !== id);
      persist(playlists);
      return { playlists };
    }),
  addSong: (playlistId, mediaId) =>
    set((state) => {
      const playlists = state.playlists.map((playlist) =>
        playlist.id === playlistId && !playlist.mediaIds.includes(mediaId)
          ? { ...playlist, mediaIds: [...playlist.mediaIds, mediaId], updatedAt: new Date().toISOString() }
          : playlist
      );
      persist(playlists);
      return { playlists };
    }),
  removeSong: (playlistId, mediaId) =>
    set((state) => {
      const playlists = state.playlists.map((playlist) =>
        playlist.id === playlistId
          ? {
              ...playlist,
              mediaIds: playlist.mediaIds.filter((id) => id !== mediaId),
              updatedAt: new Date().toISOString()
            }
          : playlist
      );
      persist(playlists);
      return { playlists };
    })
}));

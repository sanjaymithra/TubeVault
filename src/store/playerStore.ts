import { create } from "zustand";
import { Audio, AVPlaybackStatus } from "expo-av";
import { Platform } from "react-native";
import type { MediaId, MediaItem, RepeatMode } from "@/types/media";

export type PlayerState = {
  queue: MediaItem[];
  currentId: MediaId | null;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
  shuffle: boolean;
  repeat: RepeatMode;
  sound: Audio.Sound | null;
  loadQueue: (queue: MediaItem[], startId?: MediaId) => Promise<void>;
  playMedia: (item: MediaItem, queue?: MediaItem[]) => Promise<void>;
  togglePlay: () => Promise<void>;
  seekTo: (positionMs: number) => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
};

const getStatusPatch = (status: AVPlaybackStatus): Pick<PlayerState, "isPlaying" | "positionMs" | "durationMs"> | null => {
  if (!status.isLoaded) {
    return null;
  }
  return {
    isPlaying: status.isPlaying,
    positionMs: status.positionMillis,
    durationMs: status.durationMillis ?? 0
  };
};

const isPlayableUri = (uri: string): boolean =>
  Platform.OS !== "web" || /\.(mp3|m4a|aac|wav|caf|ogg)(\?|$)/i.test(uri) || uri.startsWith("blob:");

export const usePlayerStore = create<PlayerState>((set, get) => ({
  queue: [],
  currentId: null,
  isPlaying: false,
  positionMs: 0,
  durationMs: 0,
  shuffle: false,
  repeat: "off",
  sound: null,
  loadQueue: async (queue, startId) => {
    const target = queue.find((item) => item.id === startId) ?? queue[0];
    set({ queue });
    if (target) {
      await get().playMedia(target, queue);
    }
  },
  playMedia: async (item, queue) => {
    const existing = get().sound;
    if (existing) {
      await existing.unloadAsync();
    }

    if (!isPlayableUri(item.localFilePath)) {
      set({
        sound: null,
        queue: queue ?? get().queue,
        currentId: item.id,
        isPlaying: false,
        positionMs: 0,
        durationMs: item.durationMs ?? 0
      });
      return;
    }

    await Audio.setAudioModeAsync({
      staysActiveInBackground: true,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true
    });

    const { sound } = await Audio.Sound.createAsync(
      { uri: item.localFilePath },
      { shouldPlay: true },
      (status) => {
        const patch = getStatusPatch(status);
        if (patch) {
          set(patch);
          if (status.isLoaded && status.didJustFinish) {
            void get().next();
          }
        }
      }
    );

    set({
      sound,
      queue: queue ?? get().queue,
      currentId: item.id,
      isPlaying: true,
      positionMs: 0,
      durationMs: item.durationMs ?? 0
    });
  },
  togglePlay: async () => {
    const sound = get().sound;
    if (!sound) return;
    if (get().isPlaying) {
      await sound.pauseAsync();
      set({ isPlaying: false });
    } else {
      await sound.playAsync();
      set({ isPlaying: true });
    }
  },
  seekTo: async (positionMs) => {
    const sound = get().sound;
    if (!sound) return;
    await sound.setPositionAsync(positionMs);
    set({ positionMs });
  },
  next: async () => {
    const { queue, currentId, repeat, shuffle } = get();
    if (queue.length === 0) return;
    const currentIndex = queue.findIndex((item) => item.id === currentId);
    const nextIndex =
      repeat === "one"
        ? currentIndex
        : shuffle
          ? Math.floor(Math.random() * queue.length)
          : currentIndex + 1 < queue.length
            ? currentIndex + 1
            : repeat === "all"
              ? 0
              : currentIndex;
    const item = queue[Math.max(0, nextIndex)];
    if (item) await get().playMedia(item, queue);
  },
  previous: async () => {
    const { queue, currentId } = get();
    if (queue.length === 0) return;
    const currentIndex = queue.findIndex((item) => item.id === currentId);
    const item = queue[Math.max(0, currentIndex - 1)];
    if (item) await get().playMedia(item, queue);
  },
  toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),
  cycleRepeat: () =>
    set((state) => ({ repeat: state.repeat === "off" ? "all" : state.repeat === "all" ? "one" : "off" }))
}));

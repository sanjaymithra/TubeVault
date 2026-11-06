export type Track = {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number | null;
  thumbnailPath: string;
  thumbnailUrl: string;
  audioPath: string;
  audioUrl: string;
  sourceUrl: string;
  sourceType: string;
  fileSize: number;
  downloadDate: string;
  addedAt: string;
  playCount: number;
  lastPlayed: string;
};

export type Download = {
  id: string;
  sourceUrl: string;
  status: string;
  progress: number;
  speed?: string;
  eta?: string;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
};

export type MetadataPreview = {
  title: string;
  artist: string;
  album: string;
  duration: number | null;
  thumbnail: string;
  sourceUrl: string;
  sourceType: string;
};

export type VaultStats = {
  totalTracks: number;
  storageUsed: number;
  totalPlayTime: number;
  recentlyAdded: Track[];
  vaultDirectory: string;
  encryptionLabel: string;
  diskFreeBytes?: number;
  diskTotalBytes?: number;
};

export type Playlist = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  trackIds: string[];
};

export type Meme = {
  id: string;
  title: string;
  creator: string;
  duration: number | null;
  thumbnailPath: string;
  thumbnailUrl: string;
  videoPath: string;
  videoUrl: string;
  sourceUrl: string;
  fileSize: number;
  addedAt: string;
  playCount: number;
  lastPlayed: string;
};

export type TubeVaultApi = {
  setTheme: (theme: "light" | "dark") => Promise<void>;
  getVaultState: () => Promise<{ configured: boolean; vaultDirectory?: string }>;
  chooseVault: () => Promise<{ configured: boolean; vaultDirectory?: string }>;
  useDefaultVault: () => Promise<{ configured: boolean; vaultDirectory?: string }>;
  listTracks: () => Promise<Track[]>;
  rescanLibrary: () => Promise<Track[]>;
  deleteTrack: (trackId: string) => Promise<Track[]>;
  markPlayed: (trackId: string) => Promise<void>;
  resetListeningStats: () => Promise<void>;
  fetchMetadata: (sourceUrl: string) => Promise<MetadataPreview>;
  startDownload: (sourceUrl: string, prefetchedMetadata?: MetadataPreview | null) => Promise<string>;
  listDownloads: () => Promise<Download[]>;
  pauseDownload: (downloadId: string) => Promise<void>;
  resumeDownload: (downloadId: string) => Promise<void>;
  deleteDownload: (downloadId: string) => Promise<void>;
  listMemes: () => Promise<Meme[]>;
  startMemeDownload: (sourceUrl: string) => Promise<string>;
  importFiles: () => Promise<string[]>;
  choosePlaylistCover: () => Promise<string>;
  getStats: () => Promise<VaultStats>;
  openVault: () => Promise<string>;
  listPlaylists: () => Promise<Playlist[]>;
  getPlaylistCovers: () => Promise<Record<string, string>>;
  setPlaylistCover: (playlistId: string, coverUrl: string) => Promise<Record<string, string>>;
  createPlaylist: (name: string) => Promise<string>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  onLibraryChanged: (callback: () => void) => () => void;
  onDownloadsChanged: (callback: () => void) => () => void;
  onMemesChanged: (callback: () => void) => () => void;
};

declare global {
  interface Window {
    tubevault: TubeVaultApi;
  }
}

export type MediaId = string;

export type RepeatMode = "off" | "one" | "all";

export type SortMode = "recent" | "title" | "artist" | "duration";

export type LibraryLayout = "grid" | "list";

export type DownloadStatus = "queued" | "fetching" | "downloading" | "completed" | "failed" | "cancelled";

export type YouTubeMetadata = {
  title: string;
  artist: string;
  thumbnail: string;
  url: string;
  durationMs: number | null;
};

export type MediaItem = {
  id: MediaId;
  title: string;
  artist: string;
  thumbnail: string;
  sourceUrl: string;
  downloadDate: string;
  durationMs: number | null;
  localFilePath: string;
};

export type DownloadJob = {
  id: string;
  url: string;
  status: DownloadStatus;
  progress: number;
  retries: number;
  createdAt: string;
  metadata?: YouTubeMetadata;
  error?: string;
};

export type Playlist = {
  id: string;
  name: string;
  mediaIds: MediaId[];
  createdAt: string;
  updatedAt: string;
};

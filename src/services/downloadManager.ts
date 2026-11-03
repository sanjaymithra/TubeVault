import * as FileSystem from "expo-file-system/legacy";
import { ensureMediaDirectories, mediaDirectory, supportsNativeFileSystem } from "@/services/fileSystem";
import { fetchYouTubeMetadata } from "@/services/metadataService";
import { useDownloadStore } from "@/store/downloadStore";
import { useLibraryStore } from "@/store/libraryStore";
import type { DownloadJob, MediaItem, YouTubeMetadata } from "@/types/media";
import { createId } from "@/utils/id";
import { normalizeUrl } from "@/utils/youtube";

type DownloadEndpointResponse = {
  audioUrl: string;
  title?: string;
  artist?: string;
  thumbnail?: string;
  durationMs?: number | null;
};

type LocalMediaServerResponse = {
  title: string;
  artist: string;
  thumbnail: string;
  durationMs: number | null;
  localFilePath: string;
  savedPath: string;
};

const activeDownloads = new Map<string, FileSystem.DownloadResumable>();
const localMediaServerUrl = process.env.EXPO_PUBLIC_TUBEVAULT_MEDIA_SERVER ?? "http://127.0.0.1:4317";

const isRealMediaPath = (path: string): boolean =>
  path.startsWith("file://") ||
  path.startsWith(`${localMediaServerUrl}/media/`) ||
  /\.(mp3|m4a|aac|wav|caf|webm|ogg|opus)(\?|$)/i.test(path);

const getExtension = (url: string): string => {
  const clean = url.split("?")[0] ?? "";
  const match = clean.match(/\.(mp3|m4a|aac|wav|caf)$/i);
  return match?.[1]?.toLowerCase() ?? "mp3";
};

const resolveAudioUrl = async (url: string, metadata: YouTubeMetadata): Promise<DownloadEndpointResponse> => {
  const endpoint = process.env.EXPO_PUBLIC_DOWNLOAD_ENDPOINT;
  if (endpoint) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url })
    });
    if (!response.ok) {
      throw new Error("The configured download service rejected this URL.");
    }
    return (await response.json()) as DownloadEndpointResponse;
  }

  if (/\.(mp3|m4a|aac|wav|caf)(\?|$)/i.test(url)) {
    return { audioUrl: url };
  }

  throw new Error(
    "Metadata is ready, but YouTube audio download needs a lawful backend. Set EXPO_PUBLIC_DOWNLOAD_ENDPOINT to enable saving this track."
  );
};

export const enqueueDownload = async (url: string): Promise<DownloadJob> => {
  const normalized = normalizeUrl(url);
  const downloadStore = useDownloadStore.getState();
  const libraryStore = useLibraryStore.getState();
  const existingMedia = libraryStore.items.find((item) => item.sourceUrl === normalized);

  if (existingMedia && isRealMediaPath(existingMedia.localFilePath)) {
    throw new Error("This track already exists in your vault.");
  }
  if (existingMedia) {
    await libraryStore.deleteMedia(existingMedia.id);
  }

  const existing = downloadStore.findByUrl(normalized);
  if (existing && existing.status !== "failed" && existing.status !== "cancelled") {
    throw new Error("This URL is already in the download queue.");
  }
  if (existing) {
    downloadStore.removeJob(existing.id);
  }

  const job: DownloadJob = {
    id: createId("download"),
    url: normalized,
    status: "queued",
    progress: 0,
    retries: 0,
    createdAt: new Date().toISOString()
  };

  downloadStore.upsertJob(job);
  void runDownload(job.id);
  return job;
};

export const cancelDownload = async (jobId: string): Promise<void> => {
  const download = activeDownloads.get(jobId);
  if (download) {
    await download.pauseAsync().catch(() => undefined);
    activeDownloads.delete(jobId);
  }
  useDownloadStore.getState().setJobStatus(jobId, "cancelled");
};

export const retryDownload = async (jobId: string): Promise<void> => {
  const store = useDownloadStore.getState();
  const job = store.jobs.find((item) => item.id === jobId);
  if (!job) return;
  store.updateJob(jobId, { retries: job.retries + 1, progress: 0, status: "queued", error: undefined });
  await runDownload(jobId);
};

export const runDownload = async (jobId: string): Promise<void> => {
  const downloadStore = useDownloadStore.getState();
  const libraryStore = useLibraryStore.getState();
  const job = downloadStore.jobs.find((item) => item.id === jobId);
  if (!job) return;

  try {
    downloadStore.updateJob(jobId, { status: "fetching", progress: 0.05, error: undefined });
    const metadata = job.metadata ?? (await fetchYouTubeMetadata(job.url));
    downloadStore.attachMetadata(jobId, metadata);

    if (!supportsNativeFileSystem) {
      downloadStore.updateJob(jobId, { status: "downloading", progress: 0.2 });
      const response = await fetch(`${localMediaServerUrl}/api/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: job.url })
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({ error: "Local media server download failed." }))) as {
          error?: string;
        };
        throw new Error(body.error ?? "Local media server download failed.");
      }

      const downloaded = (await response.json()) as LocalMediaServerResponse;
      const media = mediaFromLocalServer(downloaded, job.url, metadata);
      libraryStore.addMedia(media);
      downloadStore.updateJob(jobId, { status: "completed", progress: 1, metadata: mediaToMetadata(media) });
      downloadStore.removeJob(jobId);
      return;
    }

    await ensureMediaDirectories();

    const resolved = await resolveAudioUrl(job.url, metadata);
    const title = resolved.title ?? metadata.title;
    const artist = resolved.artist ?? metadata.artist;
    const extension = getExtension(resolved.audioUrl);
    const mediaId = createId("media");
    const localFilePath = `${mediaDirectory}${mediaId}.${extension}`;

    downloadStore.updateJob(jobId, { status: "downloading", progress: 0.12 });
    const resumable = FileSystem.createDownloadResumable(resolved.audioUrl, localFilePath, {}, (progress) => {
      const total = progress.totalBytesExpectedToWrite;
      const written = progress.totalBytesWritten;
      const percentage = total > 0 ? written / total : 0;
      useDownloadStore.getState().updateJob(jobId, { progress: Math.min(0.98, Math.max(0.12, percentage)) });
    });
    activeDownloads.set(jobId, resumable);
    const result = await resumable.downloadAsync();
    activeDownloads.delete(jobId);

    if (!result?.uri) {
      throw new Error("Download finished without a saved media file.");
    }

    const media: MediaItem = {
      id: mediaId,
      title,
      artist,
      thumbnail: resolved.thumbnail ?? metadata.thumbnail,
      sourceUrl: job.url,
      downloadDate: new Date().toISOString(),
      durationMs: resolved.durationMs ?? metadata.durationMs,
      localFilePath: result.uri
    };

    libraryStore.addMedia(media);
    downloadStore.updateJob(jobId, { status: "completed", progress: 1, metadata: mediaToMetadata(media) });
  } catch (error) {
    activeDownloads.delete(jobId);
    downloadStore.updateJob(jobId, {
      status: "failed",
      error: error instanceof Error ? error.message : "Download failed."
    });
  }
};

const mediaFromLocalServer = (
  downloaded: LocalMediaServerResponse,
  sourceUrl: string,
  fallback: YouTubeMetadata
): MediaItem => ({
  id: createId("media"),
  title: downloaded.title || fallback.title,
  artist: downloaded.artist || fallback.artist,
  thumbnail: downloaded.thumbnail || fallback.thumbnail,
  sourceUrl,
  downloadDate: new Date().toISOString(),
  durationMs: downloaded.durationMs ?? fallback.durationMs,
  localFilePath: downloaded.localFilePath
});

const mediaToMetadata = (media: MediaItem): YouTubeMetadata => ({
  title: media.title,
  artist: media.artist,
  thumbnail: media.thumbnail,
  url: media.sourceUrl,
  durationMs: media.durationMs
});

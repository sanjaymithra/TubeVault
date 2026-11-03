import { useState } from "react";
import * as Clipboard from "expo-clipboard";
import { enqueueDownload } from "@/services/downloadManager";
import { fetchYouTubeMetadata } from "@/services/metadataService";
import type { YouTubeMetadata } from "@/types/media";
import { isValidYouTubeUrl } from "@/utils/youtube";

type ImportState = {
  url: string;
  metadata: YouTubeMetadata | null;
  error: string | null;
  loading: boolean;
  setUrl: (url: string) => void;
  paste: () => Promise<void>;
  fetchMetadata: () => Promise<void>;
  download: () => Promise<void>;
};

export const useHomeImport = (): ImportState => {
  const [url, setUrl] = useState("");
  const [metadata, setMetadata] = useState<YouTubeMetadata | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchMetadata = async (): Promise<void> => {
    setError(null);
    if (!isValidYouTubeUrl(url)) {
      setMetadata(null);
      setError("Paste a valid YouTube URL.");
      return;
    }
    setLoading(true);
    try {
      setMetadata(await fetchYouTubeMetadata(url));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load metadata.");
    } finally {
      setLoading(false);
    }
  };

  const paste = async (): Promise<void> => {
    const text = await Clipboard.getStringAsync();
    setUrl(text);
    setError(null);
  };

  const download = async (): Promise<void> => {
    setError(null);
    if (!isValidYouTubeUrl(url)) {
      setError("Paste a valid YouTube URL.");
      return;
    }
    setLoading(true);
    try {
      await enqueueDownload(url);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Could not start download.");
    } finally {
      setLoading(false);
    }
  };

  return { url, metadata, error, loading, setUrl, paste, fetchMetadata, download };
};

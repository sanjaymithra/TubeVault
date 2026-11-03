import { normalizeUrl } from "@/utils/youtube";
import type { YouTubeMetadata } from "@/types/media";

type OEmbedResponse = {
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
};

type PlayerVideoDetails = {
  title?: string;
  author?: string;
  thumbnail?: {
    thumbnails?: { url?: string }[];
  };
  lengthSeconds?: string;
};

type PlayerResponse = {
  videoDetails?: PlayerVideoDetails;
};

const parsePlayerResponse = (html: string): PlayerResponse | null => {
  const marker = "ytInitialPlayerResponse = ";
  const start = html.indexOf(marker);
  if (start === -1) {
    return null;
  }

  const jsonStart = start + marker.length;
  const end = html.indexOf(";</script>", jsonStart);
  if (end === -1) {
    return null;
  }

  try {
    return JSON.parse(html.slice(jsonStart, end)) as PlayerResponse;
  } catch {
    return null;
  }
};

const fetchPlayerMetadata = async (url: string): Promise<Partial<YouTubeMetadata>> => {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return {};
    }

    const html = await response.text();
    const details = parsePlayerResponse(html)?.videoDetails;
    const durationSeconds = details?.lengthSeconds ? Number.parseInt(details.lengthSeconds, 10) : Number.NaN;
    const thumbnails = details?.thumbnail?.thumbnails ?? [];
    const largestThumbnail = thumbnails[thumbnails.length - 1]?.url;

    return {
      title: details?.title,
      artist: details?.author,
      thumbnail: largestThumbnail,
      durationMs: Number.isFinite(durationSeconds) ? durationSeconds * 1000 : null
    };
  } catch {
    return {};
  }
};

export const fetchYouTubeMetadata = async (url: string): Promise<YouTubeMetadata> => {
  const normalized = normalizeUrl(url);
  const [response, playerMetadata] = await Promise.all([
    fetch(
    `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(normalized)}`
    ),
    fetchPlayerMetadata(normalized)
  ]);

  if (!response.ok) {
    throw new Error("Could not fetch YouTube metadata for this link.");
  }

  const data = (await response.json()) as OEmbedResponse;
  return {
    title: playerMetadata.title?.trim() || data.title?.trim() || "Untitled YouTube audio",
    artist: playerMetadata.artist?.trim() || data.author_name?.trim() || "Unknown channel",
    thumbnail: playerMetadata.thumbnail || data.thumbnail_url || "",
    url: normalized,
    durationMs: playerMetadata.durationMs ?? null
  };
};

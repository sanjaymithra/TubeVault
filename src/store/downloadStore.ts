import { create } from "zustand";
import { getJson, setJson } from "@/services/storage";
import type { DownloadJob, DownloadStatus, YouTubeMetadata } from "@/types/media";

const STORAGE_KEY = "tubevault.downloads";

type DownloadState = {
  jobs: DownloadJob[];
  upsertJob: (job: DownloadJob) => void;
  updateJob: (id: string, patch: Partial<DownloadJob>) => void;
  setJobStatus: (id: string, status: DownloadStatus, error?: string) => void;
  removeJob: (id: string) => void;
  findByUrl: (url: string) => DownloadJob | undefined;
  attachMetadata: (id: string, metadata: YouTubeMetadata) => void;
};

const persist = (jobs: DownloadJob[]): void => setJson(STORAGE_KEY, jobs);

export const useDownloadStore = create<DownloadState>((set, get) => ({
  jobs: getJson<DownloadJob[]>(STORAGE_KEY, []),
  upsertJob: (job) =>
    set((state) => {
      const jobs = [job, ...state.jobs.filter((existing) => existing.id !== job.id)];
      persist(jobs);
      return { jobs };
    }),
  updateJob: (id, patch) =>
    set((state) => {
      const jobs = state.jobs.map((job) => (job.id === id ? { ...job, ...patch } : job));
      persist(jobs);
      return { jobs };
    }),
  setJobStatus: (id, status, error) => get().updateJob(id, { status, error }),
  removeJob: (id) =>
    set((state) => {
      const jobs = state.jobs.filter((job) => job.id !== id);
      persist(jobs);
      return { jobs };
    }),
  findByUrl: (url) => get().jobs.find((job) => job.url === url),
  attachMetadata: (id, metadata) => get().updateJob(id, { metadata })
}));

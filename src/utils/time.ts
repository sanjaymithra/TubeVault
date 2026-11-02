export const formatDuration = (durationMs: number | null): string => {
  if (durationMs === null || Number.isNaN(durationMs)) {
    return "--:--";
  }

  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
};

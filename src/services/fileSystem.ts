import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";

const baseDirectory = `${FileSystem.documentDirectory ?? ""}tubevault/`;
export const mediaDirectory = `${baseDirectory}media/`;
export const artworkDirectory = `${baseDirectory}artwork/`;
export const supportsNativeFileSystem = Platform.OS !== "web";

export const ensureMediaDirectories = async (): Promise<void> => {
  if (!supportsNativeFileSystem) {
    return;
  }
  await FileSystem.makeDirectoryAsync(mediaDirectory, { intermediates: true });
  await FileSystem.makeDirectoryAsync(artworkDirectory, { intermediates: true });
};

export const deleteLocalFile = async (uri: string): Promise<void> => {
  if (!supportsNativeFileSystem || !uri) {
    return;
  }
  const info = await FileSystem.getInfoAsync(uri);
  if (info.exists) {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  }
};

export const getStorageUsage = async (): Promise<number> => {
  if (!supportsNativeFileSystem) {
    return 0;
  }
  await ensureMediaDirectories();
  const files = await FileSystem.readDirectoryAsync(mediaDirectory);
  const sizes = await Promise.all(
    files.map(async (file) => {
      const info = await FileSystem.getInfoAsync(`${mediaDirectory}${file}`);
      return info.exists && typeof info.size === "number" ? info.size : 0;
    })
  );
  return sizes.reduce((total, size) => total + size, 0);
};

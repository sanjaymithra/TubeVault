import { createMMKV } from "react-native-mmkv";

const storage = createMMKV({ id: "tubevault-storage" });

export const getJson = <T>(key: string, fallback: T): T => {
  const raw = storage.getString(key);
  if (!raw) {
    return fallback;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

export const setJson = <T>(key: string, value: T): void => {
  storage.set(key, JSON.stringify(value));
};

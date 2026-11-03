import { useMemo } from "react";
import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Alert, Pressable, Text, TextInput, View } from "react-native";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { IconButton } from "@/components/ui/IconButton";
import { colors, radii } from "@/constants/theme";
import { getVisibleLibrary, useLibraryStore } from "@/store/libraryStore";
import { usePlayerStore } from "@/store/playerStore";
import type { SortMode } from "@/types/media";
import { formatDuration } from "@/utils/time";

export const LibraryPanel = () => {
  const items = useLibraryStore((state) => state.items);
  const query = useLibraryStore((state) => state.query);
  const sortMode = useLibraryStore((state) => state.sortMode);
  const visible = useMemo(() => getVisibleLibrary(items, query, sortMode), [items, query, sortMode]);
  const layout = useLibraryStore((state) => state.layout);
  const setQuery = useLibraryStore((state) => state.setQuery);
  const setSortMode = useLibraryStore((state) => state.setSortMode);
  const setLayout = useLibraryStore((state) => state.setLayout);
  const renameMedia = useLibraryStore((state) => state.renameMedia);
  const deleteMedia = useLibraryStore((state) => state.deleteMedia);
  const shareMedia = useLibraryStore((state) => state.shareMedia);
  const player = usePlayerStore();

  return (
    <GlassPanel style={{ borderRadius: 32, padding: 28, gap: 24 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
        <View>
          <Text style={{ color: colors.text, fontSize: 28, fontWeight: "800" }}>Library</Text>
          <Text style={{ color: colors.textMuted, marginTop: 6 }}>{visible.length} locally stored tracks</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <IconButton icon="view-module" active={layout === "grid"} onPress={() => setLayout("grid")} />
          <IconButton icon="view-list" active={layout === "list"} onPress={() => setLayout("list")} />
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        <View
          style={{
            flex: 1,
            minWidth: 240,
            borderRadius: radii.md,
            minHeight: 52,
            borderWidth: 1,
            borderColor: colors.outline,
            backgroundColor: "rgba(14,14,14,0.5)",
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 14
          }}
        >
          <MaterialIcons name="search" size={24} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search vaulted music"
            placeholderTextColor="rgba(185,202,203,0.45)"
            style={{ flex: 1, color: colors.text, paddingHorizontal: 10 }}
          />
        </View>
        {(["recent", "title", "artist", "duration"] as SortMode[]).map((mode) => (
          <Pressable
            key={mode}
            onPress={() => setSortMode(mode)}
            style={{
              borderRadius: radii.full,
              borderWidth: 1,
              borderColor: sortMode === mode ? colors.primary : colors.outline,
              paddingHorizontal: 16,
              justifyContent: "center",
              backgroundColor: sortMode === mode ? "rgba(0,219,233,0.12)" : "rgba(255,255,255,0.03)"
            }}
          >
            <Text style={{ color: sortMode === mode ? colors.primarySoft : colors.textMuted, fontWeight: "800", textTransform: "capitalize" }}>
              {mode}
            </Text>
          </Pressable>
        ))}
      </View>
      {visible.length === 0 ? (
        <GlassPanel style={{ borderRadius: radii.lg, padding: 24, alignItems: "center", gap: 8 }}>
          <MaterialIcons name="library-music" size={42} color={colors.textMuted} />
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18 }}>Your vault is empty</Text>
          <Text style={{ color: colors.textMuted, textAlign: "center" }}>Downloaded audio will appear here with rename, delete, share, and playback controls.</Text>
        </GlassPanel>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
          {visible.map((item) => (
            <GlassPanel
              key={item.id}
              style={{
                borderRadius: 24,
                padding: 14,
                gap: 12,
                width: layout === "grid" ? "31%" : "100%",
                minWidth: layout === "grid" ? 220 : undefined,
                flexDirection: layout === "grid" ? "column" : "row",
                alignItems: layout === "grid" ? "stretch" : "center"
              }}
            >
              <Pressable onPress={() => player.playMedia(item, visible)}>
                <Image
                  source={{ uri: item.thumbnail }}
                  style={{
                    width: layout === "grid" ? "100%" : 72,
                    aspectRatio: 1,
                    borderRadius: 14,
                    backgroundColor: colors.surfaceHigh
                  }}
                />
              </Pressable>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text selectable numberOfLines={1} style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>
                  {item.title}
                </Text>
                <Text selectable numberOfLines={1} style={{ color: colors.textMuted, marginTop: 4 }}>
                  {item.artist} • {formatDuration(item.durationMs)}
                </Text>
              </View>
              <View style={{ flexDirection: "row", gap: 14, justifyContent: layout === "grid" ? "space-between" : "flex-end" }}>
                <IconButton icon="drive-file-rename-outline" size={22} onPress={() => renameMedia(item.id, `${item.title} (Renamed)`)} />
                <IconButton icon="ios-share" size={22} onPress={() => shareMedia(item.id)} />
                <IconButton
                  icon="delete"
                  size={22}
                  onPress={() =>
                    Alert.alert("Delete media", `Remove ${item.title} from TubeVault?`, [
                      { text: "Cancel", style: "cancel" },
                      { text: "Delete", style: "destructive", onPress: () => void deleteMedia(item.id) }
                    ])
                  }
                />
              </View>
            </GlassPanel>
          ))}
        </View>
      )}
    </GlassPanel>
  );
};

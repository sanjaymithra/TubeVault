import { MaterialIcons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { IconButton } from "@/components/ui/IconButton";
import { NeonButton } from "@/components/ui/NeonButton";
import { colors, radii } from "@/constants/theme";
import { getVisibleLibrary, useLibraryStore } from "@/store/libraryStore";
import { usePlaylistStore } from "@/store/playlistStore";

export const PlaylistPanel = () => {
  const [name, setName] = useState("");
  const playlists = usePlaylistStore((state) => state.playlists);
  const createPlaylist = usePlaylistStore((state) => state.createPlaylist);
  const renamePlaylist = usePlaylistStore((state) => state.renamePlaylist);
  const deletePlaylist = usePlaylistStore((state) => state.deletePlaylist);
  const addSong = usePlaylistStore((state) => state.addSong);
  const removeSong = usePlaylistStore((state) => state.removeSong);
  const libraryItems = useLibraryStore((state) => state.items);
  const libraryQuery = useLibraryStore((state) => state.query);
  const librarySortMode = useLibraryStore((state) => state.sortMode);
  const library = useMemo(
    () => getVisibleLibrary(libraryItems, libraryQuery, librarySortMode),
    [libraryItems, libraryQuery, librarySortMode]
  );

  return (
    <GlassPanel style={{ borderRadius: 32, padding: 28, gap: 24 }}>
      <View>
        <Text style={{ color: colors.text, fontSize: 28, fontWeight: "800" }}>Vault Playlists</Text>
        <Text style={{ color: colors.textMuted, marginTop: 6 }}>Build queues for offline listening.</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
        <View
          style={{
            flex: 1,
            minWidth: 240,
            minHeight: 56,
            borderRadius: radii.md,
            borderWidth: 1,
            borderColor: colors.outline,
            backgroundColor: "rgba(14,14,14,0.5)",
            paddingHorizontal: 16,
            justifyContent: "center"
          }}
        >
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Playlist name"
            placeholderTextColor="rgba(185,202,203,0.45)"
            style={{ color: colors.text, fontSize: 16 }}
          />
        </View>
        <NeonButton
          icon="playlist-add"
          onPress={() => {
            createPlaylist(name);
            setName("");
          }}
        >
          Create Playlist
        </NeonButton>
      </View>
      {playlists.length === 0 ? (
        <GlassPanel style={{ borderRadius: radii.lg, padding: 24, alignItems: "center", gap: 8 }}>
          <MaterialIcons name="queue-music" size={42} color={colors.textMuted} />
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18 }}>No playlists yet</Text>
          <Text style={{ color: colors.textMuted, textAlign: "center" }}>Create one, then add vaulted songs from the controls below.</Text>
        </GlassPanel>
      ) : (
        <View style={{ gap: 16 }}>
          {playlists.map((playlist) => (
            <GlassPanel key={playlist.id} style={{ borderRadius: 24, padding: 18, gap: 16 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
                <View style={{ flex: 1 }}>
                  <Text selectable style={{ color: colors.text, fontWeight: "800", fontSize: 18 }}>
                    {playlist.name}
                  </Text>
                  <Text style={{ color: colors.textMuted, marginTop: 4 }}>{playlist.mediaIds.length} songs</Text>
                </View>
                <IconButton icon="drive-file-rename-outline" size={22} onPress={() => renamePlaylist(playlist.id, `${playlist.name} Mix`)} />
                <IconButton icon="delete" size={22} onPress={() => deletePlaylist(playlist.id)} />
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {library.map((song) => {
                  const included = playlist.mediaIds.includes(song.id);
                  return (
                    <Pressable
                      key={song.id}
                      onPress={() => (included ? removeSong(playlist.id, song.id) : addSong(playlist.id, song.id))}
                      style={{
                        borderRadius: radii.full,
                        borderWidth: 1,
                        borderColor: included ? colors.primary : colors.outline,
                        paddingVertical: 8,
                        paddingHorizontal: 12,
                        backgroundColor: included ? "rgba(0,219,233,0.12)" : "rgba(255,255,255,0.03)"
                      }}
                    >
                      <Text numberOfLines={1} style={{ color: included ? colors.primarySoft : colors.textMuted, fontWeight: "800" }}>
                        {included ? "Remove " : "Add "}
                        {song.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </GlassPanel>
          ))}
        </View>
      )}
    </GlassPanel>
  );
};

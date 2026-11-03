import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { IconButton } from "@/components/ui/IconButton";
import { NeonButton } from "@/components/ui/NeonButton";
import { colors, radii } from "@/constants/theme";
import { LibraryPanel } from "@/features/library/LibraryPanel";
import { PlaylistPanel } from "@/features/playlists/PlaylistPanel";
import { useHomeImport } from "@/hooks/useHomeImport";
import { cancelDownload, retryDownload } from "@/services/downloadManager";
import { useDownloadStore } from "@/store/downloadStore";
import { getVisibleLibrary, useLibraryStore } from "@/store/libraryStore";
import { type PlayerState, usePlayerStore } from "@/store/playerStore";
import type { MediaItem } from "@/types/media";
import { formatDuration } from "@/utils/time";

type ActiveView = "home" | "library" | "search" | "vault";

const demoArtwork = [
  "https://lh3.googleusercontent.com/aida-public/AB6AXuCi25y5Pkzv4iehY3tpcg88dkRsE9NgTN_uOHD_Xv1KU0MghX6MKpFORqwYYjU5sLAeLp7q2iPf8l2PraxwiKb0kSDLGgJ07gpQg-YkF0zQBcJ21mLDzZW8Fd2yQL-5GcUPtvreJM7yuynGlbE_fQGTNYlhXqZQsdcJk1klb6Qzfxr0aemQGrPB0Ijw_yT1Sbrr6ban1LZPPpjnb-OWJ_5XcExtJ0ReWIEftxksvnB_vR-goEeiWdxndbiPn7qsaZ9IQpi3Ijt3_vsS",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuCXohLStGv2_P7s_cRqh3nlKkgWZ0Kxnswumtkn3KACQrnITh8XmIyzJpdIe7iI55t4SVP51LQZRnDTJ3CdCpZ2QNKKT-bPfQACimEXvXMrkyCWi17CXMCwc44zgjCZHPtpNCs-ne3mzTnaofByw9p5kvN4b2UZY5c_wo-yDXlrbtJ9QnksCHfCozU1CbN_P7eZnRO898zsvRniiBpl1P6IaHiWoikm7mB9wdXsR3v9IS2SNsCe7XviC5wxg74GyUDLtLziWqFoqorn",
  "https://lh3.googleusercontent.com/aida-public/AB6AXuBSkV3qA7G00Mhp6fwlO0FLaiToAWclDUo3CmYktFeZ_D67Xt5dstf-ZFB-qur_PoOmL44Cxc0vhIiELUxRzkkwu34-__HBIiiV5DH4HXhm9D4MZ9a42et4mHKTavSluWaOfp44LKXEPMf87KDCAIKAJafQrn60GBVmOktm7DVi83OoIGVjMEZu5QFk9wcJZJHc-97BERzWCSBu4qVFHDVQTll3eX4RGRGDZ4F0U-gl2GlHFtgx8rULXRLNQqfHZAf1rauwpJM4kcN9"
];

export const HomeScreen = () => {
  const { width } = useWindowDimensions();
  const compact = width < 820;
  const [activeView, setActiveView] = useState<ActiveView>("home");
  const importer = useHomeImport();
  const libraryItems = useLibraryStore((state) => state.items);
  const libraryQuery = useLibraryStore((state) => state.query);
  const librarySortMode = useLibraryStore((state) => state.sortMode);
  const player = usePlayerStore();
  const library = useMemo(
    () => getVisibleLibrary(libraryItems, libraryQuery, librarySortMode),
    [libraryItems, libraryQuery, librarySortMode]
  );
  const current = library.find((item) => item.id === player.currentId) ?? library[0];
  const columns = compact ? 1 : width > 1180 ? 4 : 2;
  const storagePercent = Math.min(100, Math.max(0, Math.round((library.length / 200) * 100)));

  const recent = useMemo(() => library.slice(0, 4), [library]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <View style={{ flex: 1, flexDirection: compact ? "column" : "row", paddingBottom: 96 }}>
        {!compact ? <Sidebar activeView={activeView} setActiveView={setActiveView} storagePercent={storagePercent} /> : null}
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingTop: compact ? 20 : 92,
            paddingHorizontal: compact ? 20 : 32,
            paddingBottom: 32,
            gap: 32,
            maxWidth: compact ? undefined : 1280,
            alignSelf: "center",
            width: "100%"
          }}
        >
          {compact ? <MobileNav activeView={activeView} setActiveView={setActiveView} /> : <TopBar />}
          {activeView === "home" ? (
            <>
              <ImportPanel importer={importer} />
              <DownloadQueue />
              <RecentVaulted recent={recent} columns={columns} fallbackArtwork={demoArtwork} />
              <StatsGrid libraryCount={library.length} storagePercent={storagePercent} />
            </>
          ) : activeView === "library" || activeView === "search" ? (
            <LibraryPanel />
          ) : (
            <PlaylistPanel />
          )}
        </ScrollView>
      </View>
      <PlayerBar current={current} queue={library} player={player} />
    </View>
  );
};

const Sidebar = ({
  activeView,
  setActiveView,
  storagePercent
}: {
  activeView: ActiveView;
  setActiveView: (view: ActiveView) => void;
  storagePercent: number;
}) => (
  <View
    style={{
      width: 256,
      backgroundColor: "rgba(19,19,19,0.86)",
      borderRightWidth: 1,
      borderColor: colors.outline,
      padding: 24,
      gap: 16
    }}
  >
    <View style={{ marginBottom: 32 }}>
      <Text style={{ color: colors.primarySoft, fontWeight: "800", fontSize: 20 }}>Midnight Pulse</Text>
      <Text style={{ color: colors.textMuted, opacity: 0.6, fontSize: 14 }}>Premium Account</Text>
    </View>
    {[
      ["home", "home", "Home"],
      ["library", "library-music", "Library"],
      ["search", "search", "Search"],
      ["vault", "lock", "Vault"]
    ].map(([view, icon, label]) => (
      <Pressable
        key={view}
        onPress={() => setActiveView(view as ActiveView)}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 16,
          padding: 16,
          borderRadius: 12,
          backgroundColor: activeView === view ? "rgba(255,255,255,0.05)" : "transparent",
          borderRightWidth: activeView === view ? 2 : 0,
          borderRightColor: colors.primary,
          transform: [{ scale: pressed ? 0.95 : 1 }]
        })}
      >
        <MaterialIcons name={icon as "home"} size={24} color={activeView === view ? colors.primarySoft : colors.textMuted} />
        <Text style={{ color: activeView === view ? colors.primarySoft : colors.textMuted, fontWeight: "700", fontSize: 16 }}>
          {label}
        </Text>
      </Pressable>
    ))}
    <GlassPanel style={{ marginTop: "auto", borderRadius: radii.lg, padding: 16, gap: 8 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 }}>VAULT STORAGE</Text>
        <Text style={{ color: colors.primarySoft, fontSize: 12, fontWeight: "800" }}>{storagePercent}%</Text>
      </View>
      <View style={{ height: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
        <View style={{ width: `${storagePercent}%`, height: "100%", backgroundColor: colors.primary }} />
      </View>
      <Text style={{ color: colors.textMuted, opacity: 0.7, fontSize: 10, textAlign: "center" }}>Local media vault</Text>
    </GlassPanel>
  </View>
);

const MobileNav = ({ activeView, setActiveView }: { activeView: ActiveView; setActiveView: (view: ActiveView) => void }) => (
  <GlassPanel style={{ borderRadius: radii.full, padding: 8, flexDirection: "row", justifyContent: "space-between" }}>
    {(["home", "library", "search", "vault"] as ActiveView[]).map((view) => (
      <Pressable
        key={view}
        onPress={() => setActiveView(view)}
        style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: radii.full, backgroundColor: activeView === view ? "rgba(255,255,255,0.08)" : "transparent" }}
      >
        <Text style={{ color: activeView === view ? colors.primarySoft : colors.textMuted, fontWeight: "800", textTransform: "capitalize" }}>
          {view}
        </Text>
      </Pressable>
    ))}
  </GlassPanel>
);

const TopBar = () => (
  <View style={{ position: "absolute", top: 20, right: 32, flexDirection: "row", alignItems: "center", gap: 24 }}>
    <IconButton icon="notifications" onPress={() => undefined} />
    <IconButton icon="settings" onPress={() => undefined} />
    <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)", overflow: "hidden", backgroundColor: colors.surfaceHigh }} />
  </View>
);

const ImportPanel = ({ importer }: { importer: ReturnType<typeof useHomeImport> }) => (
  <GlassPanel style={{ borderRadius: 32, padding: 32, gap: 24 }}>
    <View style={{ gap: 12 }}>
      <Text style={{ color: colors.text, fontSize: 28, lineHeight: 34, fontWeight: "800" }}>Import to Vault</Text>
      <Text style={{ color: colors.textMuted, maxWidth: 620, fontSize: 16, lineHeight: 24 }}>
        Enter a YouTube link below to securely download and encrypt media directly into your high-fidelity private vault.
      </Text>
    </View>
    <View style={{ flexDirection: "row", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
      <View
        style={{
          flex: 1,
          minWidth: 260,
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: "rgba(14,14,14,0.5)",
          borderWidth: 1,
          borderColor: colors.outline,
          borderRadius: radii.md,
          paddingLeft: 16,
          minHeight: 56
        }}
      >
        <MaterialIcons name="link" size={24} color={colors.textMuted} />
        <TextInput
          value={importer.url}
          onChangeText={importer.setUrl}
          onBlur={importer.fetchMetadata}
          placeholder="https://www.youtube.com/watch?v=..."
          placeholderTextColor="rgba(185,202,203,0.4)"
          autoCapitalize="none"
          autoCorrect={false}
          style={{ flex: 1, color: colors.text, paddingHorizontal: 12, fontSize: 16 }}
        />
        <Pressable onPress={importer.paste} style={{ padding: 14 }}>
          <Text style={{ color: colors.primarySoft, fontWeight: "800" }}>Paste</Text>
        </Pressable>
      </View>
      <NeonButton icon="file-download" loading={importer.loading} onPress={importer.download}>
        Download to Vault
      </NeonButton>
    </View>
    {importer.error ? <Text selectable style={{ color: colors.danger }}>{importer.error}</Text> : null}
    {importer.metadata ? (
      <GlassPanel style={{ borderRadius: radii.lg, padding: 12, flexDirection: "row", gap: 14, alignItems: "center" }}>
        <Image source={{ uri: importer.metadata.thumbnail }} style={{ width: 72, height: 72, borderRadius: 12, backgroundColor: colors.surfaceHigh }} />
        <View style={{ flex: 1 }}>
          <Text selectable numberOfLines={1} style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>
            {importer.metadata.title}
          </Text>
          <Text selectable numberOfLines={1} style={{ color: colors.textMuted, marginTop: 4 }}>
            {importer.metadata.artist} • {formatDuration(importer.metadata.durationMs)}
          </Text>
        </View>
      </GlassPanel>
    ) : null}
  </GlassPanel>
);

const DownloadQueue = () => {
  const jobs = useDownloadStore((state) => state.jobs);
  const visibleJobs = jobs.filter(
    (job) =>
      job.status !== "completed" &&
      !job.error?.includes("web preview cannot write") &&
      !job.error?.includes("expo-file-system.makeDirectoryAsync")
  );
  if (visibleJobs.length === 0) return null;
  return (
    <GlassPanel style={{ borderRadius: 32, padding: 24, gap: 16 }}>
      <Text style={{ color: colors.text, fontSize: 20, fontWeight: "800" }}>Download Queue</Text>
      {visibleJobs.slice(0, 4).map((job) => (
        <View key={job.id} style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: colors.text }}>
              {job.metadata?.title ?? job.url}
            </Text>
            <Text style={{ color: job.status === "failed" ? colors.danger : colors.textMuted, fontSize: 12, fontWeight: "800", textTransform: "uppercase" }}>
              {job.status}
            </Text>
            {job.status === "failed" ? <IconButton icon="replay" size={22} onPress={() => retryDownload(job.id)} /> : null}
            {job.status === "downloading" || job.status === "queued" ? <IconButton icon="close" size={22} onPress={() => cancelDownload(job.id)} /> : null}
          </View>
          <View style={{ height: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
            <View style={{ height: "100%", width: `${Math.round(job.progress * 100)}%`, backgroundColor: colors.primary }} />
          </View>
          {job.error ? <Text selectable style={{ color: colors.danger, fontSize: 12 }}>{job.error}</Text> : null}
        </View>
      ))}
    </GlassPanel>
  );
};

const RecentVaulted = ({
  recent,
  columns,
  fallbackArtwork
}: {
  recent: MediaItem[];
  columns: number;
  fallbackArtwork: string[];
}) => {
  const player = usePlayerStore();
  const hasItems = recent.length > 0;
  const display = hasItems
    ? recent
    : fallbackArtwork.map((thumbnail, index) => ({
        id: `empty-${index}`,
        title: ["Midnight Pulse", "Cyber Drift", "Neon Lotus"][index] ?? "Crystal Logic",
        artist: "Awaiting download",
        thumbnail,
        durationMs: null,
        localFilePath: "",
        sourceUrl: "",
        downloadDate: ""
      }));
  return (
    <View style={{ gap: 24 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ color: colors.text, fontSize: 20, fontWeight: "800" }}>Recently Vaulted</Text>
        <Text style={{ color: colors.primarySoft, fontWeight: "700" }}>View All →</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 24 }}>
        {display.map((item) => (
          <Pressable
            key={item.id}
            disabled={!hasItems}
            onPress={() => player.playMedia(item, recent)}
            style={{ width: columns === 1 ? "100%" : columns === 2 ? "47%" : "23%" }}
          >
            <GlassPanel style={{ borderRadius: 24, padding: 16, gap: 12 }}>
              <Image source={{ uri: item.thumbnail }} style={{ width: "100%", aspectRatio: 1, borderRadius: 16, backgroundColor: colors.surfaceHigh }} />
              <Text numberOfLines={1} style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>
                {item.title}
              </Text>
              <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 14 }}>
                {item.artist} • {formatDuration(item.durationMs)}
              </Text>
            </GlassPanel>
          </Pressable>
        ))}
      </View>
    </View>
  );
};

const StatsGrid = ({ libraryCount, storagePercent }: { libraryCount: number; storagePercent: number }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 24 }}>
    {[
      ["security", colors.primary, "Security Status", "Encrypted"],
      ["speed", colors.secondary, "Vaulted Tracks", String(libraryCount)],
      ["cloud-sync", colors.tertiary, "Local Index", `${storagePercent}%`]
    ].map(([icon, color, label, value]) => (
      <GlassPanel key={label} style={{ borderRadius: 32, padding: 24, minHeight: 160, flex: 1, minWidth: 220, justifyContent: "space-between" }}>
        <MaterialIcons name={icon as "security"} size={32} color={color} />
        <View>
          <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 }}>{label}</Text>
          <Text selectable style={{ color: colors.text, fontWeight: "800", fontSize: 22, marginTop: 4 }}>
            {value}
          </Text>
        </View>
      </GlassPanel>
    ))}
  </View>
);

const PlayerBar = ({
  current,
  queue,
  player
}: {
  current: MediaItem | undefined;
  queue: MediaItem[];
  player: PlayerState;
}) => {
  const positionLabel = formatDuration(player.positionMs);
  const durationLabel = formatDuration(player.durationMs || current?.durationMs || null);
  return (
    <View
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height: 96,
        backgroundColor: "rgba(32,31,31,0.76)",
        borderTopWidth: 1,
        borderColor: colors.outline,
        paddingHorizontal: 32,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 24
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16, flex: 1 }}>
        <Image source={{ uri: current?.thumbnail }} style={{ width: 56, height: 56, borderRadius: 10, backgroundColor: colors.surfaceHigh }} />
        <View style={{ minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: colors.text, fontWeight: "800" }}>
            {current?.title ?? "No track selected"}
          </Text>
          <Text numberOfLines={1} style={{ color: colors.textMuted, marginTop: 4 }}>
            {current?.artist ?? "Download audio to begin"}
          </Text>
        </View>
      </View>
      <View style={{ flex: 2, alignItems: "center", gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 28 }}>
          <IconButton icon="shuffle" active={player.shuffle} onPress={player.toggleShuffle} />
          <IconButton icon="skip-previous" onPress={player.previous} />
          <IconButton icon={player.isPlaying ? "pause-circle-filled" : "play-circle-filled"} size={48} active onPress={async () => (current && !player.sound ? player.playMedia(current, queue) : player.togglePlay())} />
          <IconButton icon="skip-next" onPress={player.next} />
          <IconButton icon="repeat" active={player.repeat !== "off"} onPress={player.cycleRepeat} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, width: "100%", maxWidth: 580 }}>
          <Text style={{ color: colors.textMuted, fontSize: 10, fontVariant: ["tabular-nums"] }}>{positionLabel}</Text>
          <Pressable
            onPress={(event) => {
              const width = event.nativeEvent.target ? 1 : 1;
              void player.seekTo((player.durationMs || 0) * width);
            }}
            style={{ flex: 1, height: 4, backgroundColor: "rgba(255,255,255,0.1)", borderRadius: 999, overflow: "hidden" }}
          >
            <View style={{ width: `${player.durationMs ? (player.positionMs / player.durationMs) * 100 : 0}%`, height: "100%", backgroundColor: colors.primary }} />
          </Pressable>
          <Text style={{ color: colors.textMuted, fontSize: 10, fontVariant: ["tabular-nums"] }}>{durationLabel}</Text>
        </View>
      </View>
      <View style={{ flex: 1, alignItems: "flex-end", flexDirection: "row", justifyContent: "flex-end", gap: 12 }}>
        <MaterialIcons name="volume-up" size={24} color={colors.textMuted} />
        <View style={{ width: 96, height: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
          <View style={{ width: "66%", height: "100%", backgroundColor: colors.textMuted }} />
        </View>
        <IconButton icon="fullscreen" onPress={() => undefined} />
      </View>
    </View>
  );
};

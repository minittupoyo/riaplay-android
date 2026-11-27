<script setup lang="ts">
import { computed, markRaw, onBeforeUnmount, onMounted, provide, reactive, ref, watch, type Component } from "vue";
import {
  IconDisc, IconDownload, IconHeart, IconMicrophone2, IconPlaylist, IconPlugConnected, IconRefresh, IconSearch, IconSettings, IconChevronDown,
} from "@tabler/icons-vue";
import type { SubsonicClient } from "../api";
import { libKey, type LibCtx } from "../ctx";
import { loadFavorites } from "../favorites";
import { backAll, backLayer, pushLayer, useLayer } from "../nav";
import { libraryVersion, reloadLibrary } from "../store";
import { settings } from "../settings";
import { activeId, servers } from "../servers";
import { downloadsSupported } from "../downloads";
import AlbumsPage from "./AlbumsPage.vue";
import ArtistsPage from "./ArtistsPage.vue";
import PlaylistsPage from "./PlaylistsPage.vue";
import FavoritesPage from "./FavoritesPage.vue";
import SearchPage from "./SearchPage.vue";
import AlbumDetail from "./AlbumDetail.vue";
import ArtistDetail from "./ArtistDetail.vue";
import PlaylistDetail from "./PlaylistDetail.vue";
import DownloadsPage from "./DownloadsPage.vue";
import SettingsPage from "./SettingsPage.vue";
import MiniPlayer from "./MiniPlayer.vue";
import NowPlaying from "./NowPlaying.vue";
import ServerSheet from "./ServerSheet.vue";
import CreatePlaylistDialog from "./CreatePlaylistDialog.vue";

type Tab = "albums" | "artists" | "playlists" | "favorites" | "search";
type View = { t: "album" | "artist" | "playlist" | "downloads" | "settings"; id: string; key: number };

/** offline: サーバーに繋がらないまま、ダウンロード済みの曲だけを使う。reconnect で接続をやり直す */
const props = defineProps<{ client: SubsonicClient; offline?: boolean }>();
const emit = defineEmits<{ reconnect: [] }>();

const tab = ref<Tab>("albums");
const visited = reactive(new Set<Tab>(["albums"])); // 開いたことのあるタブだけ作る（開くまで取得しない）
const stack = ref<View[]>(props.offline ? [{ t: "downloads", id: "", key: 0 }] : []);
let seq = 1;

const push = (t: View["t"], id = "") => {
  stack.value = [...stack.value, { t, id, key: seq++ }];
  pushLayer(() => { stack.value = stack.value.slice(0, -1); });
};
const switchTab = (t: Tab) => {
  if (stack.value.length > (props.offline ? 1 : 0)) backAll();
  tab.value = t;
  visited.add(t);
};

const ctx: LibCtx = reactive({
  client: markRaw(props.client),
  offline: !!props.offline,
  openAlbum: (id: string) => push("album", id),
  openArtist: (id: string) => push("artist", id),
  openPlaylist: (id: string) => push("playlist", id),
  back: () => backLayer(),
  /** 戻り先のない最初の階層（オフラインのダウンロード画面） */
  get isRoot() { return !!props.offline && stack.value.length <= 1; },
}) as LibCtx;
provide(libKey, ctx);

const views: Record<View["t"], Component> = { album: AlbumDetail, artist: ArtistDetail, playlist: PlaylistDetail, downloads: DownloadsPage, settings: SettingsPage };

// ---- お気に入り・自動更新 ----
onMounted(() => { if (!props.offline) loadFavorites(props.client).catch(() => {}); });
watch(libraryVersion, () => { if (!props.offline) loadFavorites(props.client).catch(() => {}); });
let timer = 0;
watch(
  () => settings.libraryRefreshMinutes,
  (m) => {
    clearInterval(timer);
    if (m > 0 && !props.offline) timer = window.setInterval(reloadLibrary, m * 60_000);
  },
  { immediate: true },
);
onBeforeUnmount(() => clearInterval(timer));

// 再読み込みボタンを回す（0.8 秒だけ）
const spinning = ref(false);
const reload = () => {
  reloadLibrary();
  spinning.value = true;
  setTimeout(() => (spinning.value = false), 800);
};

const serverSheet = ref(false);
useLayer(serverSheet);
const serverName = computed(() => servers.value.find((s) => s.id === activeId.value)?.name ?? "");

const tabs: { id: Tab; label: string; icon: Component }[] = [
  { id: "albums", label: "アルバム", icon: IconDisc },
  { id: "artists", label: "アーティスト", icon: IconMicrophone2 },
  { id: "playlists", label: "プレイリスト", icon: IconPlaylist },
  { id: "favorites", label: "お気に入り", icon: IconHeart },
  { id: "search", label: "検索", icon: IconSearch },
];
const iconBtn = "p-2.5 rounded-full text-white/70 active:bg-white/10";
</script>

<template>
  <div class="h-full flex flex-col">
    <div class="relative flex-1 min-h-0 overflow-hidden">
      <!-- 最初の階層: ヘッダー + タブごとのページ -->
      <div class="absolute inset-0 flex flex-col">
        <header class="shrink-0 flex items-center gap-1 px-3 pt-safe">
          <button class="flex min-w-0 items-center gap-1 rounded-full py-2.5 pl-2 pr-3 active:bg-white/10" @click="serverSheet = true">
            <span class="truncate text-[15px] font-semibold">{{ serverName }}</span>
            <IconChevronDown :size="16" class="shrink-0 text-white/50" />
          </button>
          <span class="flex-1" />
          <button v-if="offline" class="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-sm text-white/80" @click="emit('reconnect')"><IconPlugConnected :size="16" class="text-accent" />再接続</button>
          <button v-else :class="iconBtn" aria-label="ライブラリを再読み込み" @click="reload"><IconRefresh :size="21" :class="spinning ? 'animate-spin' : ''" /></button>
          <button v-if="downloadsSupported && !offline" :class="iconBtn" aria-label="ダウンロード" @click="push('downloads')"><IconDownload :size="21" /></button>
          <button :class="iconBtn" aria-label="設定" @click="push('settings')"><IconSettings :size="21" /></button>
        </header>

        <div v-if="!offline" class="relative flex-1 min-h-0">
          <div v-if="visited.has('albums')" v-show="tab === 'albums'" class="absolute inset-0 overflow-y-auto overscroll-contain"><AlbumsPage /></div>
          <div v-if="visited.has('artists')" v-show="tab === 'artists'" class="absolute inset-0 overflow-y-auto overscroll-contain"><ArtistsPage /></div>
          <div v-if="visited.has('playlists')" v-show="tab === 'playlists'" class="absolute inset-0 overflow-y-auto overscroll-contain"><PlaylistsPage /></div>
          <div v-if="visited.has('favorites')" v-show="tab === 'favorites'" class="absolute inset-0 overflow-y-auto overscroll-contain"><FavoritesPage /></div>
          <div v-if="visited.has('search')" v-show="tab === 'search'" class="absolute inset-0 overflow-y-auto overscroll-contain"><SearchPage /></div>
        </div>
      </div>

      <!-- 詳細ページ・設定など: 重ねて表示し、戻る操作で 1 つずつ閉じる -->
      <TransitionGroup name="slide">
        <component :is="views[v.t]" v-for="v in stack" :key="v.key" :id="v.id" />
      </TransitionGroup>
    </div>

    <MiniPlayer :client="client" />

    <nav v-if="!offline" class="shrink-0 flex border-t border-white/10 bg-neutral-900/95 pb-safe">
      <button v-for="t in tabs" :key="t.id" class="flex flex-1 flex-col items-center gap-0.5 pb-2 pt-2 active:bg-white/5" :class="tab === t.id ? 'text-accent' : 'text-white/45'" @click="switchTab(t.id)">
        <component :is="t.icon" :size="23" />
        <span class="text-[10px] font-medium">{{ t.label }}</span>
      </button>
    </nav>
    <div v-else class="shrink-0 pb-safe" />

    <NowPlaying :client="client" />
    <ServerSheet :open="serverSheet" @close="serverSheet = false" />
    <CreatePlaylistDialog :client="client" @created="(p) => p && push('playlist', p.id)" />
  </div>
</template>

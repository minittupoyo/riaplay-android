<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { IconAlertCircle, IconDownload, IconLoader2, IconPencil, IconPlus, IconRefresh, IconTrash } from "@tabler/icons-vue";
import { NetworkError, SubsonicClient } from "./api";
import Login from "./components/Login.vue";
import Library from "./components/Library.vue";
import ServerDialog from "./components/ServerDialog.vue";
import SongMenuSheet from "./components/SongMenuSheet.vue";
import Toaster from "./components/Toaster.vue";
import { activeId, addServer, getPassword, hostOf, removeServer, servers, serverDialog, setActive, type Server, type ServerInput } from "./servers";
import { clearQueue } from "./player";
import { clearFavorites } from "./favorites";
import { downloadsReady, hasDownloads } from "./downloads";
import { toast } from "./toast";

type Status = "idle" | "connecting" | "ready" | "error" | "offline";

const active = computed<Server | null>(() => servers.value.find((s) => s.id === activeId.value) ?? null);
const client = shallowRef<SubsonicClient | null>(null);
const status = ref<Status>("idle");
const error = ref("");
let token = 0; // 古い接続の結果を捨てるための世代番号

/** サーバーへ接続する。切り替え時は、前のサーバーの再生・お気に入りを破棄する */
const connect = async (s: Server | null) => {
  const my = ++token;
  clearQueue();
  clearFavorites();
  client.value = null;
  if (!s) { status.value = "idle"; return; }
  status.value = "connecting";
  error.value = "";
  try {
    const password = await getPassword(s.id);
    if (my !== token) return;
    if (password === null) throw new Error("パスワードが保存されていません。「編集」からパスワードを入力してください。");
    const c = new SubsonicClient({ ...s, password });
    await c.ping();
    if (my !== token) return;
    client.value = c;
    status.value = "ready";
  } catch (e) {
    if (my !== token) return;
    // サーバーに届かない場合は、ダウンロード済みの曲があればそのままオフラインで使う
    if (e instanceof NetworkError) {
      await downloadsReady;
      if (my !== token) return;
      if (hasDownloads(s.id)) {
        goOffline(s);
        toast("サーバーに接続できないため、オフラインで開きました", "info", 4000);
        return;
      }
    }
    error.value = e instanceof Error ? e.message : String(e);
    status.value = "error";
  }
};
// 登録済みなら起動時に自動で接続する。アクティブなサーバーが変わる/編集されたら再接続
watch(active, (s) => { void connect(s); }, { immediate: true });

/** 接続できないとき、ダウンロード済みの曲だけを使う（通信はしない） */
const goOffline = (s: Server) => {
  clearQueue();
  client.value = new SubsonicClient({ ...s, password: "" });
  status.value = "offline";
};

/** 初回: サーバーが 1 つもないときの接続画面 */
const firstRun = async (v: ServerInput) => {
  setActive((await addServer(v)).id);
};

const others = computed(() => servers.value.filter((s) => s.id !== active.value?.id));
const btn = "flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium";
</script>

<template>
  <Login v-if="servers.length === 0" :on-submit="firstRun" />
  <template v-else>
    <Library v-if="status === 'ready' && client" :key="active?.id + ':ready'" :client="client" />
    <Library v-else-if="status === 'offline' && client" :key="active?.id + ':offline'" :client="client" offline @reconnect="connect(active)" />
    <main v-else-if="status === 'error'" class="h-full overflow-y-auto flex items-center justify-center p-6 pt-safe pb-safe select-text">
      <div class="w-full max-w-sm">
        <div class="flex items-center gap-3 mb-2">
          <IconAlertCircle :size="28" class="text-accent shrink-0" />
          <h1 class="text-xl font-bold">接続できませんでした</h1>
        </div>
        <p v-if="active" class="text-sm text-white/50 mb-1">{{ active.name }}（{{ active.username }}@{{ hostOf(active.url) }}）</p>
        <p class="text-sm text-accent mb-6 break-words">{{ error }}</p>
        <div class="flex flex-wrap gap-3">
          <button :class="btn" class="bg-accent" @click="connect(active)"><IconRefresh :size="16" />再試行</button>
          <button v-if="active && hasDownloads(active.id)" :class="btn" class="bg-white/10" @click="goOffline(active)"><IconDownload :size="16" />ダウンロードした曲を使う</button>
          <button v-if="active" :class="btn" class="bg-white/10" @click="serverDialog = { mode: 'edit', id: active.id }"><IconPencil :size="16" />編集</button>
          <button v-if="active" :class="btn" class="bg-white/10 text-white/70" @click="removeServer(active.id)"><IconTrash :size="16" />削除</button>
        </div>
        <div v-if="others.length" class="mt-8">
          <p class="text-xs font-semibold text-white/40 mb-2">別のサーバーに切り替え</p>
          <button v-for="s in others" :key="s.id" class="flex items-center w-full rounded-lg px-3 py-3 text-left text-sm active:bg-white/10" @click="setActive(s.id)">
            <span class="min-w-0"><span class="block truncate">{{ s.name }}</span><span class="block truncate text-[11px] text-white/40">{{ s.username }}@{{ hostOf(s.url) }}</span></span>
          </button>
        </div>
        <button class="mt-3 flex items-center gap-2 rounded-lg px-3 py-3 text-sm text-accent active:bg-white/10" @click="serverDialog = { mode: 'add' }"><IconPlus :size="16" />サーバーを追加…</button>
      </div>
    </main>
    <main v-else class="h-full flex flex-col items-center justify-center gap-3 text-white/50">
      <IconLoader2 :size="28" class="animate-spin text-accent" />
      <p class="text-sm">{{ active?.name }} に接続中…</p>
    </main>
  </template>
  <ServerDialog />
  <SongMenuSheet />
  <Toaster />
</template>

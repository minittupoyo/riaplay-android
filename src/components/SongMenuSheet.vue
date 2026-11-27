<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { IconDownload, IconListDetails, IconPlayerPlayFilled, IconPlayerTrackNext, IconPlaylistAdd, IconPlus, IconTrash, IconChevronLeft } from "@tabler/icons-vue";
import type { Playlist, Song } from "../api";
import { enqueue, playNext, playQueue } from "../player";
import { bumpPlaylists, createDialog, songMenu } from "../store";
import { downloadsSupported, enqueueDownloads } from "../downloads";
import { toast } from "../toast";
import { useLayer } from "../nav";

const open = computed({ get: () => songMenu.value !== null, set: (v) => { if (!v) songMenu.value = null; } });
useLayer(open);

const sub = ref(false);
const playlists = ref<Playlist[]>([]);
const busy = ref(false);
watch(songMenu, async (m) => {
  sub.value = false;
  playlists.value = [];
  if (m) playlists.value = await m.client.getPlaylists().catch(() => []);
});

const close = () => { songMenu.value = null; };
/** 曲を解決してから処理し、終わったら閉じる */
const act = async (fn: (songs: Song[]) => void | Promise<void>) => {
  const m = songMenu.value;
  if (!m || busy.value) return;
  busy.value = true;
  try {
    await fn(await m.songs());
  } catch (e) {
    toast(`失敗しました: ${e instanceof Error ? e.message : String(e)}`, "error");
  } finally {
    busy.value = false;
    close();
  }
};

const play = () => act((s) => { if (s.length) playQueue(songMenu.value!.client, s, 0); });
const playNextAct = () => act((s) => { playNext(songMenu.value!.client, s); toast("次に再生します"); });
const enqueueAct = () => act((s) => { enqueue(songMenu.value!.client, s); toast("キューに追加しました"); });
const download = () => act((s) => {
  const r = enqueueDownloads(songMenu.value!.client, s);
  toast(r.added ? `${r.added} 曲をダウンロードします` : "すでにダウンロード済みです");
});
const addTo = (p: Playlist) => act(async (s) => {
  await songMenu.value!.client.updatePlaylist(p.id, { add: s.map((x) => x.id) });
  bumpPlaylists();
  toast(`「${p.name}」に追加しました`);
});
const addToNew = () => {
  const m = songMenu.value!;
  createDialog.value = { songs: m.songs };
  close();
};
const remove = () => { const r = songMenu.value?.onRemove; close(); r?.run(); };

const item = "flex items-center gap-3.5 w-full px-5 py-3.5 text-left text-[15px] active:bg-white/10";
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[60] bg-black/55" @click="close" />
    </Transition>
    <Transition name="sheet">
      <div v-if="open && songMenu" class="fixed inset-x-0 bottom-0 z-[61] max-h-[75dvh] flex flex-col rounded-t-2xl bg-neutral-800 border-t border-white/10 shadow-2xl pb-safe">
        <div class="mx-auto mt-2 mb-1 h-1 w-9 rounded-full bg-white/20 shrink-0" />
        <p v-if="songMenu.title" class="px-5 pt-2 pb-1 text-xs text-white/40 truncate">{{ songMenu.title }}</p>
        <div v-if="!sub" class="overflow-y-auto py-1">
          <button :class="item" @click="play"><IconPlayerPlayFilled :size="20" class="text-accent" />再生</button>
          <button :class="item" @click="playNextAct"><IconPlayerTrackNext :size="20" class="text-accent" />次に再生</button>
          <button :class="item" @click="enqueueAct"><IconListDetails :size="20" class="text-accent" />キューに追加</button>
          <button :class="item" @click="sub = true"><IconPlaylistAdd :size="20" class="text-accent" />プレイリストに追加…</button>
          <button v-if="downloadsSupported" :class="item" @click="download"><IconDownload :size="20" class="text-accent" />ダウンロード</button>
          <button v-if="songMenu.onRemove" :class="item" @click="remove"><IconTrash :size="20" class="text-accent" />{{ songMenu.onRemove.label }}</button>
        </div>
        <div v-else class="overflow-y-auto py-1">
          <button :class="item" class="text-white/60" @click="sub = false"><IconChevronLeft :size="20" />戻る</button>
          <button :class="item" @click="addToNew"><IconPlus :size="20" class="text-accent" />新規プレイリスト…</button>
          <button v-for="p in playlists" :key="p.id" :class="item" @click="addTo(p)"><IconPlaylistAdd :size="20" class="text-white/40" /><span class="truncate">{{ p.name }}</span></button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

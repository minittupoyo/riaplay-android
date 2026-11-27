<script setup lang="ts">
import { inject, nextTick, ref } from "vue";
import { IconArrowsShuffle, IconLoader2, IconPencil, IconPlayerPlayFilled, IconPlaylist, IconTrash } from "@tabler/icons-vue";
import { libKey } from "../ctx";
import { bumpPlaylists, playlistVersion } from "../store";
import { useResource } from "../resource";
import { playQueue, shuffle, toggleShuffle } from "../player";
import DetailPage from "./DetailPage.vue";
import MenuButton from "./MenuButton.vue";
import SongRow from "./SongRow.vue";

const props = defineProps<{ id: string }>();
const lib = inject(libKey)!;
const { client } = lib;

const res = useResource(() => [props.id, playlistVersion.value], () => client.getPlaylist(props.id));
const d = res.data;

const confirming = ref(false);
const remove = async () => {
  if (!confirming.value) { confirming.value = true; setTimeout(() => (confirming.value = false), 3000); return; }
  await client.deletePlaylist(props.id);
  bumpPlaylists();
  lib.back();
};

const editing = ref(false);
const input = ref<HTMLInputElement>();
const startEdit = () => { editing.value = true; nextTick(() => input.value?.focus()); };
const rename = async (name: string) => {
  editing.value = false;
  name = name.trim();
  if (!name || name === d.value?.playlist.name) return;
  await client.updatePlaylist(props.id, { name });
  bumpPlaylists();
};

const removeSong = async (index: number) => {
  await client.updatePlaylist(props.id, { removeIndexes: [index] });
  bumpPlaylists();
};

const shufflePlay = () => {
  const songs = d.value!.songs;
  if (!shuffle.value) toggleShuffle();
  playQueue(client, songs, Math.floor(Math.random() * songs.length));
};
</script>

<template>
  <DetailPage :title="d?.playlist.name">
    <div v-if="res.loading.value && !d" class="flex justify-center py-10"><IconLoader2 class="animate-spin text-white/50" /></div>
    <p v-if="res.error.value && !d" class="px-5 text-accent">{{ String(res.error.value) }}</p>
    <template v-if="d">
      <div class="flex flex-col items-center px-6 pt-2 pb-5 text-center">
        <div class="size-56 rounded-xl bg-white/5 shadow-2xl shadow-black/60 overflow-hidden flex items-center justify-center">
          <img v-if="d.playlist.coverArt" :src="client.coverUrl(d.playlist.coverArt, 500)" class="w-full h-full object-cover" alt="" />
          <IconPlaylist v-else :size="64" class="text-white/20" />
        </div>
        <div v-if="!editing" class="mt-5 flex items-center gap-2 max-w-full">
          <h1 class="text-2xl font-bold truncate">{{ d.playlist.name }}</h1>
          <button class="p-1.5 rounded-full text-white/50" aria-label="名前を変更" @click="startEdit"><IconPencil :size="18" /></button>
        </div>
        <input v-else ref="input" :value="d.playlist.name" class="mt-5 w-full text-2xl font-bold text-center bg-white/10 rounded-lg px-2 py-0.5 outline-none focus:ring-2 focus:ring-accent/70"
          @blur="rename(($event.target as HTMLInputElement).value)" @keydown.enter="($event.target as HTMLInputElement).blur()" @keydown.esc="editing = false" />
        <div class="mt-1 text-xs text-white/50 uppercase tracking-wide">プレイリスト · {{ d.songs.length }} 曲</div>
        <div class="mt-5 flex w-full items-center gap-3">
          <button class="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-accent font-medium disabled:opacity-50" :disabled="!d.songs.length" @click="playQueue(client, d.songs, 0)"><IconPlayerPlayFilled :size="18" />再生</button>
          <button class="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 font-medium disabled:opacity-50" :class="shuffle ? 'text-accent' : ''" :disabled="!d.songs.length" @click="shufflePlay"><IconArrowsShuffle :size="18" />シャッフル</button>
          <div class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/10"><MenuButton :client="client" :songs="() => d!.songs" :title="d.playlist.name" :size="22" /></div>
        </div>
        <button class="mt-3 flex items-center gap-2 rounded-lg px-4 py-2 text-sm" :class="confirming ? 'bg-accent' : 'bg-white/10 text-white/70'" @click="remove">
          <IconTrash :size="16" />{{ confirming ? "もう一度押して削除" : "プレイリストを削除" }}
        </button>
      </div>
      <p v-if="!d.songs.length" class="px-5 text-white/40 text-center">曲がありません。曲のメニューから追加できます。</p>
      <ul>
        <SongRow v-for="(s, i) in d.songs" :key="s.id + ':' + i" :client="client" :song="s" :number="i + 1" show-artist
          :on-remove="{ label: 'プレイリストから削除', run: () => removeSong(i) }" @play="playQueue(client, d.songs, i)" />
      </ul>
    </template>
  </DetailPage>
</template>

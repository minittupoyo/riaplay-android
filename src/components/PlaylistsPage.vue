<script setup lang="ts">
import { inject } from "vue";
import { IconLoader2, IconPlaylist, IconPlus } from "@tabler/icons-vue";
import type { Playlist } from "../api";
import { libKey } from "../ctx";
import { createDialog, libraryVersion, playlistVersion, refreshed } from "../store";
import { useResource } from "../resource";
import MenuButton from "./MenuButton.vue";

const lib = inject(libKey)!;
const res = useResource(
  () => (lib.offline ? false : [playlistVersion.value, libraryVersion.value]),
  (old: Playlist[] | undefined) => refreshed(old, () => lib.client.getPlaylists()),
);
</script>

<template>
  <div class="pt-2 pb-6">
    <div class="flex items-center justify-between px-4 mb-3">
      <h1 class="text-3xl font-bold">プレイリスト</h1>
      <button class="flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-sm text-accent" @click="createDialog = {}"><IconPlus :size="16" />新規</button>
    </div>
    <div v-if="res.loading.value && !res.data.value" class="flex items-center gap-2 px-4 text-white/50"><IconLoader2 :size="18" class="animate-spin" />読み込み中…</div>
    <p v-if="res.error.value && !res.data.value" class="px-4 text-accent">読み込みに失敗しました: {{ String(res.error.value) }}</p>
    <p v-if="res.data.value && !res.data.value.length" class="px-4 pt-10 text-center text-white/40">プレイリストはまだありません</p>
    <ul>
      <li v-for="p in res.data.value ?? []" :key="p.id" class="flex items-center gap-3 px-4 py-2.5 active:bg-white/10" @click="lib.openPlaylist(p.id)">
        <div class="size-14 shrink-0 rounded-md bg-white/5 overflow-hidden flex items-center justify-center">
          <img v-if="p.coverArt" :src="lib.client.coverUrl(p.coverArt, 120)" class="w-full h-full object-cover" alt="" loading="lazy" />
          <IconPlaylist v-else :size="26" class="text-white/25" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="truncate">{{ p.name }}</div>
          <div class="text-sm text-white/50">{{ p.songCount }} 曲</div>
        </div>
        <MenuButton :client="lib.client" :songs="async () => (await lib.client.getPlaylist(p.id)).songs" :title="p.name" />
      </li>
    </ul>
  </div>
</template>

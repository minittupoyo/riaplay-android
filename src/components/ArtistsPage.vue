<script setup lang="ts">
import { inject } from "vue";
import { IconLoader2 } from "@tabler/icons-vue";
import type { Artist } from "../api";
import { libKey } from "../ctx";
import { libraryVersion, refreshed } from "../store";
import { useResource } from "../resource";
import Cover from "./Cover.vue";

const lib = inject(libKey)!;
const res = useResource(
  () => (lib.offline ? false : libraryVersion.value),
  (old: Artist[] | undefined) => refreshed(old, () => lib.client.getArtists()),
);
</script>

<template>
  <div class="px-4 pt-2 pb-6">
    <h1 class="text-3xl font-bold mb-5">アーティスト</h1>
    <div v-if="res.loading.value && !res.data.value" class="flex items-center gap-2 text-white/50"><IconLoader2 :size="18" class="animate-spin" />読み込み中…</div>
    <p v-if="res.error.value && !res.data.value" class="text-accent">読み込みに失敗しました: {{ String(res.error.value) }}</p>
    <div class="card-grid">
      <div v-for="a in res.data.value ?? []" :key="a.id" class="active:opacity-70 transition-opacity" @click="lib.openArtist(a.id)">
        <Cover :src="lib.client.coverUrl(a.coverArt)" round />
        <div class="mt-2 text-[13px] font-medium truncate text-center">{{ a.name }}</div>
        <div class="text-[13px] text-white/50 text-center">{{ a.albumCount }} アルバム</div>
      </div>
    </div>
  </div>
</template>

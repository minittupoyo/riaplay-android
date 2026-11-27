<script setup lang="ts">
import { inject } from "vue";
import { IconLoader2 } from "@tabler/icons-vue";
import type { Album } from "../api";
import { libKey } from "../ctx";
import { libraryVersion, refreshed } from "../store";
import { useResource } from "../resource";
import AlbumCard from "./AlbumCard.vue";

const lib = inject(libKey)!;
const res = useResource(
  () => (lib.offline ? false : libraryVersion.value),
  (old: Album[] | undefined) => refreshed(old, () => lib.client.getAlbums(0, 200)),
);
defineExpose({ loading: res.loading });
</script>

<template>
  <div class="px-4 pt-2 pb-6">
    <h1 class="text-3xl font-bold mb-5">アルバム</h1>
    <div v-if="res.loading.value && !res.data.value" class="flex items-center gap-2 text-white/50"><IconLoader2 :size="18" class="animate-spin" />読み込み中…</div>
    <p v-if="res.error.value && !res.data.value" class="text-accent">読み込みに失敗しました: {{ String(res.error.value) }}</p>
    <div class="card-grid">
      <AlbumCard v-for="a in res.data.value ?? []" :key="a.id" :client="lib.client" :album="a" @open="lib.openAlbum" />
    </div>
  </div>
</template>

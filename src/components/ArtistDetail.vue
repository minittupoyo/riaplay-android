<script setup lang="ts">
import { inject } from "vue";
import { IconLoader2 } from "@tabler/icons-vue";
import { libKey } from "../ctx";
import { libraryVersion, refreshed } from "../store";
import { useResource } from "../resource";
import AlbumCard from "./AlbumCard.vue";
import DetailPage from "./DetailPage.vue";
import Heart from "./Heart.vue";

const props = defineProps<{ id: string }>();
const lib = inject(libKey)!;
const { client } = lib;

const res = useResource(
  () => [props.id, libraryVersion.value],
  (old: Awaited<ReturnType<typeof client.getArtist>> | undefined) => refreshed(old, () => client.getArtist(props.id)),
);
const d = res.data;
</script>

<template>
  <DetailPage :title="d?.artist.name">
    <div v-if="res.loading.value && !d" class="flex justify-center py-10"><IconLoader2 class="animate-spin text-white/50" /></div>
    <p v-if="res.error.value && !d" class="px-5 text-accent">{{ String(res.error.value) }}</p>
    <div v-if="d" class="px-4 pt-2">
      <div class="flex items-center gap-2 mb-6">
        <h1 class="text-3xl font-bold min-w-0 break-words">{{ d.artist.name }}</h1>
        <Heart :client="client" kind="artist" :item="d.artist" :size="26" />
      </div>
      <h2 class="text-lg font-semibold mb-3">アルバム</h2>
      <div class="card-grid">
        <AlbumCard v-for="a in d.albums" :key="a.id" :client="client" :album="a" :show-artist="false" @open="lib.openAlbum" />
      </div>
    </div>
  </DetailPage>
</template>

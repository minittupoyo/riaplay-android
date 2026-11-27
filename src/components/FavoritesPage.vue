<script setup lang="ts">
import { computed, inject } from "vue";
import { IconHeart } from "@tabler/icons-vue";
import { libKey } from "../ctx";
import { favAlbums, favArtists, favSongs } from "../favorites";
import { playQueue } from "../player";
import AlbumCard from "./AlbumCard.vue";
import Cover from "./Cover.vue";
import SongRow from "./SongRow.vue";

const lib = inject(libKey)!;
const empty = computed(() => !favSongs.value.length && !favAlbums.value.length && !favArtists.value.length);
</script>

<template>
  <div class="pt-2 pb-6">
    <h1 class="text-3xl font-bold mb-5 px-4">お気に入り</h1>
    <div v-if="empty" class="flex flex-col items-center gap-3 mt-20 px-8 text-center text-white/40">
      <IconHeart :size="48" />
      <p>お気に入りはまだありません。曲やアルバムのハートを押して追加できます。</p>
    </div>
    <section v-if="favArtists.length" class="mb-8 px-4">
      <h2 class="text-lg font-semibold mb-3">アーティスト</h2>
      <div class="flex gap-4 overflow-x-auto -mx-4 px-4 pb-1">
        <div v-for="a in favArtists" :key="a.id" class="w-24 shrink-0 active:opacity-70" @click="lib.openArtist(a.id)">
          <Cover :src="lib.client.coverUrl(a.coverArt, 200)" round />
          <div class="mt-2 text-[13px] font-medium truncate text-center">{{ a.name }}</div>
        </div>
      </div>
    </section>
    <section v-if="favAlbums.length" class="mb-8 px-4">
      <h2 class="text-lg font-semibold mb-3">アルバム</h2>
      <div class="card-grid">
        <AlbumCard v-for="a in favAlbums" :key="a.id" :client="lib.client" :album="a" @open="lib.openAlbum" />
      </div>
    </section>
    <section v-if="favSongs.length">
      <h2 class="text-lg font-semibold mb-1 px-4">曲</h2>
      <ul>
        <SongRow v-for="(s, i) in favSongs" :key="s.id" :client="lib.client" :song="s" cover show-artist @play="playQueue(lib.client, favSongs, i)" />
      </ul>
    </section>
  </div>
</template>

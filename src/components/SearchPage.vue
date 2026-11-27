<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { IconLoader2, IconSearch, IconX } from "@tabler/icons-vue";
import { libKey } from "../ctx";
import { useResource } from "../resource";
import { playQueue } from "../player";
import AlbumCard from "./AlbumCard.vue";
import SongRow from "./SongRow.vue";

const lib = inject(libKey)!;
const query = ref("");
// 入力が止まってから検索する（デバウンス）
const debounced = ref("");
let timer = 0;
watch(query, (q) => { clearTimeout(timer); timer = window.setTimeout(() => (debounced.value = q.trim()), 300); });

const res = useResource(() => debounced.value, async () => (debounced.value ? lib.client.search(debounced.value) : null));
const r = computed(() => res.data.value);
const empty = computed(() => r.value && !r.value.artists.length && !r.value.albums.length && !r.value.songs.length);
</script>

<template>
  <div class="px-4 pt-2 pb-6">
    <h1 class="text-3xl font-bold mb-4">検索</h1>
    <label class="flex items-center gap-2 rounded-xl bg-white/10 px-3 mb-6 focus-within:ring-2 focus-within:ring-accent/70">
      <IconSearch :size="18" class="text-white/40" />
      <input v-model="query" type="search" enterkeyhint="search" class="w-full bg-transparent py-3 outline-none placeholder:text-white/40" placeholder="アーティスト・アルバム・曲を検索" />
      <button v-if="query" type="button" aria-label="クリア" @click="query = ''"><IconX :size="18" class="text-white/50" /></button>
    </label>

    <IconLoader2 v-if="res.loading.value" class="animate-spin text-white/40" />
    <p v-if="res.error.value" class="text-accent">{{ String(res.error.value) }}</p>
    <p v-if="empty && !res.loading.value" class="text-white/40">「{{ debounced }}」に一致する結果はありません</p>

    <div v-if="r" class="space-y-8">
      <section v-if="r.artists.length">
        <h2 class="text-lg font-semibold mb-3">アーティスト</h2>
        <div class="flex flex-wrap gap-2">
          <button v-for="a in r.artists" :key="a.id" class="rounded-full bg-white/10 px-4 py-2 text-sm active:bg-white/15" @click="lib.openArtist(a.id)">{{ a.name }}</button>
        </div>
      </section>
      <section v-if="r.albums.length">
        <h2 class="text-lg font-semibold mb-3">アルバム</h2>
        <div class="card-grid">
          <AlbumCard v-for="a in r.albums" :key="a.id" :client="lib.client" :album="a" @open="lib.openAlbum" />
        </div>
      </section>
      <section v-if="r.songs.length" class="-mx-4">
        <h2 class="text-lg font-semibold mb-1 px-4">曲</h2>
        <ul>
          <SongRow v-for="(s, i) in r.songs" :key="s.id" :client="lib.client" :song="s" cover show-artist @play="playQueue(lib.client, r!.songs, i)" />
        </ul>
      </section>
    </div>
  </div>
</template>

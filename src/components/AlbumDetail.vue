<script setup lang="ts">
import { computed, inject } from "vue";
import { IconArrowsShuffle, IconDisc, IconLoader2, IconPlayerPlayFilled } from "@tabler/icons-vue";
import type { Song } from "../api";
import { libKey } from "../ctx";
import { libraryVersion, refreshed } from "../store";
import { useResource } from "../resource";
import { playQueue, shuffle, toggleShuffle } from "../player";
import { fmt } from "../util";
import DetailPage from "./DetailPage.vue";
import Heart from "./Heart.vue";
import MenuButton from "./MenuButton.vue";
import SongRow from "./SongRow.vue";

const props = defineProps<{ id: string }>();
const { client } = inject(libKey)!;

const res = useResource(
  () => [props.id, libraryVersion.value],
  (old: Awaited<ReturnType<typeof client.getAlbum>> | undefined) => refreshed(old, () => client.getAlbum(props.id)),
);
const d = res.data;

/** 複数ディスクのアルバムはディスクごとに見出しを付けて分ける（1 枚だけなら見出しなし）。i は全体の再生順での位置 */
const groups = computed(() => {
  if (!d.value) return [];
  const out: { disc: number; label: string; items: { s: Song; i: number }[] }[] = [];
  d.value.songs.forEach((s, i) => {
    const disc = s.discNumber ?? 1;
    let g = out[out.length - 1];
    if (!g || g.disc !== disc) out.push((g = { disc, label: "", items: [] }));
    g.items.push({ s, i });
  });
  if (out.length > 1) for (const g of out) { const t = d.value.discTitles[g.disc]; g.label = t ? `Disc ${g.disc} · ${t}` : `Disc ${g.disc}`; }
  return out;
});

const shufflePlay = () => {
  const songs = d.value!.songs;
  if (!shuffle.value) toggleShuffle();
  playQueue(client, songs, Math.floor(Math.random() * songs.length));
};
</script>

<template>
  <DetailPage :title="d?.album.name">
    <div v-if="res.loading.value && !d" class="flex justify-center py-10"><IconLoader2 class="animate-spin text-white/50" /></div>
    <p v-if="res.error.value && !d" class="px-5 text-accent">{{ String(res.error.value) }}</p>
    <template v-if="d">
      <div class="flex flex-col items-center px-6 pt-2 pb-5 text-center">
        <img :src="client.coverUrl(d.album.coverArt, 500)" class="size-56 rounded-xl object-cover bg-white/5 shadow-2xl shadow-black/60" alt="" />
        <h1 class="mt-5 text-2xl font-bold leading-tight">{{ d.album.name }}</h1>
        <div class="mt-1 text-lg text-accent truncate max-w-full">{{ d.album.artist }}</div>
        <div class="mt-1 text-xs text-white/50 uppercase tracking-wide">{{ d.album.year ? `${d.album.year} · ` : "" }}{{ d.songs.length }} 曲</div>
        <div class="mt-5 flex w-full items-center gap-3">
          <button class="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-accent font-medium active:brightness-90" @click="playQueue(client, d.songs, 0)"><IconPlayerPlayFilled :size="18" />再生</button>
          <button class="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 font-medium active:bg-white/15" :class="shuffle ? 'text-accent' : ''" @click="shufflePlay"><IconArrowsShuffle :size="18" />シャッフル</button>
          <div class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/10"><Heart :client="client" kind="album" :item="d.album" :size="22" /></div>
          <div class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/10"><MenuButton :client="client" :songs="() => d!.songs" :title="d.album.name" :size="22" /></div>
        </div>
      </div>
      <section v-for="g in groups" :key="g.disc" class="mb-4">
        <div v-if="g.label" class="flex items-center gap-2 px-4 pb-2 mb-1 border-b border-white/10 text-sm font-semibold text-white/60">
          <IconDisc :size="16" />{{ g.label }}
          <span class="ml-auto font-normal text-white/40 tabular-nums">{{ g.items.length }} 曲 · {{ fmt(g.items.reduce((n, x) => n + x.s.duration, 0)) }}</span>
        </div>
        <ul>
          <SongRow v-for="{ s, i } in g.items" :key="s.id" :client="client" :song="s" :number="s.track ?? i + 1"
            :show-artist="!!s.artist && s.artist !== d.album.artist" @play="playQueue(client, d.songs, i)" />
        </ul>
      </section>
    </template>
  </DetailPage>
</template>

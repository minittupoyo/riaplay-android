<script setup lang="ts">
import { IconVolume, IconArrowDown } from "@tabler/icons-vue";
import type { Song, SubsonicClient } from "../api";
import { current, playing } from "../player";
import { isDownloaded } from "../downloads";
import { fmt } from "../util";
import Heart from "./Heart.vue";
import MenuButton from "./MenuButton.vue";
import type { SongMenuSpec } from "../store";

defineProps<{
  client: SubsonicClient;
  song: Song;
  /** 左に出す番号。省略すると出さない */
  number?: number | string;
  /** 2 行目にアーティスト名を出す */
  showArtist?: boolean;
  cover?: boolean;
  onRemove?: SongMenuSpec["onRemove"];
}>();
defineEmits<{ play: [] }>();
</script>

<template>
  <li class="flex items-center gap-3 px-4 py-2.5 active:bg-white/10" @click="$emit('play')">
    <img v-if="cover" :src="client.coverUrl(song.coverArt, 100)" class="size-11 rounded-md bg-white/5 object-cover shrink-0" alt="" loading="lazy" />
    <span v-else-if="number !== undefined" class="w-6 text-center text-white/40 text-sm tabular-nums shrink-0">
      <IconVolume v-if="current?.id === song.id && playing" :size="16" class="inline text-accent" />
      <template v-else>{{ number }}</template>
    </span>
    <div class="flex-1 min-w-0">
      <div class="truncate" :class="current?.id === song.id ? 'text-accent' : ''">{{ song.title }}</div>
      <div v-if="showArtist" class="truncate text-xs text-white/50">{{ song.artist }}<template v-if="song.album"> · {{ song.album }}</template></div>
    </div>
    <IconArrowDown v-if="isDownloaded(client.serverId, song.id)" :size="14" class="text-white/30 shrink-0" />
    <span class="text-sm text-white/40 tabular-nums shrink-0">{{ fmt(song.duration) }}</span>
    <Heart :client="client" kind="song" :item="song" />
    <MenuButton :client="client" :songs="() => [song]" :on-remove="onRemove" />
  </li>
</template>

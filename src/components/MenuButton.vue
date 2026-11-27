<script setup lang="ts">
import { IconDots } from "@tabler/icons-vue";
import type { Song, SubsonicClient } from "../api";
import { songMenu, type SongMenuSpec } from "../store";

const props = defineProps<{
  client: SubsonicClient;
  songs: () => Song[] | Promise<Song[]>;
  title?: string;
  onRemove?: SongMenuSpec["onRemove"];
  size?: number;
}>();
const open = () => { songMenu.value = { client: props.client, songs: props.songs, title: props.title, onRemove: props.onRemove }; };
</script>

<template>
  <button class="p-2 -m-1 rounded-full text-white/50 active:bg-white/10" aria-label="メニュー" @click.stop="open">
    <IconDots :size="size ?? 20" />
  </button>
</template>

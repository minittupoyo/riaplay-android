<script setup lang="ts">
import type { Album, SubsonicClient } from "../api";
import Cover from "./Cover.vue";
import MenuButton from "./MenuButton.vue";

const props = defineProps<{ client: SubsonicClient; album: Album; showArtist?: boolean }>();
defineEmits<{ open: [id: string] }>();
const songs = async () => (await props.client.getAlbum(props.album.id)).songs;
</script>

<template>
  <div class="active:opacity-70 transition-opacity" @click="$emit('open', album.id)">
    <div class="relative">
      <Cover :src="client.coverUrl(album.coverArt)" />
      <div class="absolute right-1.5 bottom-1.5 flex size-9 items-center justify-center rounded-full bg-black/55 backdrop-blur text-white">
        <MenuButton :client="client" :songs="songs" :title="album.name" />
      </div>
    </div>
    <div class="mt-2 text-[13px] font-medium truncate">{{ album.name }}</div>
    <div class="text-[13px] text-white/50 truncate">{{ showArtist === false ? album.year : album.artist }}</div>
  </div>
</template>

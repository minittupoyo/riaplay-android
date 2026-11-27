<script setup lang="ts">
import { IconHeart, IconHeartFilled } from "@tabler/icons-vue";
import type { Album, Artist, Song, SubsonicClient } from "../api";
import { isFav, toggleFav, type FavKind } from "../favorites";

const props = defineProps<{ client: SubsonicClient; kind: FavKind; item: Song | Album | Artist; size?: number }>();
const toggle = () => toggleFav(props.client, props.kind, props.item);
</script>

<template>
  <button class="p-2 -m-1 rounded-full" :aria-label="isFav(kind, item.id) ? 'お気に入りから外す' : 'お気に入りに追加'" @click.stop="toggle">
    <IconHeartFilled v-if="isFav(kind, item.id)" :size="size ?? 20" class="text-accent" />
    <IconHeart v-else :size="size ?? 20" class="text-white/40" />
  </button>
</template>

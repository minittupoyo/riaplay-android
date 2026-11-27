<script setup lang="ts">
import { computed } from "vue";
import { IconPlayerPauseFilled, IconPlayerPlayFilled, IconPlayerSkipForwardFilled, IconAlertTriangle } from "@tabler/icons-vue";
import type { SubsonicClient } from "../api";
import { current, duration, next, playError, playing, time, toggle } from "../player";
import { nowPlayingOpen } from "../store";

defineProps<{ client: SubsonicClient }>();
const pct = computed(() => (duration.value > 0 ? Math.min(100, (time.value / duration.value) * 100) : 0));
</script>

<template>
  <div v-if="current" class="relative mx-2 mb-1.5 overflow-hidden rounded-2xl bg-neutral-700/90 backdrop-blur shadow-lg shadow-black/40" @click="nowPlayingOpen = true">
    <div class="flex items-center gap-3 p-2 pr-1.5">
      <img :src="client.coverUrl(current.coverArt, 120)" class="size-12 rounded-lg bg-white/5 object-cover shrink-0" alt="" />
      <div class="min-w-0 flex-1">
        <div class="truncate text-[15px] font-medium">{{ current.title }}</div>
        <div v-if="playError" class="flex items-center gap-1 truncate text-xs text-accent"><IconAlertTriangle :size="12" />再生できませんでした</div>
        <div v-else class="truncate text-xs text-white/55">{{ current.artist }}</div>
      </div>
      <button class="p-3 rounded-full" :aria-label="playing ? '一時停止' : '再生'" @click.stop="toggle">
        <IconPlayerPauseFilled v-if="playing" :size="26" />
        <IconPlayerPlayFilled v-else :size="26" />
      </button>
      <button class="p-3 rounded-full" aria-label="次の曲" @click.stop="next"><IconPlayerSkipForwardFilled :size="24" /></button>
    </div>
    <div class="absolute inset-x-0 bottom-0 h-0.5 bg-white/10"><div class="h-full bg-white/80" :style="{ width: pct + '%' }" /></div>
  </div>
</template>

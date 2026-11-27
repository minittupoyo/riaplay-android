<script setup lang="ts">
import { nextTick, onMounted, ref } from "vue";
import { IconGripVertical, IconVolume, IconX } from "@tabler/icons-vue";
import type { SubsonicClient } from "../api";
import { index, jumpTo, moveInQueue, playing, queue, removeFromQueue } from "../player";
import { fmt } from "../util";

defineProps<{ client: SubsonicClient }>();

const ROW = 60; // 1 行の高さ(px)。並べ替えの位置計算に使うので固定
const scroller = ref<HTMLElement>();
onMounted(() => nextTick(() => scroller.value?.scrollTo({ top: Math.max(0, index.value - 1) * ROW })));

// ---- つまみをドラッグして並べ替え ----
const from = ref<number | null>(null);
const dy = ref(0);
let startY = 0;
let startScroll = 0;
const target = () => {
  if (from.value === null) return null;
  const moved = dy.value + ((scroller.value?.scrollTop ?? 0) - startScroll);
  return Math.max(0, Math.min(queue.value.length - 1, from.value + Math.round(moved / ROW)));
};
const down = (e: PointerEvent, i: number) => {
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  from.value = i;
  startY = e.clientY;
  startScroll = scroller.value?.scrollTop ?? 0;
  dy.value = 0;
};
const move = (e: PointerEvent) => {
  if (from.value === null) return;
  dy.value = e.clientY - startY;
  // 端に近づいたら自動でスクロールする
  const el = scroller.value;
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (e.clientY < r.top + 60) el.scrollTop -= 8;
  else if (e.clientY > r.bottom - 60) el.scrollTop += 8;
};
const up = () => {
  const f = from.value, to = target();
  from.value = null;
  dy.value = 0;
  if (f !== null && to !== null && f !== to) moveInQueue(f, to);
};
/** ドラッグ中、ほかの行を 1 行ぶんずらして隙間を作る */
const shift = (i: number) => {
  const f = from.value, to = target();
  if (f === null || to === null || i === f) return 0;
  if (f < to && i > f && i <= to) return -ROW;
  if (f > to && i >= to && i < f) return ROW;
  return 0;
};
</script>

<template>
  <div ref="scroller" class="h-full overflow-y-auto overscroll-contain fade-y" :class="from !== null ? 'touch-none' : ''">
    <p v-if="!queue.length" class="px-6 pt-10 text-sm text-white/50">キューは空です</p>
    <ul class="pt-6 pb-16">
      <li v-for="(s, i) in queue" :key="s.id + ':' + i"
        class="relative flex items-center gap-3 pl-4 pr-2 active:bg-white/10"
        :style="{ height: ROW + 'px', transform: from === i ? `translateY(${dy + ((scroller?.scrollTop ?? 0) - startScroll)}px)` : `translateY(${shift(i)}px)`, transition: from === i ? 'none' : 'transform .15s', zIndex: from === i ? 10 : 0, background: from === i ? 'rgba(60,60,64,.95)' : undefined }"
        @click="jumpTo(i)">
        <img :src="client.coverUrl(s.coverArt, 100)" class="size-11 rounded-md bg-white/5 object-cover shrink-0" alt="" loading="lazy" />
        <div class="flex-1 min-w-0">
          <div class="truncate text-[15px]" :class="i === index ? 'text-accent' : ''">{{ s.title }}</div>
          <div class="truncate text-xs text-white/50">{{ s.artist }}</div>
        </div>
        <IconVolume v-if="i === index && playing" :size="16" class="text-accent shrink-0" />
        <span class="text-xs text-white/40 tabular-nums shrink-0">{{ fmt(s.duration) }}</span>
        <button class="p-2 rounded-full text-white/40" aria-label="キューから削除" @click.stop="removeFromQueue(i)"><IconX :size="16" /></button>
        <div class="p-2 -mr-1 text-white/40 touch-none" @click.stop @pointerdown.stop.prevent="down($event, i)" @pointermove="move" @pointerup="up" @pointercancel="up"><IconGripVertical :size="20" /></div>
      </li>
    </ul>
  </div>
</template>

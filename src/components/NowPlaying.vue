<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  IconArrowsShuffle, IconChevronDown, IconListDetails, IconMicrophone2, IconPlayerPauseFilled, IconPlayerPlayFilled,
  IconPlayerSkipBackFilled, IconPlayerSkipForwardFilled, IconRepeat, IconRepeatOnce, IconAlertTriangle,
} from "@tabler/icons-vue";
import type { SubsonicClient } from "../api";
import { current, cycleRepeat, duration, next, playError, playing, prev, repeat, seek, shuffle, toggle, toggleShuffle } from "../player";
import { settings } from "../settings";
import { nowPlayingOpen } from "../store";
import { useLayer } from "../nav";
import { useClock } from "../clock";
import { blurredCover } from "../blurCover";
import { fmt } from "../util";
import Heart from "./Heart.vue";
import LyricsView from "./LyricsView.vue";
import MenuButton from "./MenuButton.vue";
import QueueList from "./QueueList.vue";
import Slider from "./Slider.vue";

const props = defineProps<{ client: SubsonicClient }>();
useLayer(nowPlayingOpen);

type Pane = "cover" | "lyrics" | "queue";
const PANE_KEY = "riaplay.nowPlayingPane";
const loadPane = (): Pane => {
  try {
    const v = localStorage.getItem(PANE_KEY);
    return v === "lyrics" || v === "queue" ? v : "cover";
  } catch {
    return "cover";
  }
};
// 初期はアルバムアートだけ。以降は最後に選んだ表示を、開き直しても再起動しても保つ
const pane = ref<Pane>(loadPane());
watch(pane, (v) => { try { localStorage.setItem(PANE_KEY, v); } catch { /* 保存できなくても動かす */ } });
const toggleLyrics = () => (pane.value = pane.value === "lyrics" ? "cover" : "lyrics");
const toggleQueue = () => (pane.value = pane.value === "queue" ? "cover" : "queue");

const t = useClock(250); // バーは 1 回の更新で 1px 未満しか動かない。毎秒 10 回のレイアウトは不要
const dragT = ref<number | null>(null);
const shownT = computed(() => dragT.value ?? t.value);

const cover = computed(() => props.client.coverUrl(current.value?.coverArt, 600));
// 背景は事前にぼかした小さな画像。作れなければ元の小さな画像を使う
const bg = ref<string>();
watch(
  () => (nowPlayingOpen.value && current.value ? props.client.coverUrl(current.value.coverArt, 64) : undefined),
  async (u) => {
    bg.value = undefined;
    if (!u) return;
    const r = await blurredCover(u);
    if (u === props.client.coverUrl(current.value?.coverArt, 64)) bg.value = r ?? u;
  },
  { immediate: true },
);

// 上端を下へスワイプして閉じる
let y0 = 0;
const ts = (e: TouchEvent) => { y0 = e.touches[0].clientY; };
const te = (e: TouchEvent) => { if (e.changedTouches[0].clientY - y0 > 70) nowPlayingOpen.value = false; };

const ctl = "p-3 rounded-full active:bg-white/15";
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="nowPlayingOpen && current" class="fixed inset-0 z-50 flex flex-col overflow-hidden text-white">
        <!-- 背景: ジャケットを大きくぼかす -->
        <div class="np-bg" :class="{ drift: settings.motion === 'on' }">
          <template v-if="bg">
            <img :src="bg" class="np-bg-base" alt="" />
            <img :src="bg" class="np-bg-a" alt="" />
            <img :src="bg" class="np-bg-b" alt="" />
          </template>
          <div class="absolute inset-0 bg-black/35" />
        </div>

        <div class="relative flex flex-1 min-h-0 flex-col pt-safe pb-safe">
          <div class="shrink-0 flex flex-col items-center pt-1" @touchstart.passive="ts" @touchend.passive="te">
            <button class="px-10 py-2" aria-label="閉じる" @click="nowPlayingOpen = false"><IconChevronDown :size="28" class="text-white/70" /></button>
          </div>

          <!-- 本体: ジャケット / 歌詞 / キュー -->
          <div class="flex-1 min-h-0 relative">
            <div v-if="pane === 'cover'" class="absolute inset-0 flex items-center justify-center px-8">
              <img :src="cover" class="w-full max-w-sm aspect-square rounded-2xl object-cover bg-white/10 shadow-2xl shadow-black/60" alt="" />
            </div>
            <LyricsView v-else-if="pane === 'lyrics'" :client="client" class="absolute inset-0" />
            <QueueList v-else :client="client" class="absolute inset-0" />
          </div>

          <div class="shrink-0 px-7 pt-2">
            <div class="flex items-center gap-2">
              <div class="min-w-0 flex-1">
                <div class="truncate text-xl font-bold">{{ current.title }}</div>
                <div class="truncate text-base text-white/65">{{ current.artist }}</div>
              </div>
              <Heart :client="client" kind="song" :item="current" :size="24" />
              <MenuButton :client="client" :songs="() => [current!]" :size="24" />
            </div>
            <p v-if="playError" class="mt-1 flex items-center gap-1.5 text-sm text-accent"><IconAlertTriangle :size="14" />再生できませんでした。再生ボタンで再試行します</p>

            <div class="mt-4">
              <Slider class="np-seek" :model-value="shownT" :max="duration" @drag="dragT = $event" @commit="(v) => { dragT = null; seek(v); }" />
              <div class="mt-1.5 flex justify-between text-xs text-white/55 tabular-nums"><span>{{ fmt(shownT) }}</span><span>-{{ fmt(Math.max(0, duration - shownT)) }}</span></div>
            </div>

            <div class="mt-1 flex items-center justify-between">
              <button :class="[ctl, shuffle ? 'text-accent' : 'text-white/70']" aria-label="シャッフル" @click="toggleShuffle"><IconArrowsShuffle :size="22" /></button>
              <button :class="ctl" aria-label="前の曲" @click="prev"><IconPlayerSkipBackFilled :size="32" /></button>
              <button class="p-4 rounded-full bg-white text-black active:scale-95 transition-transform" :aria-label="playing ? '一時停止' : '再生'" @click="toggle">
                <IconPlayerPauseFilled v-if="playing" :size="34" />
                <IconPlayerPlayFilled v-else :size="34" />
              </button>
              <button :class="ctl" aria-label="次の曲" @click="next"><IconPlayerSkipForwardFilled :size="32" /></button>
              <button :class="[ctl, repeat !== 'off' ? 'text-accent' : 'text-white/70']" aria-label="リピート" @click="cycleRepeat">
                <IconRepeatOnce v-if="repeat === 'one'" :size="22" />
                <IconRepeat v-else :size="22" />
              </button>
            </div>

            <div class="mt-2 mb-2 flex items-center justify-center gap-10">
              <button :class="[ctl, pane === 'lyrics' ? 'bg-white/20 text-white' : 'text-white/60']" aria-label="歌詞" @click="toggleLyrics"><IconMicrophone2 :size="22" /></button>
              <button :class="[ctl, pane === 'queue' ? 'bg-white/20 text-white' : 'text-white/60']" aria-label="キュー" @click="toggleQueue"><IconListDetails :size="22" /></button>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

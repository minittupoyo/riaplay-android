<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { IconLoader2, IconMicrophone2Off } from "@tabler/icons-vue";
import type { SubsonicClient } from "../api";
import { fetchLyrics } from "../lyrics";
import { current, seek } from "../player";
import { BLUR_STEPS, settings } from "../settings";
import { useClock } from "../clock";
import { useResource } from "../resource";
import InterludeLine from "./InterludeLine.vue";

const props = defineProps<{ client: SubsonicClient }>();
const t = useClock();

const INTRO_MIN = 4; // 最初の行までこの秒数以上あれば、冒頭に間奏を表示する
interface ViewLine { time: number; end: number; text: string }

/** 同期歌詞を表示用に整える: 冒頭の間奏を補い、末尾の空行（終了マーカー）は表示しない */
function toView(synced: { time: number; text: string }[] | null | undefined): ViewLine[] | null {
  if (!synced) return null;
  let last = synced.length - 1;
  while (last >= 0 && !synced[last].text) last--;
  if (last < 0) return [];
  const body = synced.slice(0, last + 1);
  const tailEnd = synced[last + 1]?.time;
  const out = body.map((l, i) => ({ time: l.time, text: l.text, end: i < last ? body[i + 1].time : (tailEnd ?? l.time + 5) }));
  if (out[0].text && out[0].time >= INTRO_MIN) out.unshift({ time: 0, text: "", end: out[0].time });
  return out;
}

const res = useResource(
  () => (settings.lyricsEnabled ? current.value?.id ?? false : false),
  async () => (current.value ? fetchLyrics(current.value, props.client) : null),
);
const lyrics = computed(() => (settings.lyricsEnabled && current.value ? res.data.value : null));
const view = computed(() => toView(lyrics.value?.synced));

/** 今歌っている行（開始時刻が現在位置以前の最後の行） */
const active = computed(() => {
  const v = view.value;
  if (!v) return -1;
  let lo = 0, hi = v.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (v[mid].time <= t.value + 0.15) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
});


// 間奏ドットのアニメーションは InterludeLine が自前の時計で持つ。
// このコンポーネントのテンプレートは t を直接読まないこと:
// 読むと 100ms ごとの tick で全行が再描画され、行の切り替わりが詰まる。
// ここが使うのは active（行番号）だけで、値が変わったときだけ描き直す。

// ---- 自動スクロール。ユーザーが触っている間は止める ----
const scroller = ref<HTMLElement>();
const userScrolling = ref(false);
let resume = 0;
const touched = () => {
  userScrolling.value = true;
  clearTimeout(resume);
  resume = window.setTimeout(() => { userScrolling.value = false; scrollToActive(true); }, 3500);
};
onBeforeUnmount(() => clearTimeout(resume));

function scrollToActive(smooth = true) {
  const el = scroller.value;
  if (!el || active.value < 0) return;
  const li = el.querySelector<HTMLElement>(`[data-i="${active.value}"]`);
  if (!li) return;
  el.scrollTo({ top: li.offsetTop - el.clientHeight * 0.3, behavior: smooth ? "smooth" : "auto" });
}
watch(active, () => { if (!userScrolling.value) scrollToActive(); });
// 曲が変わる・歌詞が届いたら先頭 / 現在位置へ
watch(() => current.value?.id, () => scroller.value?.scrollTo({ top: 0 }));
watch(view, () => nextTick(() => { if (!userScrolling.value) scrollToActive(false); }));

const blurPx = (i: number) => {
  if (userScrolling.value || active.value < 0 || i === active.value) return undefined;
  const px = Math.min(Math.abs(i - active.value), 6) * BLUR_STEPS[settings.lyricsBlur];
  return px > 0 ? `blur(${px}px)` : undefined;
};

const msg = "text-white/50 text-sm";
</script>

<template>
  <div ref="scroller" class="h-full overflow-y-auto overscroll-contain px-6 fade-y" @touchstart.passive="touched" @touchmove.passive="touched" @wheel.passive="touched">
    <p v-if="!current" :class="msg" class="pt-8">曲を再生すると歌詞が表示されます</p>
    <p v-else-if="!settings.lyricsEnabled" :class="msg" class="pt-8">歌詞の取得がオフになっています。設定の「歌詞」から有効にできます。</p>
    <template v-else>
      <div v-if="res.loading.value" class="flex items-center gap-2 pt-8" :class="msg"><IconLoader2 :size="16" class="animate-spin" />取得中…</div>
      <p v-else-if="res.error.value" class="pt-8 text-sm text-accent">取得に失敗しました: {{ (res.error.value as Error)?.message ?? String(res.error.value) }}</p>
      <div v-else-if="!lyrics" class="flex flex-col items-center gap-2 mt-24 text-white/50"><IconMicrophone2Off :size="32" /><p class="text-sm">歌詞が見つかりません</p></div>
      <template v-else>
        <ul v-if="view" class="pt-12 pb-[45vh]">
          <template v-for="(line, i) in view" :key="current!.id + ':' + i">
            <li v-if="line.text" :data-i="i" class="lyric-line"
              :class="i === active ? 'active' : ''"
              :style="{ filter: blurPx(i) }" @click="seek(line.time)">{{ line.text }}</li>
            <InterludeLine v-else :data-i="i" :time="line.time" :end="line.end" :active="i === active" />
          </template>
          <li class="pt-6 text-[11px] text-white/30">歌詞提供: {{ lyrics.source }}</li>
        </ul>
        <div v-else-if="lyrics.plain" class="pt-12 pb-24">
          <p class="whitespace-pre-wrap text-[17px] leading-8 text-white/85">{{ lyrics.plain }}</p>
          <p class="pt-4 text-[11px] text-white/30">歌詞提供: {{ lyrics.source }}</p>
        </div>
        <p v-else :class="msg" class="pt-8">{{ lyrics.instrumental ? "インストゥルメンタル" : "歌詞がありません" }}</p>
      </template>
    </template>
  </div>
</template>

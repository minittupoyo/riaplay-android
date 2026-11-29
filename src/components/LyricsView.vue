<script setup lang="ts">
import { computed, ref, watch, watchEffect } from "vue";
import { IconLoader2, IconMicrophone2Off } from "@tabler/icons-vue";
import type { SubsonicClient } from "../api";
import { fetchLyrics } from "../lyrics";
import { current, currentTime, seek } from "../player";
import { settings } from "../settings";
import { useResource } from "../resource";
import { LyricsAnimator, type LyricLine } from "../lyricsAnimator";

const props = defineProps<{ client: SubsonicClient }>();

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

// 再生位置・スクロール・ぼかしは LyricsAnimator が rAF で直接 DOM に反映する。
// ここ(テンプレート)は再生位置を読まないこと: 読むと tick ごとに全行が再描画される
const scroller = ref<HTMLElement>();
let animator: LyricsAnimator | undefined;
watchEffect((onCleanup) => {
  const v = view.value;
  const sc = scroller.value;
  if (!v?.length || !sc) return;
  let dead = false;
  // 要素は DOM から直接集める(曲切り替え直後の古い参照を避ける)。描画が揃うまで待つ
  const build = () => {
    if (dead) return;
    const els = Array.from(sc.querySelectorAll<HTMLElement>("li.lyric-line"));
    if (els.length !== v.length || !els[0].isConnected || v.some((l, i) => l.text && !els[i].textContent?.includes(l.text.trim()))) return void requestAnimationFrame(build);
    const lines: LyricLine[] = v.map((l, i) => ({
      li: els[i],
      start: l.time,
      end: l.end,
      interlude: !l.text,
      dots: Array.from(els[i].querySelectorAll<HTMLElement>(".lyric-dots i")),
      group: els[i].querySelector<HTMLElement>(".lyric-dots"),
    }));
    animator = new LyricsAnimator(sc, lines, currentTime);
    animator.applyBlurs();
  };
  queueMicrotask(build);
  onCleanup(() => { dead = true; animator?.destroy(); animator = undefined; });
}, { flush: "post" });
watch(() => settings.lyricsBlur, () => animator?.applyBlurs());
// 曲が変わったら先頭へ戻す
watch(() => current.value?.id, () => scroller.value?.scrollTo({ top: 0 }));

const msg = "text-white/50 text-sm";
</script>

<template>
  <div ref="scroller" class="h-full overflow-y-auto overscroll-contain px-6 fade-y">
    <p v-if="!current" :class="msg" class="pt-8">曲を再生すると歌詞が表示されます</p>
    <p v-else-if="!settings.lyricsEnabled" :class="msg" class="pt-8">歌詞の取得がオフになっています。設定の「歌詞」から有効にできます。</p>
    <template v-else>
      <div v-if="res.loading.value" class="flex items-center gap-2 pt-8" :class="msg"><IconLoader2 :size="16" class="animate-spin" />取得中…</div>
      <p v-else-if="res.error.value" class="pt-8 text-sm text-accent">取得に失敗しました: {{ (res.error.value as Error)?.message ?? String(res.error.value) }}</p>
      <div v-else-if="!lyrics" class="flex flex-col items-center gap-2 mt-24 text-white/50"><IconMicrophone2Off :size="32" /><p class="text-sm">歌詞が見つかりません</p></div>
      <template v-else>
        <ul v-if="view" :key="current!.id" class="pt-12 pb-[45vh]">
          <li v-for="(line, i) in view" :key="i" class="lyric-line" :class="line.text ? '' : 'interlude'" @click="seek(line.time)">
            <span v-if="line.text" class="lyric-text">{{ line.text }}</span>
            <div v-else class="lyric-collapse">
              <span class="lyric-dots"><i /><i /><i /></span>
            </div>
          </li>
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

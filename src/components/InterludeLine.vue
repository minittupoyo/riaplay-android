<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { currentTime, seek } from "../player";

/**
 * 間奏（歌詞のない区間）の1行。ドットのアニメーションは再生位置に追従する必要があるが、
 * その更新をこのコンポーネントの中に閉じ込める。
 * 以前は LyricsView のテンプレートが t を読んでいたため、100ms ごとに歌詞全行の
 * VNode が作り直され、行の切り替わりと重なって描画が詰まっていた。
 * ここではアクティブな間奏の間だけ自分で時計を持ち、他の行は一切再描画しない。
 */
const props = defineProps<{
  time: number;
  end: number;
  active: boolean;
}>();

const CLOSE_AT = 0.45; // 終了のこの秒数前から閉じ始める

const t = ref(currentTime());
let timer = 0;
const start = () => {
  stop();
  t.value = currentTime();
  timer = window.setInterval(() => { t.value = currentTime(); }, 100);
};
const stop = () => clearInterval(timer);
watch(
  () => props.active,
  (a) => (a ? start() : stop()),
  { immediate: true },
);
onBeforeUnmount(stop);

const progress = computed(() => {
  if (props.end <= props.time) return 0;
  return Math.min(1, Math.max(0, (t.value - props.time) / (props.end - props.time)));
});
const closing = computed(() => props.active && props.end - t.value < CLOSE_AT);

const dotStyle = (n: number) => {
  if (!props.active) return undefined;
  const fill = Math.min(1, Math.max(0, progress.value * 3 - n));
  return { opacity: String(0.25 + 0.75 * fill), transform: `scale(${(0.7 + 0.3 * fill).toFixed(3)})` };
};
/** 全体: 点灯が済んだあとはゆっくり脈打ち、閉じるときは縮みながら消える */
const dotsStyle = computed(() => {
  if (!props.active) return { opacity: "0" };
  const remain = props.end - t.value;
  if (remain < CLOSE_AT) {
    const k = Math.max(0, remain / CLOSE_AT);
    return { opacity: String(k), transform: `scale(${(0.6 + 0.4 * k).toFixed(3)})` };
  }
  const breathe = 1 + 0.06 * Math.sin(t.value * 2.2);
  return { opacity: "1", transform: `scale(${breathe.toFixed(3)})` };
});
</script>

<template>
  <li
    class="lyric-line interlude"
    :class="[active ? 'active' : '', closing ? 'closing' : '']"
    @click="seek(time)"
  >
    <div class="lyric-collapse">
      <span class="lyric-dots" :style="dotsStyle">
        <i v-for="n in 3" :key="n" :style="dotStyle(n - 1)" />
      </span>
    </div>
  </li>
</template>

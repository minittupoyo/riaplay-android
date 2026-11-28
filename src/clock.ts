import { onBeforeUnmount, onMounted, ref } from "vue";
import { currentTime } from "./player";

/** 再生位置（秒）。表示されている間だけ、interval ごとに更新する（毎フレーム更新すると描画が重い） */
export function useClock(interval = 100) {
  const t = ref(currentTime());
  let timer = 0;
  onMounted(() => {
    t.value = currentTime();
    timer = window.setInterval(() => { t.value = currentTime(); }, interval);
  });
  onBeforeUnmount(() => clearInterval(timer));
  return t;
}

import { onBeforeUnmount, onMounted, ref } from "vue";
import { currentTime } from "./player";

/** 再生位置（秒）。描画に合わせて滑らかに更新される。使っているコンポーネントが表示されている間だけ動く */
export function useClock() {
  const t = ref(currentTime());
  let raf = 0;
  const tick = () => {
    const v = currentTime();
    if (Math.abs(v - t.value) > 0.001) t.value = v;
    raf = requestAnimationFrame(tick);
  };
  onMounted(() => { raf = requestAnimationFrame(tick); });
  onBeforeUnmount(() => cancelAnimationFrame(raf));
  return t;
}

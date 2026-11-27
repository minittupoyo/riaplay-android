import { onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";

export interface Resource<T> {
  data: Ref<T | undefined>;
  loading: Ref<boolean>;
  error: Ref<unknown>;
  refetch: () => void;
}

/**
 * 非同期の取得。deps が変わるたびに fetcher を呼ぶ。取得中も前回の値を保ち、古い結果は捨てる。
 * fetcher には前回の値が渡る（内容が同じなら同じ参照を返して、画面を作り直さないために使う）。
 * deps が false を返したときは取得しない
 */
export function useResource<T>(deps: () => unknown, fetcher: (old: T | undefined) => Promise<T>): Resource<T> {
  const data = shallowRef<T>();
  const loading = ref(false);
  const error = ref<unknown>(null);
  let token = 0;
  let stopped = false;
  const run = async () => {
    const my = ++token;
    loading.value = true;
    error.value = null;
    try {
      const v = await fetcher(data.value);
      if (my === token && !stopped) data.value = v;
    } catch (e) {
      if (my === token && !stopped) error.value = e;
    } finally {
      if (my === token && !stopped) loading.value = false;
    }
  };
  watch(deps, (d) => { if (d !== false) void run(); }, { immediate: true });
  onScopeDispose(() => { stopped = true; });
  return { data, loading, error, refetch: () => void run() };
}

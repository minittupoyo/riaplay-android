// Android の「戻る」操作（ジェスチャー・ボタン）を、画面の階層（詳細ページ・シート・ダイアログ）に結びつける。
// 階層を開くたびに history へ 1 件積み、戻る操作（popstate）で一番上の階層を閉じる。
// 何も積まれていない状態で戻ると、WebView がアプリを閉じる。
const closers: (() => void)[] = [];

try { history.replaceState({ d: 0 }, ""); } catch { /* 無視 */ }

/** 階層を開く。戻る操作で close が呼ばれる */
export function pushLayer(close: () => void) {
  closers.push(close);
  history.pushState({ d: closers.length }, "");
}

/** 画面側の操作（✕ボタンなど）で一番上の階層を閉じる。実際の後始末は popstate 経由で行う */
export function backLayer() {
  if (closers.length) history.back();
}

/** すべての階層を閉じて最初の画面へ戻る */
export function backAll() {
  if (closers.length) history.go(-closers.length);
}

export const layerDepth = () => closers.length;

window.addEventListener("popstate", (e) => {
  const d = (e.state as { d?: number } | null)?.d ?? 0;
  while (closers.length > d) closers.pop()!();
});

import { watch, type Ref } from "vue";

/**
 * open が true の間、戻る操作で閉じられる階層として登録する。
 * 画面側が open を false にしたときは history も 1 つ戻す（階層は後から開いたものから閉じる前提）
 */
export function useLayer(open: Ref<boolean>) {
  let pushed = false;
  watch(open, (o) => {
    if (o && !pushed) {
      pushed = true;
      pushLayer(() => { pushed = false; open.value = false; });
    } else if (!o && pushed) {
      pushed = false;
      backLayer();
    }
  });
}

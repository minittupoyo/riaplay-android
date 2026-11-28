import { fetch as httpFetch } from "@tauri-apps/plugin-http";

/** 再生中画面の背景用に、小さなジャケットを 1 回だけぼかした画像。実行時の CSS blur() は GPU が重い */
const SIZE = 96;
const cache = new Map<string, Promise<string | undefined>>();

async function load(url: string): Promise<Blob> {
  // サーバーの画像は CORS が無く canvas を汚すので、Rust 側の fetch で取る
  const res = url.startsWith("http://asset.localhost") ? await fetch(url) : await httpFetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.blob();
}

async function make(url: string): Promise<string> {
  const bmp = await createImageBitmap(await load(url));
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const ctx = c.getContext("2d")!;
  ctx.filter = "blur(4px) saturate(2.2) brightness(0.9)";
  // 端が透けないよう大きめに描く
  const pad = SIZE * 0.15;
  ctx.drawImage(bmp, -pad, -pad, SIZE + pad * 2, SIZE + pad * 2);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("toBlob failed");
  return URL.createObjectURL(blob);
}

/** ぼかし済み画像の URL（object URL）。作れなければ undefined */
export function blurredCover(url: string): Promise<string | undefined> {
  let p = cache.get(url);
  if (!p) {
    p = make(url).catch(() => undefined);
    cache.set(url, p);
    // 古いものから捨てる
    if (cache.size > 8) {
      const [oldKey, old] = cache.entries().next().value as [string, Promise<string | undefined>];
      cache.delete(oldKey);
      void old.then((u) => u && URL.revokeObjectURL(u));
    }
  }
  return p;
}

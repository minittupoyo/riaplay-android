import { computed, ref, shallowRef, watch } from "vue";
import { convertFileSrc } from "@tauri-apps/api/core";
import type { Song, SubsonicClient } from "./api";
import { settings } from "./settings";
import { createEngine, hasNativeAudio, type Engine } from "./engine";
import { downloadedPath, localCoverPath } from "./downloads";

export type RepeatMode = "off" | "all" | "one";

export const queue = shallowRef<Song[]>([]);
export const index = ref(-1);
export const playing = ref(false);
export const time = ref(0);
export const duration = ref(0);
export const shuffle = ref(localStorage.getItem("riaplay.shuffle") === "1");
export const repeat = ref<RepeatMode>((localStorage.getItem("riaplay.repeat") as RepeatMode) || "off");
export const volume = ref(Number(localStorage.getItem("riaplay.volume") ?? 1));
export const muted = ref(localStorage.getItem("riaplay.muted") === "1");
/** トランスコード中か（設定の最大ビットレートが有効）。load() で更新する */
export const isTranscoded = ref(false);
/** 再生に失敗した（読み込み・ネットワークのエラー）。次の曲を読み込むと消える */
export const playError = ref(false);

let client: SubsonicClient | null = null;

// シャッフル用: 再生済みインデックスと戻る用の履歴
const played = new Set<number>();
let history: number[] = [];

export const current = computed<Song | undefined>(() => queue.value[index.value]);

// トランスコード中のストリームは先頭からの相対時間になるので、シーク位置をずらして管理する
let offset = 0;
let transcoded = false;
// 位置はイベント（数回/秒）で届くので、その間は経過時間で補間する
let baseTime = 0;
let baseStamp = 0;
let stalled = false; // 読み込み・シーク待ち。この間は位置を進めない（歌詞が音より先に進まないように）
let finished = false; // キューの最後まで再生し終えて止まっている（再生ボタンで同じ曲を頭から鳴らし直す）
const setBase = (t: number) => { baseTime = t; baseStamp = performance.now(); time.value = t; };

let _engine: Engine | null = null;
function getEngine(): Engine {
  if (_engine) return _engine;
  return (_engine = createEngine(
    {
      position: (s) => setBase(offset + s),
      duration: (d) => { duration.value = transcoded ? current.value?.duration ?? d : d; },
      paused: (p) => { baseTime = currentTime(); baseStamp = performance.now(); playing.value = !p; },
      buffering: (b) => { baseTime = currentTime(); baseStamp = performance.now(); stalled = b; },
      ended: () => {
        const n = nextIndex(true);
        if (n < 0) { finished = true; playing.value = false; setBase(0); } else load(n);
      },
      error: () => { playing.value = false; playError.value = true; },
    },
    volume.value,
    muted.value,
  ));
}

function nextIndex(auto: boolean): number {
  const len = queue.value.length;
  const cur = index.value;
  if (!len) return -1;
  if (auto && repeat.value === "one") return cur;
  if (shuffle.value) {
    let cand = [...Array(len).keys()].filter((i) => !played.has(i));
    if (!cand.length) {
      if (repeat.value === "off") return -1;
      played.clear();
      played.add(cur);
      cand = [...Array(len).keys()].filter((i) => i !== cur);
      if (!cand.length) return cur;
    }
    return cand[Math.floor(Math.random() * cand.length)];
  }
  if (cur + 1 < len) return cur + 1;
  return repeat.value === "all" ? 0 : -1;
}

/** 直近の曲の切り替えが、どの操作によるものか。表示の切り替えアニメーションの向きに使う（それ以外は null） */
export type NavDirection = "next" | "prev";
export const lastNavDirection = ref<NavDirection | null>(null);

function load(i: number, record = true, dir: NavDirection | null = null) {
  const s = queue.value[i];
  if (!s || !client) return;
  lastNavDirection.value = dir;
  if (record && index.value >= 0 && index.value !== i) history.push(index.value);
  played.add(i);
  index.value = i;
  offset = 0;
  // ダウンロード済みの曲は、サーバーに繋がなくてもローカルのファイルから再生する（原音なのでトランスコードもしない）
  const local = client.serverId ? downloadedPath(client.serverId, s.id) : undefined;
  transcoded = !local && settings.maxBitRate > 0;
  isTranscoded.value = transcoded;
  playError.value = false;
  finished = false;
  stalled = true;
  setBase(0);
  duration.value = s.duration;
  playing.value = true;
  getEngine().load(local ? localFileUrl(local) : client.streamUrl(s.id));
}

// ネイティブのプレイヤーにはファイルの URL をそのまま渡す。WebView（<audio>）には asset プロトコルの URL にする
const localFileUrl = (path: string) => (hasNativeAudio() ? `file://${path}` : convertFileSrc(path));

export function playQueue(c: SubsonicClient, songs: Song[], start = 0) {
  client = c;
  played.clear();
  history = [];
  index.value = -1;
  queue.value = songs;
  load(start);
}

export const toggle = () => {
  if (!current.value) return;
  if (finished || playError.value) return load(index.value, false);
  const p = playing.value;
  // 基準時刻は、再生状態を切り替える前に取る
  baseTime = currentTime(); baseStamp = performance.now();
  playing.value = !p;
  getEngine().pause(p);
};

export function next() {
  const n = nextIndex(false);
  if (n >= 0) load(n, true, "next");
}

export function prev() {
  if (currentTime() > 3) {
    seek(0);
    return;
  }
  if (shuffle.value && history.length) load(history.pop()!, false, "prev");
  else if (!shuffle.value && index.value > 0) load(index.value - 1, true, "prev");
  else seek(0);
}

/** rAF から参照する、補間済みの現在位置（秒） */
export const currentTime = () => {
  const t = playing.value && !stalled ? baseTime + (performance.now() - baseStamp) / 1000 : baseTime;
  const d = duration.value;
  return d > 0 ? Math.min(t, d) : t;
};

export function seek(t: number) {
  const s = current.value;
  if (!s) return;
  scheduleSync();
  if (transcoded && client) {
    // サーバーは整数秒でしか頭出しできない（streamUrl が切り捨てる）。ストリームの先頭はその整数秒で、端数はストリーム内で合わせる
    offset = Math.floor(Math.max(0, t));
    setBase(Math.max(0, t));
    stalled = true;
    getEngine().load(client.streamUrl(s.id, offset), !playing.value, Math.max(0, t) - offset);
  } else {
    setBase(t);
    stalled = true;
    getEngine().seek(t);
  }
}

export function toggleShuffle() {
  const v = !shuffle.value;
  shuffle.value = v;
  localStorage.setItem("riaplay.shuffle", v ? "1" : "0");
  // 切り替え時点から「未再生」を数え直す
  played.clear();
  if (index.value >= 0) played.add(index.value);
}

export function cycleRepeat() {
  const v: RepeatMode = repeat.value === "off" ? "all" : repeat.value === "all" ? "one" : "off";
  repeat.value = v;
  localStorage.setItem("riaplay.repeat", v);
}

export function setVolume(v: number) {
  v = Math.min(1, Math.max(0, v));
  volume.value = v;
  localStorage.setItem("riaplay.volume", String(v));
  if (v > 0 && muted.value) toggleMute();
  getEngine().volume(v);
}

export function toggleMute() {
  const m = !muted.value;
  muted.value = m;
  localStorage.setItem("riaplay.muted", m ? "1" : "0");
  getEngine().mute(m);
}

// ---- キュー操作 ----
function remap(f: (i: number) => number | null) {
  const np = new Set<number>();
  played.forEach((i) => {
    const j = f(i);
    if (j !== null) np.add(j);
  });
  played.clear();
  np.forEach((x) => played.add(x));
  history = history.map(f).filter((x): x is number => x !== null);
}

export const jumpTo = (i: number) => load(i);

/** 現在の曲の直後に挿入する */
export function playNext(c: SubsonicClient, songs: Song[]) {
  if (!queue.value.length) return playQueue(c, songs, 0);
  client = c;
  const pos = index.value + 1;
  remap((i) => (i >= pos ? i + songs.length : i));
  queue.value = [...queue.value.slice(0, pos), ...songs, ...queue.value.slice(pos)];
}

/** キューの末尾に追加する */
export function enqueue(c: SubsonicClient, songs: Song[]) {
  if (!queue.value.length) return playQueue(c, songs, 0);
  client = c;
  queue.value = [...queue.value, ...songs];
}

export function clearQueue() {
  getEngine().stop();
  played.clear();
  history = [];
  queue.value = [];
  index.value = -1;
  playing.value = false;
  playError.value = false;
  time.value = 0;
  duration.value = 0;
}

export function removeFromQueue(i: number) {
  if (queue.value.length <= 1) return clearQueue();
  const wasCurrent = i === index.value;
  remap((j) => (j === i ? null : j > i ? j - 1 : j));
  queue.value = queue.value.filter((_, k) => k !== i);
  if (wasCurrent) load(Math.min(i, queue.value.length - 1), false);
  else if (i < index.value) index.value -= 1;
}

export function moveInQueue(from: number, to: number) {
  if (from === to) return;
  const f = (i: number) => {
    if (i === from) return to;
    if (from < to && i > from && i <= to) return i - 1;
    if (from > to && i >= to && i < from) return i + 1;
    return i;
  };
  const cur = index.value;
  remap(f);
  const a = [...queue.value];
  const [x] = a.splice(from, 1);
  a.splice(to, 0, x);
  queue.value = a;
  if (cur >= 0) index.value = f(cur);
}

// ---- OS 連携: 通知・ロック画面・ヘッドセットのボタン ----
// 音は WebView の <audio> が鳴らすが、Android のメディアセッションは WebView からは公開されない。
// そのため、ネイティブ側（MediaService）へ曲と再生状態を送り、そこからの操作を受け取る。

/** 通知・ロック画面・ヘッドセットなど、OS 側からの操作 */
function onMediaControl(e: { action: string; position?: number }) {
  switch (e.action) {
    case "play": if (!playing.value) toggle(); break;
    case "pause": case "stop": if (playing.value) toggle(); break;
    case "next": next(); break;
    case "previous": prev(); break;
    case "seek": if (e.position != null) seek(Math.min(Math.max(0, e.position), duration.value || Infinity)); break;
  }
}
(window as unknown as { __riaMediaControl: typeof onMediaControl }).__riaMediaControl = onMediaControl;

interface NativeMedia { update(json: string): void; clear(): void }
const native = (window as unknown as { AndroidMedia?: NativeMedia }).AndroidMedia;

/** いまの曲と再生状態をネイティブへ送る。位置は OS 側が再生速度で進めるので、状態が変わったときだけ送れば足りる */
function syncNative() {
  if (!native) return;
  const s = current.value;
  if (!s || !client) { native.clear(); return; }
  const local = s.coverArt ? localCoverPath(client.serverId, s.coverArt) : undefined;
  native.update(JSON.stringify({
    title: s.title,
    artist: s.artist,
    album: s.album,
    coverPath: local ?? null,
    coverUrl: !local && s.coverArt ? client.coverUrl(s.coverArt, 512) : null,
    duration: Math.round((duration.value || s.duration) * 1000),
    playing: playing.value,
    position: Math.round(currentTime() * 1000),
  }));
}
// 同じ瞬間に複数が変わる（曲の切り替えで current / duration / playing が続けて変わる）ので、まとめて 1 回送る
let syncQueued = false;
const scheduleSync = () => {
  if (syncQueued) return;
  syncQueued = true;
  queueMicrotask(() => { syncQueued = false; syncNative(); });
};
watch([current, playing, duration, isTranscoded], scheduleSync);

// ブラウザ（Chrome など）では Media Session API を使う
if (!native && "mediaSession" in navigator) {
  const ms = navigator.mediaSession;
  const on = (a: MediaSessionAction, h: MediaSessionActionHandler) => { try { ms.setActionHandler(a, h); } catch { /* 未対応の操作 */ } };
  on("play", () => onMediaControl({ action: "play" }));
  on("pause", () => onMediaControl({ action: "pause" }));
  on("stop", () => onMediaControl({ action: "pause" }));
  on("nexttrack", () => onMediaControl({ action: "next" }));
  on("previoustrack", () => onMediaControl({ action: "previous" }));
  on("seekto", (d) => { if (d.seekTime != null) onMediaControl({ action: "seek", position: d.seekTime }); });

  watch(current, (s) => {
    if (!s || !client) { ms.metadata = null; return; }
    const cover = s.coverArt ? client.coverUrl(s.coverArt, 512) : undefined;
    ms.metadata = new MediaMetadata({ title: s.title, artist: s.artist, album: s.album, artwork: cover ? [{ src: cover, sizes: "512x512" }] : [] });
  });
  watch([playing, current], () => { ms.playbackState = !current.value ? "none" : playing.value ? "playing" : "paused"; });
}

// 再生エンジン。1 本のストリームを鳴らすだけで、キューや UI は player.ts が持つ。
//  - Android アプリ: ネイティブの ExoPlayer（NativeAudio.kt）。WebView の <audio> は、24bit FLAC などのシークでノイズが出やすいため
//  - ブラウザ（開発用）: <audio>
//
// どちらも、開始・シーク・一時停止の前後に短い音量のフェードを入れている。
// 波形の途中から突然鳴らしたり止めたりすると、「ブチッ」というノイズ（ポップノイズ）が出るため。

export interface EngineEvents {
  position(secs: number): void;
  duration(secs: number): void;
  paused(paused: boolean): void;
  /** 読み込み・シーク待ちで、音がまだ出ていない間は true */
  buffering(b: boolean): void;
  ended(): void;
  error(message: string): void;
}

export interface Engine {
  /** startAt: 読み込み後に、ストリーム内でこの秒数まで進める（変換ストリームは整数秒でしか頭出しできないので、端数を合わせる） */
  load(url: string, paused?: boolean, startAt?: number): void;
  pause(paused: boolean): void;
  seek(secs: number): void;
  stop(): void;
  volume(v: number): void; // 0..1
  mute(m: boolean): void;
}

const FADE_IN_MS = 90;
const FADE_OUT_MS = 35;

function webEngine(ev: EngineEvents, volume: number, muted: boolean): Engine {
  // 起動時ではなく初回再生時に生成する（音声基盤が壊れていても画面は表示できるように）
  let a: HTMLAudioElement | null = null;
  let pendingStart = 0;

  // ---- フェード: 実際の音量 = ユーザーの音量 × level（0..1） ----
  let level = 1;
  let rampId = 0; // 新しい操作が来たら、進行中のフェードを打ち切る
  let gen = 0; // 公開メソッドの呼び出し世代。遅れて実行される処理が、古い操作の続きをしないように
  let fadeInPending = false;
  let fadeTimer = 0;
  const apply = () => { if (a) a.volume = Math.min(1, Math.max(0, volume * level)); };

  function ramp(to: number, ms: number): Promise<void> {
    const my = ++rampId;
    // 画面が見えていないときは、タイマーが間引かれてフェードが長引くので、即座に切り替える
    if (!a || ms <= 0 || document.hidden) { level = to; apply(); return Promise.resolve(); }
    const from = level;
    const t0 = performance.now();
    return new Promise((resolve) => {
      const step = () => {
        if (my !== rampId) return resolve();
        const k = Math.min(1, (performance.now() - t0) / ms);
        level = from + (to - from) * k;
        apply();
        if (k >= 1) resolve(); else setTimeout(step, 8);
      };
      step();
    });
  }
  /** 無音から始め、音が出始めたら fadeIn() で上げる。出始めないまま 2 秒たったら、音量が戻らなくならないよう上げる */
  const armFadeIn = () => {
    rampId++;
    level = 0;
    apply();
    fadeInPending = true;
    clearTimeout(fadeTimer);
    fadeTimer = window.setTimeout(fadeIn, 2000);
  };
  function fadeIn() {
    if (!fadeInPending) return;
    fadeInPending = false;
    clearTimeout(fadeTimer);
    void ramp(1, FADE_IN_MS);
  }
  const full = () => { rampId++; fadeInPending = false; clearTimeout(fadeTimer); level = 1; apply(); };

  const get = () => {
    if (a) return a;
    a = new Audio();
    a.preload = "auto";
    a.volume = volume;
    a.muted = muted;
    a.onplay = () => ev.paused(false);
    a.onpause = () => ev.paused(true);
    a.ontimeupdate = () => { if (pendingStart === 0) ev.position(a!.currentTime); }; // 頭出し前の 0 秒は伝えない
    a.ondurationchange = () => isFinite(a!.duration) && ev.duration(a!.duration);
    // 音が実際に出ているときだけ、再生位置を進める（待ち状態を伝える）
    a.onloadstart = () => ev.buffering(true);
    a.onwaiting = () => ev.buffering(true);
    a.onseeking = () => ev.buffering(true);
    a.onplaying = () => { ev.buffering(false); fadeIn(); };
    a.onseeked = () => {
      if (a!.readyState < 3) return;
      ev.buffering(false);
      if (a!.paused) full(); else fadeIn();
    };
    a.oncanplay = () => {
      if (pendingStart > 0) {
        const t = pendingStart;
        pendingStart = 0;
        a!.currentTime = t; // 読み込み済みの範囲内なので、すぐ動く。動かなければ 0 のまま進み、位置は正しく報告される
        ev.position(a!.currentTime);
      }
      if (!a!.seeking) ev.buffering(false);
    };
    a.onended = () => ev.ended();
    a.onerror = () => ev.error("再生できませんでした");
    return a;
  };

  return {
    load(url, paused = false, startAt = 0) {
      const el = get();
      const my = ++gen;
      const start = () => {
        pendingStart = startAt > 0.05 ? startAt : 0;
        if (paused) full(); else armFadeIn();
        el.src = url;
        if (!paused) el.play().catch(() => {});
      };
      // 鳴っている最中に読み込み直す（曲送り・変換ストリームのシーク）ときは、先に音を下げてから切り替える
      if (!el.paused && !el.ended && el.currentSrc) void ramp(0, FADE_OUT_MS).then(() => { if (my === gen) start(); });
      else start();
    },
    pause(p) {
      const el = get();
      const my = ++gen;
      if (p) {
        // 少し下げてから止める
        void ramp(0, FADE_OUT_MS).then(() => { if (my === gen) { el.pause(); full(); } });
      } else {
        armFadeIn();
        el.play().catch(() => {});
      }
    },
    seek(t) {
      const el = get();
      const my = ++gen;
      if (el.paused) { el.currentTime = t; return; }
      void ramp(0, FADE_OUT_MS).then(() => {
        if (my !== gen) return;
        armFadeIn(); // 飛んだ先で音が出始めたら上げる
        el.currentTime = t;
      });
    },
    stop() {
      gen++;
      if (a) { a.pause(); a.removeAttribute("src"); a.load(); full(); }
    },
    volume(v) { volume = v; apply(); },
    mute(m) { muted = m; if (a) a.muted = m; },
  };
}

// ---- ネイティブ（Android の ExoPlayer）。命令は window.AndroidAudio へ、状態は window.__riaAudio へ届く ----
interface NativeAudioApi {
  load(url: string, paused: boolean, startAt: number): void;
  pause(paused: boolean): void;
  seek(secs: number): void;
  stop(): void;
  setVolume(v: number): void;
  setMuted(m: boolean): void;
}
const nativeApi = (): NativeAudioApi | undefined => (window as unknown as { AndroidAudio?: NativeAudioApi }).AndroidAudio;

/** ネイティブのプレイヤーを使えるか（ローカルファイルを渡すときの URL の形が変わる） */
export const hasNativeAudio = () => !!nativeApi();

function nativeEngine(api: NativeAudioApi, ev: EngineEvents, volume: number, muted: boolean): Engine {
  (window as unknown as { __riaAudio: (m: { e: string; v?: unknown }) => void }).__riaAudio = (m) => {
    switch (m.e) {
      case "position": ev.position(m.v as number); break;
      case "duration": ev.duration(m.v as number); break;
      case "paused": ev.paused(m.v as boolean); break;
      case "buffering": ev.buffering(m.v as boolean); break;
      case "ended": ev.ended(); break;
      case "error": ev.error("再生できませんでした"); break;
    }
  };
  api.setVolume(volume);
  api.setMuted(muted);
  return {
    load: (url, paused = false, startAt = 0) => api.load(url, paused, startAt),
    pause: (p) => api.pause(p),
    seek: (t) => api.seek(t),
    stop: () => api.stop(),
    volume: (v) => api.setVolume(v),
    mute: (m) => api.setMuted(m),
  };
}

export function createEngine(ev: EngineEvents, volume: number, muted: boolean): Engine {
  const api = nativeApi();
  return api ? nativeEngine(api, ev, volume, muted) : webEngine(ev, volume, muted);
}

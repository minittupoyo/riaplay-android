/**
 * 同期歌詞のアニメーション制御。
 * - 再生位置から各行を idle / active / sung に分類（判定は次の行の境目に合わせたタイマーで行い、スクロール追従の間だけ rAF）
 * - 現在行からの距離に応じたぼかし
 * - 現在行が中央に来るようスクロール。スクロール自体は一瞬で行い、各行を元の位置から動かして時間差（現在行が先、後ろの行ほど遅れる）で収める
 *   （手動操作中は自動追従を止め、止まって 0.75 秒後に復帰）
 * - 無言行（間奏）は、その行に来たときだけ 3 つのドットで進行を表示（WAAPI で出現・点灯・消滅、行の高さも滑らかに開閉）
 */

import { BLUR_STEPS, motionReduced, settings } from "./settings";
import { animate } from "./motion";

const BLUR_MAX_DISTANCE = 4;
const BLUR_ABOVE = 6; // これより外の行は filter を付けない(レイヤーを増やさない)
const BLUR_BELOW = 12;
const RESUME_AFTER = 750; // ms
const SCROLL_MS = 700; // 各行が定位置に収まるまでの時間
const STAGGER_MS = 55; // 現在行から 1 行離れるごとの遅れ
const STAGGER_MAX = 8; // 遅れを付ける行数の上限
const SCROLL_EASE = "cubic-bezier(.3,.7,.2,1)";
const LEAD = 0.15; // 再生位置の通知遅れ・音声出力の遅れの補正として、この秒数だけ先を現在位置とみなす
const BACK_TOLERANCE = 0.5; // 再生位置がこの秒数未満だけ戻ったときは、ゆらぎとみなして無視する
const BACK_HOLD_MS = 600; // 無視する最長の時間(一時停止中のシークで固まらないように)
const POLL_MS = 50; // 判定の最長の間隔(シーク・一時停止・位置イベントの補正を拾う)
const INTERLUDE_SYNC_MS = 250; // 間奏ドットを再生位置に合わせ直す間隔
const INTERLUDE_DRIFT_MS = 120; // これ以上ずれたときだけ合わせ直す
const INTERLUDE_EXIT = 0.4; // 間奏の終了の何秒前から消え始める（行も同時に閉じ始める）

export interface LyricLine {
  li: HTMLElement;
  start: number;
  end: number;
  interlude: boolean;
  dots: HTMLElement[];
  group: HTMLElement | null;
}

type State = "idle" | "active" | "sung";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class LyricsAnimator {
  private raf = 0;
  private wake = 0;
  private lastT = 0;
  private holdSince = 0;
  private active = -2; // 未初期化
  private lastActive = 0;
  private states: State[];
  private blurs: number[];
  private dotAnims = new Map<number, Animation[]>(); // 間奏ドットの点灯(間奏の長さに合わせた 1 本の動き)
  private groupAnims: Animation[] = []; // 間奏ドット全体の出現・消滅
  private syncNow = 0;
  private syncT = 0;
  private settleUntil = 0;
  private closing = false; // 間奏が閉じ始めている（スクロール先を次の行にする）
  private first = true;

  private blocked = false;
  private userIdle = false;
  private timer = 0;
  private ignoreScrollUntil = 0;
  private shifts: (Animation | undefined)[];

  constructor(private scroller: HTMLElement, private lines: LyricLine[], private getTime: () => number) {
    this.states = lines.map(() => "idle");
    this.blurs = lines.map(() => -1);
    this.shifts = lines.map(() => undefined);
    scroller.addEventListener("wheel", this.onUser, { passive: true });
    scroller.addEventListener("touchstart", this.onUser, { passive: true });
    scroller.addEventListener("pointerdown", this.onUser);
    scroller.addEventListener("scroll", this.onScroll, { passive: true });
    scroller.classList.add("lyric-scroll");
    this.raf = requestAnimationFrame(this.tick);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.wake);
    this.shifts.forEach((a) => a?.cancel());
    for (const i of [...this.dotAnims.keys()]) this.stopInterlude(i);
    clearTimeout(this.timer);
    this.scroller.removeEventListener("wheel", this.onUser);
    this.scroller.removeEventListener("touchstart", this.onUser);
    this.scroller.removeEventListener("pointerdown", this.onUser);
    this.scroller.removeEventListener("scroll", this.onScroll);
    this.scroller.classList.remove("user-scrolling");
  }

  // ---- ユーザー操作 ----
  private onScroll = () => {
    if (performance.now() < this.ignoreScrollUntil) return; // 自分のスクロールは無視
    this.onUser();
  };
  private onUser = () => {
    if (!this.blocked) {
      this.blocked = true;
      this.scroller.classList.add("user-scrolling"); // ぼかしを解除
    }
    this.userIdle = false;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.userIdle = true;
      this.scrollToActive(false);
    }, RESUME_AFTER);
  };
  private unblock() {
    this.blocked = false;
    this.scroller.classList.remove("user-scrolling");
  }

  // ---- メインループ ----
  /**
   * 常時の rAF ループは、動いているアニメーションがあるとフレームごとに描画全体(スタイル・Paint・Layerize)を走らせて重い。
   * 通常は次の判定が必要な時刻にだけ起き、スクロール追従の間だけ rAF にする
   */
  private tick = (now: number) => {
    this.run(now);
    this.schedule(now);
  };
  private onWake = () => this.tick(performance.now());

  private schedule(now: number) {
    this.raf = 0;
    clearTimeout(this.wake);
    if (now < this.settleUntil && !this.blocked) {
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    this.wake = window.setTimeout(this.onWake, this.nextWait());
  }

  /** 次の行の開始・現在行の終了・間奏の閉じ始めのうち、最も近い時刻まで(上限 POLL_MS) */
  private nextWait(): number {
    const t = this.lastT, a = this.active;
    let wait = POLL_MS;
    const upto = (at: number) => { wait = Math.min(wait, (at - t) * 1000); };
    const next = a >= 0 ? a + 1 : this.lines.findIndex((l) => l.start > t);
    if (next >= 0 && next < this.lines.length) upto(this.lines[next].start);
    if (a >= 0) {
      upto(this.lines[a].end);
      if (this.lines[a].interlude && !this.closing) upto(this.lines[a].end - INTERLUDE_EXIT);
    }
    return clamp(wait, 4, POLL_MS);
  }

  private run = (now: number) => {
    // 位置イベントの補正で時刻が少し戻ると、行が「進んですぐ戻る」ので、小さな巻き戻りは保持する
    const raw = this.getTime() + LEAD;
    let t = raw;
    if (raw < this.lastT && this.lastT - raw < BACK_TOLERANCE) {
      this.holdSince ||= now;
      if (now - this.holdSince < BACK_HOLD_MS) t = this.lastT;
    } else this.holdSince = 0;
    const jumped = Math.abs(t - this.lastT) > 1.5; // シーク
    this.lastT = t;
    const immediate = this.first || jumped;

    const a = this.findActive(t);
    if (a !== this.active || immediate) {
      this.setActive(a, t);
      this.settleUntil = now + 600; // 間奏行の高さが開閉し終えるまで、スクロール先を追従させる
      this.scrollToActive(this.first);
      this.first = false;
    }
    if (now < this.settleUntil && !this.blocked) this.retarget();
    if (a >= 0 && this.lines[a].interlude) this.updateInterlude(a, t, now);
  };

  private findActive(t: number): number {
    let lo = 0, hi = this.lines.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.lines[mid].start <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans >= 0 && t < this.lines[ans].end ? ans : -1;
  }

  private setActive(a: number, t: number) {
    this.active = a;
    this.closing = false;
    if (a >= 0) this.lastActive = a;
    for (let i = 0; i < this.lines.length; i++) {
      const line = this.lines[i];
      const st: State = i === a ? "active" : a >= 0 ? (i < a ? "sung" : "idle") : t >= line.start ? "sung" : "idle";
      if (st !== this.states[i]) {
        const old = this.states[i];
        line.li.classList.toggle("active", st === "active");
        line.li.classList.toggle("sung", st === "sung");
        this.states[i] = st;
        if (old === "active") {
          if (line.interlude) this.stopInterlude(i);
        }
        if (st === "active" && line.interlude) this.startInterlude(i, t);
      }
    }
    this.applyBlurs();
  }

  /** 現在行からの距離でぼかす（強さは設定による） */
  applyBlurs() {
    const step = motionReduced() ? 0 : BLUR_STEPS[settings.lyricsBlur];
    const ref = this.active >= 0 ? this.active : this.lastActive;
    for (let i = 0; i < this.lines.length; i++) {
      // これから歌う行は一定のぼかしにする(段階的だと行が進むたびに先の行が光って見える)
      const dist = i > ref ? 2 : Math.min(ref - i, BLUR_MAX_DISTANCE);
      const inRange = i >= ref - BLUR_ABOVE && i <= ref + BLUR_BELOW;
      const blur = this.lines[i].interlude || !inRange ? 0 : dist * step;
      if (blur !== this.blurs[i]) {
        this.blurs[i] = blur;
        this.applyFilter(i);
      }
    }
  }

  /** ぼかし不要な行には filter を付けない(レイヤーが増えて重くなる) */
  private applyFilter(i: number) {
    const b = this.blurs[i];
    this.lines[i].li.style.filter = b > 0.01 ? `blur(${b}px)` : "none";
  }

  /**
   * 間奏: ドットの点灯・出現・消滅は WAAPI(コンポジタで動く)に任せる。
   * 毎フレーム JS でスタイルを書くと、再計算がフレームごとに走って重い
   */
  private startInterlude(i: number, t: number) {
    this.stopInterlude(i);
    const line = this.lines[i];
    line.li.classList.remove("closing");
    const dur = Math.max((line.end - line.start) * 1000, 1);
    const at = clamp((t - line.start) * 1000, 0, dur);
    const low = { opacity: 0.3, transform: "scale(0.75)" };
    const high = { opacity: 1, transform: "scale(1)" };
    // k 番目のドットは、間奏の k/3 から (k+1)/3 の間で点灯する
    const dots = line.dots.map((d, k) => {
      const a = d.animate(
        [{ ...low, offset: 0 }, { ...low, offset: k / 3, easing: SCROLL_EASE }, { ...high, offset: (k + 1) / 3 }, { ...high, offset: 1 }],
        { duration: dur, fill: "both", easing: "linear" },
      );
      a.currentTime = at;
      return a;
    });
    this.dotAnims.set(i, dots);
    if (line.group) {
      const g = animate(line.group, [{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "scale(1)" }], { duration: 450, easing: "cubic-bezier(.2,.9,.3,1.15)", fill: "forwards" });
      if (at > 450) g.finish(); // 途中へのシークは、出現済みの状態から始める
      this.groupAnims.push(g);
    }
    this.syncNow = 0;
  }

  /** 終わり際の消滅(拡大しながら透明に)と、再生位置とのずれの補正。再生が止まったらドットも止める */
  private updateInterlude(i: number, t: number, now: number) {
    const line = this.lines[i];
    if (!this.closing && line.end - t < INTERLUDE_EXIT) {
      // ドットのフェードアウトと同時に行を閉じ、スクロールも次の行へ向かわせる
      this.closing = true;
      line.li.classList.add("closing");
      if (line.group) this.groupAnims.push(animate(line.group, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.25)" }], { duration: INTERLUDE_EXIT * 1000, easing: "ease-out", fill: "forwards" }));
      this.settleUntil = now + 700;
    }
    if (now - this.syncNow < INTERLUDE_SYNC_MS) return;
    const advancing = this.syncNow === 0 || (t - this.syncT) * 1000 > (now - this.syncNow) * 0.5;
    this.syncNow = now;
    this.syncT = t;
    const want = clamp((t - line.start) * 1000, 0, Math.max((line.end - line.start) * 1000, 1));
    for (const a of this.dotAnims.get(i) ?? []) {
      if (Math.abs(Number(a.currentTime) - want) > INTERLUDE_DRIFT_MS) a.currentTime = want;
      if (advancing && a.playState === "paused") a.play();
      else if (!advancing && a.playState === "running") a.pause();
    }
  }

  private stopInterlude(i: number) {
    this.dotAnims.get(i)?.forEach((a) => a.cancel());
    this.dotAnims.delete(i);
    this.groupAnims.forEach((a) => a.cancel());
    this.groupAnims = [];
  }

  // ---- スクロール ----
  private inView(el: HTMLElement) {
    const s = this.scroller.getBoundingClientRect(), e = el.getBoundingClientRect();
    return e.bottom > s.top && e.top < s.bottom;
  }

  /** 現在行を中央に置くスクロール位置（全行終了後は末尾、開始前は先頭） */
  private computeTarget(): number {
    // 間奏が閉じ始めたら、中心にする行は次の行
    const focus = this.closing ? Math.min(this.active + 1, this.lines.length - 1) : this.active;
    const line = focus >= 0 ? this.lines[focus] : undefined;
    const max = Math.max(0, this.scroller.scrollHeight - this.scroller.clientHeight);
    let to: number;
    if (line) {
      const sr = this.scroller.getBoundingClientRect(), er = line.li.getBoundingClientRect();
      // 時間差アニメーション中の ty は見た目だけのずれなので、レイアウト上の位置から外して測る
      to = this.scroller.scrollTop + (er.top - this.shiftOf(line.li) - sr.top) - this.scroller.clientHeight / 2 + er.height / 2;
    } else {
      to = this.states[0] === "sung" ? max : 0;
    }
    return clamp(to, 0, max);
  }

  /** 行の高さが変わったあとに、現在行を中央へ取り直す（動かさずに即座に） */
  relayout() {
    this.shifts.forEach((a) => a?.cancel());
    this.scrollToActive(true);
  }

  private scrollToActive(instant: boolean) {
    const line = this.active >= 0 ? this.lines[this.active] : undefined;
    if (this.blocked) {
      // 手動スクロール中。止まって一定時間後、かつ現在行が見えているときだけ復帰する
      if (!this.userIdle || !line || !this.inView(line.li)) return;
      this.unblock();
    }
    this.scrollTo(this.computeTarget(), !instant);
  }

  /** 間奏行などの高さが変化している間、スクロール先を追従させる（各行の動きは既存の時間差に任せる） */
  private retarget() {
    this.scrollTo(this.computeTarget(), false);
  }

  /** 現在の ty（時間差アニメーションで付いている見た目のずれ）。レイアウトには影響しない */
  private shiftOf(el: HTMLElement) {
    const t = getComputedStyle(el).transform;
    return t && t !== "none" ? new DOMMatrixReadOnly(t).m42 : 0;
  }

  /** スクロールは即座に行い、見えている行を元の位置から時間差で定位置へ動かす */
  private scrollTo(to: number, staggered: boolean) {
    const d = to - this.scroller.scrollTop;
    if (Math.abs(d) < 1) return;
    const sr = this.scroller.getBoundingClientRect();
    if (!staggered || motionReduced() || Math.abs(d) >= sr.height * 1.5) return this.setScrollTop(to); // 追従中・大きく飛ぶときは動かさずに切り替える
    // スクロールで layout が変わる前に、動いている行の現在のずれを読み取り、そこから繋ぐ
    const starts = this.shifts.map((a, i) => (a ? this.shiftOf(this.lines[i].li) : 0));
    this.setScrollTop(to);
    this.shifts.forEach((a) => a?.cancel());
    const ref = this.active >= 0 ? this.active : this.lastActive;
    const lo = sr.top - 40, hi = sr.bottom + 40;
    this.lines.forEach((l, i) => {
      const r = l.li.getBoundingClientRect(); // 定位置（アニメーションは取り消し済み）
      const visible = (r.bottom > lo && r.top < hi) || (r.bottom + d > lo && r.top + d < hi); // 動かす前か後に見える行
      if (!visible) { this.shifts[i] = undefined; return; }
      // 進む向きに対して、現在行が先頭で、その後ろの行ほど遅れて動く
      const lag = d > 0 ? Math.max(0, i - ref) : Math.max(0, ref - i);
      this.shifts[i] = animate(l.li, [{ transform: `translateY(${d + starts[i]}px)` }, { transform: "none" }], {
        duration: SCROLL_MS,
        delay: Math.min(lag, STAGGER_MAX) * STAGGER_MS,
        easing: SCROLL_EASE,
      });
    });
  }

  private setScrollTop(y: number) {
    this.ignoreScrollUntil = performance.now() + 80;
    this.scroller.scrollTop = y;
  }
}

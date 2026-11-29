import { motionReduced } from "./settings";

/** Web Animations API の共通ヘルパー。動きを抑える設定のときは即座に終える */
export const EASE = "cubic-bezier(.2,.8,.2,1)";

export function animate(el: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions = {}): Animation {
  const duration = motionReduced() ? 1 : (options.duration as number) ?? 250;
  return el.animate(keyframes, { easing: EASE, fill: "backwards", ...options, duration });
}

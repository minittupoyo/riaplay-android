import { ref } from "vue";

/** 画面下に一時的に出す通知（トースト） */
export interface Toast {
  id: number;
  message: string;
  kind: "info" | "error";
  leaving: boolean;
}

const LEAVE_MS = 220;
export const toasts = ref<Toast[]>([]);
let seq = 0;

export function dismissToast(id: number) {
  const t = toasts.value.find((x) => x.id === id);
  if (!t || t.leaving) return;
  t.leaving = true;
  setTimeout(() => (toasts.value = toasts.value.filter((x) => x.id !== id)), LEAVE_MS);
}

export function toast(message: string, kind: Toast["kind"] = "info", ms = 2800) {
  const id = ++seq;
  toasts.value = [...toasts.value.slice(-2), { id, message, kind, leaving: false }]; // 溜まりすぎないよう、新しい 3 件まで
  setTimeout(() => dismissToast(id), ms);
}

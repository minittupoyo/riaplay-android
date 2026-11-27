import { ref, shallowRef } from "vue";
import type { Song, SubsonicClient } from "./api";

// プレイリスト一覧の再取得トリガー
export const playlistVersion = ref(0);
export const bumpPlaylists = () => { playlistVersion.value++; };

// ライブラリの再読み込み（手動ボタン・定期実行）。値が変わるたびに、一覧などの取得し直しが走る
export const libraryVersion = ref(0);
export const reloadLibrary = () => { libraryVersion.value++; };

/**
 * 再読み込み用の取得。内容が前回と同じなら前回の値をそのまま返し、画面を作り直さない
 * （カバー画像のちらつきや、スクロール位置のずれを避ける）。
 * 取得し直しに失敗したときは、前回の値を保つ。初回の失敗はそのまま投げる
 */
export async function refreshed<T>(old: T | undefined, fetch: () => Promise<T>): Promise<T> {
  try {
    const next = await fetch();
    return old !== undefined && JSON.stringify(old) === JSON.stringify(next) ? old : next;
  } catch (e) {
    if (old !== undefined) return old;
    throw e;
  }
}

// ---- 再生中画面（全画面のシート） ----
export const nowPlayingOpen = ref(false);

// ---- 曲のメニュー（ボトムシート） ----
export interface SongMenuSpec {
  client: SubsonicClient;
  title?: string;
  songs: () => Song[] | Promise<Song[]>;
  /** 一覧からの削除など、その画面だけの操作 */
  onRemove?: { label: string; run: () => void };
}
export const songMenu = shallowRef<SongMenuSpec | null>(null);

// ---- プレイリスト作成ダイアログ。songs を渡すと、作成と同時にその曲を追加する ----
export interface CreatePlaylistRequest { songs?: () => Song[] | Promise<Song[]> }
export const createDialog = ref<CreatePlaylistRequest | null>(null);

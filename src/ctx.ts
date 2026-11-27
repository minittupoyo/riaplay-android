import type { InjectionKey } from "vue";
import type { SubsonicClient } from "./api";

/** ライブラリ画面が配下のページへ渡す、接続中のクライアントと画面遷移 */
export interface LibCtx {
  client: SubsonicClient;
  offline: boolean;
  openAlbum(id: string): void;
  openArtist(id: string): void;
  openPlaylist(id: string): void;
  /** 一覧の先頭に戻したい階層を 1 つ戻る */
  back(): void;
  /** 戻り先のない最初の階層か（オフライン起動時のダウンロード画面） */
  readonly isRoot: boolean;
}

export const libKey: InjectionKey<LibCtx> = Symbol("lib");

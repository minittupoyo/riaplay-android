import { computed, ref } from "vue";
import type { Album, Artist, Song, SubsonicClient } from "./api";

export type FavKind = "song" | "album" | "artist";
type Item = Song | Album | Artist;

export const favSongs = ref<Song[]>([]);
export const favAlbums = ref<Album[]>([]);
export const favArtists = ref<Artist[]>([]);

const ids = {
  song: computed(() => new Set(favSongs.value.map((x) => x.id))),
  album: computed(() => new Set(favAlbums.value.map((x) => x.id))),
  artist: computed(() => new Set(favArtists.value.map((x) => x.id))),
};

export const isFav = (kind: FavKind, id: string) => ids[kind].value.has(id);

export function clearFavorites() {
  favSongs.value = [];
  favAlbums.value = [];
  favArtists.value = [];
}

export async function loadFavorites(c: SubsonicClient) {
  const s = await c.getStarred();
  favSongs.value = s.songs;
  favAlbums.value = s.albums;
  favArtists.value = s.artists;
}

/** 楽観的に切り替え、失敗したらサーバーの状態に戻す */
export async function toggleFav(c: SubsonicClient, kind: FavKind, item: Item) {
  const on = !isFav(kind, item.id);
  const apply = <T extends { id: string }>(r: { value: T[] }) => {
    r.value = on ? [item as unknown as T, ...r.value.filter((x) => x.id !== item.id)] : r.value.filter((x) => x.id !== item.id);
  };
  if (kind === "song") apply<Song>(favSongs);
  else if (kind === "album") apply<Album>(favAlbums);
  else apply<Artist>(favArtists);
  try {
    await c.setStar(kind, item.id, on);
  } catch {
    loadFavorites(c).catch(() => {});
  }
}

import { ref } from "vue";
import { secretDelete, secretGet, secretSet } from "./secrets";

/** 登録済みの Navidrome サーバー（複数登録可）。パスワードは含まない（アプリ専用ストレージに保存） */
export interface Server {
  id: string;
  name: string;
  url: string;
  username: string;
  /** true: パスワードを端末に保存する / false: このセッション中だけメモリに保持 */
  remember: boolean;
}
export interface ServerInput {
  name: string;
  url: string;
  username: string;
  password: string;
  remember: boolean;
}

const LIST_KEY = "riaplay.servers";
const ACTIVE_KEY = "riaplay.activeServer";
const secretKey = (id: string) => `server:${id}`;

export const normalizeUrl = (u: string) => u.trim().replace(/\/+$/, "");
export const hostOf = (u: string) => {
  try { return new URL(u).host; } catch { return u; }
};

function load(): Server[] {
  try {
    const v = JSON.parse(localStorage.getItem(LIST_KEY) ?? "null");
    if (Array.isArray(v)) return v.map((s) => ({ remember: true, ...s }));
  } catch { /* 破損していたら空から */ }
  return [];
}

export const servers = ref<Server[]>(load());
const initialActive = localStorage.getItem(ACTIVE_KEY);
export const activeId = ref<string | null>(
  servers.value.some((s) => s.id === initialActive) ? initialActive : (servers.value[0]?.id ?? null),
);

const persist = () => {
  localStorage.setItem(LIST_KEY, JSON.stringify(servers.value));
  if (activeId.value) localStorage.setItem(ACTIVE_KEY, activeId.value);
  else localStorage.removeItem(ACTIVE_KEY);
};

// 「保存しない」サーバーのパスワードと、取得済みのキャッシュ（メモリのみ）
const memory = new Map<string, string>();

/** パスワードを返す。無ければ null（保存されていない） */
export async function getPassword(id: string): Promise<string | null> {
  const m = memory.get(id);
  if (m !== undefined) return m;
  const s = servers.value.find((x) => x.id === id);
  if (!s?.remember) return null;
  const v = await secretGet(secretKey(id));
  if (v !== null) memory.set(id, v);
  return v;
}

const toServer = (id: string, v: ServerInput): Server => ({
  id,
  name: v.name.trim() || hostOf(v.url),
  url: normalizeUrl(v.url),
  username: v.username,
  remember: v.remember,
});

/** 保存に失敗したら例外を投げる（その場合サーバーは追加されない） */
export async function addServer(v: ServerInput): Promise<Server> {
  const s = toServer(crypto.randomUUID(), v);
  if (v.remember) await secretSet(secretKey(s.id), v.password);
  memory.set(s.id, v.password);
  servers.value = [...servers.value, s];
  persist();
  return s;
}

/** password が空なら既存のパスワードを保つ */
export async function updateServer(id: string, v: ServerInput): Promise<void> {
  const password = v.password || (await getPassword(id)) || "";
  if (v.remember) await secretSet(secretKey(id), password);
  else await secretDelete(secretKey(id)).catch(() => {});
  memory.set(id, password);
  servers.value = servers.value.map((s) => (s.id === id ? toServer(id, { ...v, password }) : s));
  persist();
}

export async function removeServer(id: string): Promise<void> {
  memory.delete(id);
  servers.value = servers.value.filter((s) => s.id !== id);
  if (activeId.value === id) activeId.value = servers.value[0]?.id ?? null;
  persist();
  await secretDelete(secretKey(id)).catch((e) => console.warn("保存したパスワードを削除できませんでした:", e));
}

export function setActive(id: string) {
  if (!servers.value.some((s) => s.id === id)) return;
  activeId.value = id;
  persist();
}

// サーバーの追加・編集ダイアログ
export type ServerDialogState = { mode: "add" } | { mode: "edit"; id: string } | null;
export const serverDialog = ref<ServerDialogState>(null);

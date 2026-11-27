<script setup lang="ts">
// サーバーの接続情報フォーム（初回の接続画面とサーバーの追加・編集で共通）
import { computed, ref } from "vue";
import { IconAlertCircle, IconLoader2 } from "@tabler/icons-vue";
import { NetworkError, SubsonicClient } from "../api";
import { getPassword, type Server, type ServerInput } from "../servers";

const props = defineProps<{
  /** 編集するサーバー。省略すると新規 */
  server?: Server;
  submitLabel: string;
  onSubmit: (v: ServerInput) => Promise<void>;
}>();

const name = ref(props.server?.name ?? "");
const url = ref(props.server?.url ?? "");
const username = ref(props.server?.username ?? "");
const password = ref("");
const remember = ref(props.server?.remember ?? true);
const busy = ref(false);
const typing = ref(false); // 入力中はキーボードで隠れないよう、下に余白を足す
const onFocusIn = (e: FocusEvent) => {
  typing.value = true;
  const el = e.target as HTMLElement;
  setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 350);
};
const onFocusOut = () => { setTimeout(() => { if (!document.activeElement || !(document.activeElement as HTMLElement).closest("form")) typing.value = false; }, 100); };
const error = ref("");
const editing = computed(() => !!props.server);

/** 入力された URL を整える。末尾の /app や /rest は取り除く */
const clean = (u: string) => u.trim().replace(/\/+$/, "").replace(/\/(app|rest)(\/.*)?$/i, "");

const submit = async () => {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const raw = clean(url.value);
    if (!raw) throw new Error("サーバーの URL を入力してください");
    if (!username.value.trim()) throw new Error("ユーザー名を入力してください");
    if (!password.value && !props.server) throw new Error("パスワードを入力してください");
    const v: ServerInput = { name: name.value, url: raw, username: username.value.trim(), password: password.value, remember: remember.value };
    // 保存前に接続できるか確かめる。編集でパスワードが空なら、いまのパスワードで確かめる
    const pw = v.password || (props.server ? (await getPassword(props.server.id)) ?? "" : "");
    // http:// か https:// を省略したときは、https → http の順に試す
    const candidates = /^https?:\/\//i.test(raw) ? [raw] : [`https://${raw}`, `http://${raw}`];
    let lastErr: unknown;
    let ok = false;
    for (const c of candidates) {
      try {
        await new SubsonicClient({ url: c, username: v.username, password: pw }).ping();
        v.url = c;
        ok = true;
        break;
      } catch (e) {
        lastErr = e;
        if (!(e instanceof NetworkError)) break; // 届いたうえでの失敗（認証エラーなど）は、別の scheme を試しても同じ
      }
    }
    if (!ok) throw lastErr;
    await props.onSubmit(v);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    error.value = e instanceof NetworkError ? `サーバーに接続できませんでした（${msg}）。URL・ポート・ネットワーク、自己署名証明書でないかを確認してください。` : msg;
  } finally {
    busy.value = false;
  }
};

const field = "w-full rounded-xl bg-white/10 px-4 py-3 outline-none placeholder:text-white/35 focus:ring-2 focus:ring-accent/70";
</script>

<template>
  <form class="flex flex-col gap-3" novalidate @submit.prevent="submit" @focusin="onFocusIn" @focusout="onFocusOut">
    <input v-model="url" :class="field" type="text" inputmode="url" autocapitalize="off" autocorrect="off" placeholder="サーバーの URL（https://music.example.com）" />
    <input v-model="username" :class="field" autocapitalize="off" autocorrect="off" placeholder="ユーザー名" />
    <input v-model="password" :class="field" type="password" :placeholder="editing ? 'パスワード（変更するときだけ入力）' : 'パスワード'" />
    <input v-model="name" :class="field" placeholder="表示名（省略するとホスト名）" />
    <label class="flex items-center gap-3 px-1 py-1 text-sm text-white/70">
      <input v-model="remember" type="checkbox" class="size-5 accent-[var(--color-accent)]" />
      パスワードをこの端末に保存する
    </label>
    <p v-if="error" class="flex items-start gap-2 text-sm text-accent"><IconAlertCircle :size="16" class="mt-0.5 shrink-0" /><span class="break-words">{{ error }}</span></p>
    <button type="submit" class="mt-1 flex items-center justify-center gap-2 rounded-xl bg-accent py-3 font-medium disabled:opacity-50" :disabled="busy">
      <IconLoader2 v-if="busy" :size="18" class="animate-spin" />{{ submitLabel }}
    </button>
    <div v-if="typing" class="h-[45dvh]" />
  </form>
</template>

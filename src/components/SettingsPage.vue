<script setup lang="ts">
import { onMounted, ref } from "vue";
import { IconCheck, IconPencil, IconPlus, IconServer, IconTrash } from "@tabler/icons-vue";
import { ACCENTS, resetSettings, settings, updateSettings, type BlurLevel, type MotionMode } from "../settings";
import { activeId, hostOf, removeServer, serverDialog, servers, setActive } from "../servers";
import { clearLyricsCache } from "../lyrics";
import { toast } from "../toast";
import DetailPage from "./DetailPage.vue";

const BITRATES = [
  { value: 0, label: "原音" },
  { value: 320, label: "320" },
  { value: 256, label: "256" },
  { value: 192, label: "192" },
  { value: 128, label: "128" },
];
const REFRESH = [{ value: 0, label: "なし" }, { value: 5, label: "5分" }, { value: 15, label: "15分" }, { value: 30, label: "30分" }, { value: 60, label: "60分" }];
const BLURS: { value: BlurLevel; label: string }[] = [{ value: "off", label: "なし" }, { value: "weak", label: "弱" }, { value: "strong", label: "強" }];
const MOTIONS: { value: MotionMode; label: string }[] = [{ value: "system", label: "システム" }, { value: "on", label: "オン" }, { value: "off", label: "オフ" }];

const version = ref("");
onMounted(async () => {
  try {
    const { getVersion } = await import("@tauri-apps/api/app");
    version.value = await getVersion();
  } catch {
    version.value = "dev";
  }
});

const confirmDelete = ref<string | null>(null);
const confirmReset = ref(false);
const delServer = (id: string) => {
  if (confirmDelete.value !== id) {
    confirmDelete.value = id;
    setTimeout(() => { if (confirmDelete.value === id) confirmDelete.value = null; }, 3000);
    return;
  }
  void removeServer(id);
};
const reset = () => {
  if (!confirmReset.value) { confirmReset.value = true; setTimeout(() => (confirmReset.value = false), 3000); return; }
  resetSettings();
  confirmReset.value = false;
};
const clearLyrics = async () => { await clearLyricsCache(); toast("歌詞のキャッシュを削除しました"); };

const seg = (on: boolean) => `flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm ${on ? "bg-white/20 font-medium" : "text-white/60"}`;
</script>

<template>
  <DetailPage title="設定">
    <div class="px-4 pt-2 space-y-7">
      <h1 class="text-3xl font-bold">設定</h1>

      <section>
        <h2 class="mb-2 px-1 text-xs font-semibold text-white/40">サーバー</h2>
        <div class="rounded-xl bg-white/[0.05] divide-y divide-white/5">
          <div v-for="sv in servers" :key="sv.id" class="flex items-center gap-3 px-4 py-3">
            <IconServer :size="20" class="text-white/40 shrink-0" />
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span class="font-medium truncate">{{ sv.name }}</span>
                <span v-if="sv.id === activeId" class="text-[11px] rounded-full bg-accent/20 text-accent px-2 py-0.5 shrink-0">接続中</span>
              </div>
              <div class="text-sm text-white/50 truncate">{{ sv.username }}@{{ hostOf(sv.url) }}{{ sv.remember ? "" : "（パスワード未保存）" }}</div>
            </div>
            <button v-if="sv.id !== activeId" class="rounded-lg bg-white/10 px-3 py-1.5 text-sm" @click="setActive(sv.id)">切替</button>
            <button class="p-2 rounded-full text-white/50" aria-label="編集" @click="serverDialog = { mode: 'edit', id: sv.id }"><IconPencil :size="17" /></button>
            <button class="p-2 rounded-full" :class="confirmDelete === sv.id ? 'bg-accent text-white' : 'text-white/50'" aria-label="削除" @click="delServer(sv.id)"><IconTrash :size="17" /></button>
          </div>
          <button class="flex w-full items-center gap-2 px-4 py-3.5 text-sm font-medium text-accent" @click="serverDialog = { mode: 'add' }"><IconPlus :size="16" />サーバーを追加…</button>
        </div>
      </section>

      <section>
        <h2 class="mb-2 px-1 text-xs font-semibold text-white/40">再生</h2>
        <div class="rounded-xl bg-white/[0.05] divide-y divide-white/5">
          <div class="px-4 py-3.5">
            <div class="font-medium">ストリーミング品質</div>
            <p class="mt-0.5 mb-3 text-xs text-white/45">最大ビットレート(kbps)。「原音」以外はサーバー側で変換して再生します。次に再生する曲から反映されます。</p>
            <div class="flex gap-1 rounded-xl bg-white/[0.06] p-1"><button v-for="o in BITRATES" :key="o.value" :class="seg(settings.maxBitRate === o.value)" @click="updateSettings({ maxBitRate: o.value })">{{ o.label }}</button></div>
          </div>
          <div class="px-4 py-3.5">
            <div class="font-medium">ライブラリの自動更新</div>
            <p class="mt-0.5 mb-3 text-xs text-white/45">指定した間隔で、アルバム・アーティスト・プレイリスト・お気に入りを再読み込みします。</p>
            <div class="flex gap-1 rounded-xl bg-white/[0.06] p-1"><button v-for="o in REFRESH" :key="o.value" :class="seg(settings.libraryRefreshMinutes === o.value)" @click="updateSettings({ libraryRefreshMinutes: o.value })">{{ o.label }}</button></div>
          </div>
        </div>
      </section>

      <section>
        <h2 class="mb-2 px-1 text-xs font-semibold text-white/40">歌詞</h2>
        <div class="rounded-xl bg-white/[0.05] divide-y divide-white/5">
          <label class="flex items-center gap-4 px-4 py-3.5">
            <div class="flex-1 min-w-0">
              <div class="font-medium">歌詞を取得する</div>
              <p class="mt-0.5 text-xs text-white/45">サーバー、LRCLIB、NetEase Cloud Music の順に探します。オンにすると、再生中の曲名・アーティスト名・アルバム名・再生時間が外部サービスへ送られます。</p>
            </div>
            <input type="checkbox" class="size-6 accent-[var(--color-accent)]" :checked="settings.lyricsEnabled" @change="updateSettings({ lyricsEnabled: ($event.target as HTMLInputElement).checked })" />
          </label>
          <div class="px-4 py-3.5">
            <div class="font-medium mb-3">ぼかし</div>
            <div class="flex gap-1 rounded-xl bg-white/[0.06] p-1"><button v-for="o in BLURS" :key="o.value" :class="seg(settings.lyricsBlur === o.value)" @click="updateSettings({ lyricsBlur: o.value })">{{ o.label }}</button></div>
          </div>
          <div class="flex items-center gap-4 px-4 py-3.5">
            <div class="flex-1 min-w-0">
              <div class="font-medium">歌詞のキャッシュ</div>
              <p class="mt-0.5 text-xs text-white/45">取得した歌詞は端末に保存して再利用します。</p>
            </div>
            <button class="rounded-lg bg-white/10 px-3.5 py-2 text-sm" @click="clearLyrics">削除</button>
          </div>
        </div>
      </section>

      <section>
        <h2 class="mb-2 px-1 text-xs font-semibold text-white/40">外観</h2>
        <div class="rounded-xl bg-white/[0.05] divide-y divide-white/5">
          <div class="px-4 py-3.5">
            <div class="font-medium mb-3">アクセントカラー</div>
            <div class="flex gap-3">
              <button v-for="a in ACCENTS" :key="a.id" class="size-9 rounded-full flex items-center justify-center" :class="settings.accent === a.id ? 'ring-2 ring-white ring-offset-2 ring-offset-[#2a2a2c]' : ''"
                :style="{ background: a.color }" :aria-label="a.name" @click="updateSettings({ accent: a.id })">
                <IconCheck v-if="settings.accent === a.id" :size="16" stroke="3" class="text-white" />
              </button>
            </div>
          </div>
          <div class="px-4 py-3.5">
            <div class="font-medium">アニメーション</div>
            <p class="mt-0.5 mb-3 text-xs text-white/45">「システム」は、端末の「アニメーションを減らす」設定に連動します。</p>
            <div class="flex gap-1 rounded-xl bg-white/[0.06] p-1"><button v-for="o in MOTIONS" :key="o.value" :class="seg(settings.motion === o.value)" @click="updateSettings({ motion: o.value })">{{ o.label }}</button></div>
          </div>
        </div>
      </section>

      <section class="pb-4">
        <h2 class="mb-2 px-1 text-xs font-semibold text-white/40">このアプリについて</h2>
        <div class="rounded-xl bg-white/[0.05] divide-y divide-white/5">
          <div class="flex items-center justify-between px-4 py-3.5">
            <div><div class="font-medium">riaplay</div><p class="text-xs text-white/45">Navidrome 用のクライアント</p></div>
            <span class="text-sm text-white/50 tabular-nums">v{{ version }}</span>
          </div>
          <div class="flex items-center gap-4 px-4 py-3.5">
            <div class="flex-1 min-w-0">
              <div class="font-medium">設定を初期化</div>
              <p class="mt-0.5 text-xs text-white/45">再生品質・歌詞・外観の設定を初期値に戻します（サーバーは変わりません）。</p>
            </div>
            <button class="rounded-lg px-4 py-2 text-sm font-medium shrink-0" :class="confirmReset ? 'bg-accent' : 'bg-white/10'" @click="reset">{{ confirmReset ? "もう一度" : "初期化" }}</button>
          </div>
        </div>
      </section>
    </div>
  </DetailPage>
</template>

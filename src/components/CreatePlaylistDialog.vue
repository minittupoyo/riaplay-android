<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { IconAlertCircle, IconLoader2, IconPlaylistAdd } from "@tabler/icons-vue";
import type { Playlist, SubsonicClient } from "../api";
import { bumpPlaylists, createDialog } from "../store";
import { useLayer } from "../nav";

const props = defineProps<{ client: SubsonicClient }>();
const emit = defineEmits<{ created: [p: Playlist | null] }>();

const open = computed({ get: () => createDialog.value !== null, set: (v) => { if (!v) createDialog.value = null; } });
useLayer(open);

const name = ref("");
const busy = ref(false);
const error = ref("");
const input = ref<HTMLInputElement>();
watch(open, (o) => {
  if (!o) return;
  name.value = ""; error.value = ""; busy.value = false;
  nextTick(() => input.value?.focus());
});

const submit = async () => {
  const n = name.value.trim();
  if (!n || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const songs = (await createDialog.value?.songs?.()) ?? [];
    const p = await props.client.createPlaylist(n, songs.map((s) => s.id));
    bumpPlaylists();
    createDialog.value = null;
    emit("created", p);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    busy.value = false;
  }
};
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[62] flex items-center justify-center p-5">
        <div class="absolute inset-0 bg-black/60" @click="!busy && (createDialog = null)" />
        <form class="relative w-full max-w-sm rounded-2xl bg-neutral-800 border border-white/10 shadow-2xl p-5" @submit.prevent="submit">
          <div class="flex items-center gap-3 mb-4">
            <div class="size-10 rounded-full bg-accent/15 text-accent flex items-center justify-center"><IconPlaylistAdd :size="22" /></div>
            <h2 class="text-lg font-semibold">新規プレイリスト</h2>
          </div>
          <p v-if="createDialog?.songs" class="mb-3 text-sm text-white/50">選択した曲をこのプレイリストに追加します。</p>
          <input ref="input" v-model="name" maxlength="100" placeholder="プレイリスト名"
            class="w-full rounded-xl bg-white/10 px-4 py-3 outline-none placeholder:text-white/40 focus:ring-2 focus:ring-accent/70" />
          <p v-if="error" class="mt-3 flex items-center gap-2 text-sm text-accent"><IconAlertCircle :size="16" />{{ error }}</p>
          <div class="mt-5 flex justify-end gap-3">
            <button type="button" class="rounded-lg bg-white/10 px-5 py-2.5 text-sm font-medium" :disabled="busy" @click="createDialog = null">キャンセル</button>
            <button type="submit" class="flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium disabled:opacity-50" :disabled="!name.trim() || busy">
              <IconLoader2 v-if="busy" :size="16" class="animate-spin" />作成
            </button>
          </div>
        </form>
      </div>
    </Transition>
  </Teleport>
</template>

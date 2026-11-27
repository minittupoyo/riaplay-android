<script setup lang="ts">
import { computed } from "vue";
import { IconTrash } from "@tabler/icons-vue";
import { addServer, removeServer, serverDialog, servers, setActive, updateServer, type ServerInput } from "../servers";
import { useLayer } from "../nav";
import ServerForm from "./ServerForm.vue";

const open = computed({ get: () => serverDialog.value !== null, set: (v) => { if (!v) serverDialog.value = null; } });
useLayer(open);

const editing = computed(() => {
  const d = serverDialog.value;
  return d?.mode === "edit" ? servers.value.find((s) => s.id === d.id) : undefined;
});

const submit = async (v: ServerInput) => {
  const d = serverDialog.value;
  if (d?.mode === "edit") await updateServer(d.id, v);
  else setActive((await addServer(v)).id);
  serverDialog.value = null;
};
const remove = async () => {
  const s = editing.value;
  if (!s) return;
  serverDialog.value = null;
  await removeServer(s.id);
};
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="open" class="fixed inset-0 z-[63] bg-surface overflow-y-auto pt-safe pb-safe">
        <div class="max-w-sm mx-auto p-6">
          <div class="flex items-center justify-between mb-6">
            <h2 class="text-xl font-bold">{{ editing ? "サーバーを編集" : "サーバーを追加" }}</h2>
            <button class="px-3 py-1.5 text-accent" @click="serverDialog = null">閉じる</button>
          </div>
          <!-- 開くたびに入力欄を作り直す -->
          <ServerForm :key="serverDialog?.mode === 'edit' ? serverDialog.id : 'add'" :server="editing" :submit-label="editing ? '保存' : '追加'" :on-submit="submit" />
          <button v-if="editing" class="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 py-3 text-white/70" @click="remove">
            <IconTrash :size="18" />このサーバーを削除
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

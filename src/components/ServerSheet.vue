<script setup lang="ts">
import { IconCheck, IconPlus, IconPencil } from "@tabler/icons-vue";
import { activeId, hostOf, serverDialog, servers, setActive } from "../servers";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
void props;
const choose = (id: string) => { setActive(id); emit("close"); };
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="fixed inset-0 z-[55] bg-black/55" @click="emit('close')" />
    </Transition>
    <Transition name="sheet">
      <div v-if="open" class="fixed inset-x-0 bottom-0 z-[56] max-h-[70dvh] overflow-y-auto rounded-t-2xl bg-neutral-800 border-t border-white/10 pb-safe">
        <div class="mx-auto mt-2 mb-2 h-1 w-9 rounded-full bg-white/20" />
        <p class="px-5 pb-1 text-xs font-semibold text-white/40">サーバー</p>
        <div v-for="s in servers" :key="s.id" class="flex items-center active:bg-white/10">
          <button class="flex min-w-0 flex-1 items-center gap-3 px-5 py-3.5 text-left" @click="choose(s.id)">
            <span class="min-w-0 flex-1"><span class="block truncate">{{ s.name }}</span><span class="block truncate text-xs text-white/45">{{ s.username }}@{{ hostOf(s.url) }}</span></span>
            <IconCheck v-if="s.id === activeId" :size="18" class="text-accent shrink-0" />
          </button>
          <button class="p-3 mr-2 rounded-full text-white/50" aria-label="編集" @click="serverDialog = { mode: 'edit', id: s.id }; emit('close')"><IconPencil :size="18" /></button>
        </div>
        <button class="flex w-full items-center gap-3 px-5 py-3.5 text-accent active:bg-white/10" @click="serverDialog = { mode: 'add' }; emit('close')"><IconPlus :size="18" />サーバーを追加…</button>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
// 詳細ページの外枠: 上に戻るボタン、下に本文。画面全体を覆って自分でスクロールする
import { IconChevronLeft } from "@tabler/icons-vue";
import { inject } from "vue";
import { libKey } from "../ctx";

defineProps<{ title?: string }>();
const lib = inject(libKey)!;
</script>

<template>
  <div class="absolute inset-0 z-10 bg-surface overflow-y-auto overscroll-contain pb-6">
    <header class="sticky top-0 z-10 flex items-center gap-1 bg-surface/90 backdrop-blur px-2 pt-safe">
      <button v-if="!lib.isRoot" class="flex items-center gap-0.5 py-3 pl-1 pr-3 text-accent" @click="lib.back()"><IconChevronLeft :size="24" />戻る</button>
      <span v-if="title" class="min-w-0 flex-1 truncate px-4 text-sm font-semibold text-white/70">{{ title }}</span>
    </header>
    <slot />
  </div>
</template>

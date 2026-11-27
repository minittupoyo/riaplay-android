<script setup lang="ts">
import { IconMusic } from "@tabler/icons-vue";
import type { ServerInput } from "../servers";
import ServerForm from "./ServerForm.vue";

defineProps<{ onSubmit: (v: ServerInput) => Promise<void> }>();
</script>

<template>
  <main class="h-full overflow-y-auto flex items-center justify-center p-6 pt-safe pb-safe">
    <div class="w-full max-w-sm">
      <div class="flex flex-col items-center gap-3 mb-8">
        <div class="size-16 rounded-2xl bg-accent/15 text-accent flex items-center justify-center"><IconMusic :size="34" /></div>
        <h1 class="text-2xl font-bold">riaplay</h1>
        <p class="text-sm text-white/50 text-center">Navidrome サーバーに接続します</p>
      </div>
      <ServerForm submit-label="接続" :on-submit="onSubmit" />
    </div>
  </main>
</template>

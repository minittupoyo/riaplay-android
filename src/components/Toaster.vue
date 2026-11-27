<script setup lang="ts">
import { toasts } from "../toast";
</script>

<template>
  <div class="fixed inset-x-0 z-[70] flex flex-col items-center gap-2 px-4 pointer-events-none" style="bottom: calc(env(safe-area-inset-bottom, 0px) + 9rem)">
    <TransitionGroup name="toast">
      <div v-for="t in toasts" :key="t.id" class="max-w-full rounded-xl px-4 py-2.5 text-sm shadow-lg shadow-black/50 backdrop-blur"
        :class="t.kind === 'error' ? 'bg-red-900/90 text-white' : 'bg-neutral-700/95 text-white'">
        {{ t.message }}
      </div>
    </TransitionGroup>
  </div>
</template>

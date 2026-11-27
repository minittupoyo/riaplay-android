<script setup lang="ts">
// 進捗バー（シーク・音量）。ドラッグ中は emit しない（離した時点で確定）。
import { ref, computed } from "vue";

const props = defineProps<{ modelValue: number; max: number; class?: string }>();
const emit = defineEmits<{ "update:modelValue": [v: number]; commit: [v: number]; drag: [v: number] }>();
const dragging = ref<number | null>(null);
const shown = computed(() => dragging.value ?? props.modelValue);
const pct = computed(() => (props.max > 0 ? Math.min(100, (shown.value / props.max) * 100) : 0));
</script>

<template>
  <input
    type="range"
    min="0"
    :max="max || 1"
    step="any"
    :value="shown"
    :class="['slider', props.class]"
    :style="{ '--p': pct + '%' }"
    @input="(e) => { dragging = Number((e.target as HTMLInputElement).value); emit('drag', dragging); }"
    @change="(e) => { const v = Number((e.target as HTMLInputElement).value); dragging = null; emit('commit', v); }"  />
</template>

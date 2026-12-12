<script setup lang="ts">
import { computed } from 'vue';

import type { LayoutHeadingRequest } from '@/api/types/layout';
import type { LiveHeat } from '@/api/types/live';
import HeatHeading from '@/components/overlay/HeatHeading.vue';

// The heading of the heat in its box: one line as wide as its content, placed by the alignment
// and filled behind with the surface color if it has a background. The text size and the corners
// are shares of the height of the box. The colors come from the CSS variables of the parent, see colorVariables.
const props = defineProps<{
  config: LayoutHeadingRequest;
  heat: LiveHeat | null;
  // The family the font of the heading is loaded under, or empty for the default font of the browser
  family: string;
  // The height of the box in pixels
  height: number;
}>();

const boxStyle = computed(() => ({
  justifyContent: {
    left: 'flex-start',
    center: 'center',
    right: 'flex-end',
  }[props.config.align],
  fontSize: `${(props.height * props.config.style.textSize) / 100}px`,
  fontFamily: props.family ? `'${props.family}', sans-serif` : undefined,
}));

const barStyle = computed(() => ({
  borderRadius: `${(props.height * props.config.style.cornerRadius) / 100}px`,
}));
</script>

<template>
  <div class="box" :style="boxStyle">
    <div v-if="heat" class="bar" :class="{ filled: config.background }" :style="barStyle">
      <HeatHeading :heat="heat" :text-case="config.style.textCase" :show-phase="config.showPhase" />
    </div>
  </div>
</template>

<style scoped>
.box {
  display: flex;
  width: 100%;
  height: 100%;
  line-height: 1;
}

.bar {
  display: flex;
  align-items: center;
  min-width: 0;
  height: 100%;
  padding: 0 1em;
}

.bar.filled {
  background: var(--color-surface);
}
</style>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { layoutRepository } from '@/api/repositories/layout';
import { HeatStatus, type Lane } from '@/api/types/live';
import type { LayoutResponse, TextAnchor } from '@/api/types/layout';
import ArLaneContent from '@/components/overlay/ArLaneContent.vue';
import { useRealtimeChange } from '@/composables/realtime/useRealtimeChange';
import { useRetry } from '@/composables/ui/useRetry';
import {
  heatLaneNumber,
  laneStyle,
  layoutLanes,
  liveFirstLane,
  toPixelElement,
} from '@/lib/layout/lanes';
import { useLiveStore } from '@/stores/live';

const route = useRoute();
const liveStore = useLiveStore();

const layout = ref<LayoutResponse | null>(null);
const layoutName = computed(() =>
  typeof route.params.layout === 'string' ? route.params.layout : '',
);

// The overlay runs unattended in the streaming software, so it stays empty instead of showing an error
// and loads the layout again until it arrives, and again whenever it changes on the server.
const layoutLoad = useRetry(
  async () => layoutRepository.get(layoutName.value),
  (result) => {
    layout.value = result;
  },
);

watch(
  layoutName,
  (name) => {
    layout.value = null;
    if (name) {
      layoutLoad.start();
      return;
    }
    layoutLoad.stop();
  },
  {
    immediate: true,
  },
);

useRealtimeChange('layout', (name) => {
  if (layoutName.value && (name === undefined || name === layoutName.value)) layoutLoad.start();
});

// The layout stores the lanes as fractions of the image,
// which the overlay draws at the size of its window, the browser source.
// A plain resize listener keeps the overlay bundle free of helpers that might need a newer browser.
const windowSize = reactive({
  width: window.innerWidth,
  height: window.innerHeight,
});

/** Stores the current size of the window. */
function onResize(): void {
  windowSize.width = window.innerWidth;
  windowSize.height = window.innerHeight;
}

onMounted(() => {
  window.addEventListener('resize', onResize);
  onResize();
});

onUnmounted(() => {
  window.removeEventListener('resize', onResize);
});

// Maps each lane drawn in the editor to its heat lane, see heatLaneNumber
const activeLanes = computed(() => {
  const state = liveStore.state;
  if (!layout.value || !state?.status) return [];

  const firstLane = liveFirstLane(state);
  const result: {
    lane: Lane;
    style: Record<string, string>;
    textAnchor: TextAnchor;
    textSize: number;
  }[] = [];

  for (const element of layoutLanes(layout.value.elements)) {
    if (!element.lane) continue;
    const lane = state.lanes[String(heatLaneNumber(element.lane.number, firstLane))];
    if (lane) {
      result.push({
        lane,
        style: laneStyle(toPixelElement(element, windowSize)),
        textAnchor: element.lane.textAnchor,
        textSize: element.lane.textSize,
      });
    }
  }

  return result;
});
</script>

<template>
  <div class="canvas">
    <div v-if="layout && liveStore.state && liveStore.state.status">
      <div v-for="item in activeLanes" :key="item.lane.number" class="lane" :style="item.style">
        <!-- During the heat, a lane only appears once its competitor has finished. -->
        <Transition name="fold">
          <ArLaneContent
            v-show="liveStore.state.status !== HeatStatus.Start || item.lane.finished"
            :lane="item.lane"
            :text-anchor="item.textAnchor"
            :text-size="item.textSize"
          />
        </Transition>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* The lanes are placed in pixels of the window, the content of a lane is scaled by its transform. */
.canvas {
  position: relative;
  width: 100vw;
  height: 100vh;
}

.lane {
  position: absolute;
}

.fold-enter-active,
.fold-leave-active {
  transition:
    transform 0.5s cubic-bezier(0.16, 1, 0.3, 1),
    opacity 0.5s ease;
}

.fold-enter-from,
.fold-leave-to {
  transform: scaleX(0);
  opacity: 0;
}
</style>

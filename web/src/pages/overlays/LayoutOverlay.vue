<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { fontRepository } from '@/api/repositories/font';
import { layoutRepository } from '@/api/repositories/layout';
import type { FontResponse } from '@/api/types/font';
import type { LayoutDetailResponse } from '@/api/types/layout';
import OverlayCanvas from '@/components/overlay/OverlayCanvas.vue';
import { useFontFaces } from '@/composables/editor/useFontFaces';
import { useHeatTime } from '@/composables/live/useHeatTime';
import { useRealtimeChange } from '@/composables/realtime/useRealtimeChange';
import { useRecordAnnouncements } from '@/composables/record/useRecordAnnouncements';
import { useRetry } from '@/composables/ui/useRetry';
import type { OverlayData } from '@/lib/overlay/data';
import { recordBanners, recordHeat } from '@/lib/record/recordBanner';
import { useLiveStore } from '@/stores/live';

const route = useRoute();
const liveStore = useLiveStore();

const layout = ref<LayoutDetailResponse | null>(null);
const fonts = ref<FontResponse[]>([]);
const faces = useFontFaces((name) => fontRepository.fileUrl(name));

const layoutName = computed(() =>
  typeof route.params.layout === 'string' ? route.params.layout : '',
);

// The lane the lane placeholders of the texts show, from ?lane= of the address
const lane = computed(() => {
  const raw = route.query.lane;
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isInteger(value) ? value : null;
});

// The overlay runs unattended in the streaming software, so it stays empty instead of showing an error
// and loads the layout and the fonts again until they arrive, and again whenever the layout changes on the server.
const layoutLoad = useRetry(
  async () => layoutRepository.get(layoutName.value),
  (result) => {
    layout.value = result;
  },
);
const fontLoad = useRetry(
  async () => fontRepository.list(),
  (result) => {
    fonts.value = result;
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
  if (!layoutName.value || (name !== undefined && name !== layoutName.value)) return;
  layoutLoad.start();
  fontLoad.start();
});

// The layout stores its elements as fractions of the image,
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
  fontLoad.start();
});

onUnmounted(() => {
  window.removeEventListener('resize', onResize);
});

const time = useHeatTime();
const { current: record } = useRecordAnnouncements(
  computed(() => recordBanners(liveStore.state)),
  computed(() => recordHeat(liveStore.state)),
);

const data = computed<OverlayData>(() => ({
  heat: liveStore.state,
  time: time.value,
  record: record.value,
  lane: lane.value,
}));
</script>

<template>
  <OverlayCanvas
    v-if="layout"
    :layout="layout"
    :width="windowSize.width"
    :height="windowSize.height"
    :data="data"
    :faces="faces"
    :fonts="fonts"
  />
</template>

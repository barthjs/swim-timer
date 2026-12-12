<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { layoutRepository } from '@/api/repositories/layout';
import type { LayoutResponse } from '@/api/types/layout';
import { useApiError } from '@/composables/form/useApiError';
import { useHeatLabel } from '@/composables/live/useHeatLabel';
import OverlayLinks, { type OverlayLink } from '@/components/overlay/OverlayLinks.vue';
import DocsLink from '@/components/system/DocsLink.vue';
import TimingStatusBadge from '@/components/timing/TimingStatusBadge.vue';
import { useLiveStore } from '@/stores/live';
import { useTimingStore } from '@/stores/timing';

const { t } = useI18n();
const { messageFor } = useApiError();
const { heatLabel: formatHeat } = useHeatLabel();

const liveStore = useLiveStore();
const timingStore = useTimingStore();

const layouts = ref<LayoutResponse[]>([]);
const loading = ref(true);
const loadFailed = ref(false);
const loadError = ref<unknown>(null);

onMounted(async () => {
  liveStore.connect();
  timingStore.start();

  try {
    layouts.value = await layoutRepository.list();
  } catch (err) {
    loadFailed.value = true;
    loadError.value = err;
  } finally {
    loading.value = false;
  }
});

onUnmounted(() => {
  timingStore.stop();
});

// The event, name and heat of the live heat, or null before the first frame.
// An event missing from the meet data has no name, which is left out.
const heatLabel = computed(() => {
  const state = liveStore.state;
  if (!state?.status) return null;

  return [
    t('overlays.event', {
      number: state.event,
    }),
    state.name.trim(),
    formatHeat(state.heat, state.heatCount),
  ]
    .filter(Boolean)
    .join(' · ');
});

// Every layout is an overlay of its own, which the editor opens by its name
const overlayLinks = computed<OverlayLink[]>(() =>
  layouts.value.map((layout) => ({
    label: layout.name,
    path: `/overlays/${encodeURIComponent(layout.name)}`,
    editTo: {
      name: 'editor',
      query: {
        layout: layout.name,
      },
    },
  })),
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-1">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-1">
          <h1 class="text-highlighted heading-page">{{ t('pages.dashboard.title') }}</h1>
          <DocsLink page="dashboard" />
        </div>
        <TimingStatusBadge />
      </div>

      <p class="text-muted flex items-center gap-2 text-sm">
        <UIcon name="i-lucide-waves" class="size-4 shrink-0" />
        <span>{{ heatLabel ?? t('pages.dashboard.noHeat') }}</span>
      </p>
    </div>

    <UAlert
      v-if="loadFailed"
      :title="t('pages.dashboard.loadError')"
      :description="messageFor(loadError)"
      icon="i-lucide-circle-alert"
      color="error"
    />

    <div v-else-if="loading" class="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <USkeleton v-for="index in 4" :key="index" class="h-14" />
    </div>

    <UEmpty
      v-else-if="overlayLinks.length === 0"
      icon="i-lucide-layers"
      :title="t('pages.dashboard.noLayouts')"
      :actions="[
        {
          label: t('admin.nav.editor'),
          icon: 'i-lucide-scan',
          to: {
            name: 'editor',
          },
        },
      ]"
    />

    <OverlayLinks v-else :links="overlayLinks" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { CORNERS } from '@/lib/layout/lanes';

// Pixel coordinates show at most two decimal places, which only appear after the reference resolution changed.
// Typed values snap to whole pixels.
const FORMAT_OPTIONS = {
  maximumFractionDigits: 2,
};

// The corner coordinates of the single selected lane in pixels of the reference resolution,
// which distort it in the second tab of the transform panel.
// The field names use the notation of the server's validation errors, such as lanes[0].tl.x.
const { t } = useI18n();
const layoutForm = useLayoutForm();

// The position of the lane in the lanes of the layout, which the field names use
const index = computed(() =>
  layoutForm.layout.lanes.findIndex((lane) => lane.id === layoutForm.activeLane.value?.id),
);
</script>

<template>
  <div v-if="layoutForm.activeLane.value" class="grid grid-cols-2 gap-x-2 gap-y-1.5">
    <template v-for="corner in CORNERS" :key="corner">
      <span class="text-muted col-span-2 text-xs font-medium">
        {{ t(`pages.editor.corners.${corner}`) }}
      </span>
      <UFormField :name="`lanes[${index}].${corner}.x`">
        <div class="flex min-w-0 items-center gap-1.5">
          <span class="text-muted w-3 shrink-0 text-xs font-medium" aria-hidden="true">
            {{ t('pages.editor.coordinateX') }}
          </span>
          <UInputNumber
            v-model="layoutForm.activeLane.value[corner].x"
            :aria-label="`${t(`pages.editor.corners.${corner}`)} ${t('pages.editor.coordinateX')}`"
            size="sm"
            :min="0"
            :max="layoutForm.layout.frame.width"
            :format-options="FORMAT_OPTIONS"
            class="min-w-0 flex-1"
            :ui="{ base: 'tabular-nums' }"
            @update:model-value="() => layoutForm.editor.history.commit()"
          />
        </div>
      </UFormField>
      <UFormField :name="`lanes[${index}].${corner}.y`">
        <div class="flex min-w-0 items-center gap-1.5">
          <span class="text-muted w-3 shrink-0 text-xs font-medium" aria-hidden="true">
            {{ t('pages.editor.coordinateY') }}
          </span>
          <UInputNumber
            v-model="layoutForm.activeLane.value[corner].y"
            :aria-label="`${t(`pages.editor.corners.${corner}`)} ${t('pages.editor.coordinateY')}`"
            size="sm"
            :min="0"
            :max="layoutForm.layout.frame.height"
            :format-options="FORMAT_OPTIONS"
            class="min-w-0 flex-1"
            :ui="{ base: 'tabular-nums' }"
            @update:model-value="() => layoutForm.editor.history.commit()"
          />
        </div>
      </UFormField>
    </template>
  </div>
</template>

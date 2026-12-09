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
// The field names use the notation of the server's validation errors, such as elements[0].tl.x.
const { t } = useI18n();
const layoutForm = useLayoutForm();

// The position of the lane in the elements of the layout, which the field names use
const index = computed(() =>
  layoutForm.layout.elements.findIndex((element) => element.id === layoutForm.activeLane.value?.id),
);
</script>

<template>
  <div
    v-if="layoutForm.activeLane.value"
    class="grid-cols-label-2 grid items-center gap-x-2 gap-y-1.5"
  >
    <span></span>
    <span class="text-muted text-xs font-medium">
      {{ t('pages.editor.coordinateX') }}
    </span>
    <span class="text-muted text-xs font-medium">
      {{ t('pages.editor.coordinateY') }}
    </span>

    <template v-for="corner in CORNERS" :key="corner">
      <span class="text-muted text-xs font-medium">
        {{ t(`pages.editor.corners.${corner}`) }}
      </span>
      <UFormField :name="`elements[${index}].${corner}.x`">
        <UInputNumber
          v-model="layoutForm.activeLane.value[corner].x"
          size="sm"
          :min="0"
          :max="layoutForm.layout.frame.width"
          :format-options="FORMAT_OPTIONS"
          :increment="false"
          :decrement="false"
          class="w-full"
          :ui="{ base: 'px-2 tabular-nums' }"
          @update:model-value="() => layoutForm.editor.history.commit()"
        />
      </UFormField>
      <UFormField :name="`elements[${index}].${corner}.y`">
        <UInputNumber
          v-model="layoutForm.activeLane.value[corner].y"
          size="sm"
          :min="0"
          :max="layoutForm.layout.frame.height"
          :format-options="FORMAT_OPTIONS"
          :increment="false"
          :decrement="false"
          class="w-full"
          :ui="{ base: 'px-2 tabular-nums' }"
          @update:model-value="() => layoutForm.editor.history.commit()"
        />
      </UFormField>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import type { LayoutTextAlignX } from '@/api/types/layout';
import EditorToggleGroup, {
  type EditorToggleItem,
} from '@/components/editor/EditorToggleGroup.vue';
import LayoutStyleFields from '@/components/layout-editor/LayoutStyleFields.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { LINE_ALIGNMENTS } from '@/lib/layout/layout';

// The fields of the selected headings in the context bar: where the line sits in its box,
// its background and the phase of a final, followed by the style. A field with different values stays empty.
const { t } = useI18n();
const layoutForm = useLayoutForm();
const { selectedHeadings } = layoutForm;

const alignItems = computed<EditorToggleItem<LayoutTextAlignX>[]>(() =>
  LINE_ALIGNMENTS.map((alignment) => ({
    ...alignment,
    label: t(`editor.text.align.${alignment.value}`),
  })),
);

/** Writes a field of the selected headings and records the change. */
function setField<K extends 'align' | 'background' | 'showPhase'>(
  field: K,
  value: NonNullable<typeof selectedHeadings.value>[K],
): void {
  if (!selectedHeadings.value || value === undefined) return;
  selectedHeadings.value[field] = value;
  layoutForm.editor.history.commit();
}
</script>

<template>
  <template v-if="selectedHeadings">
    <EditorToggleGroup
      :items="alignItems"
      :value="selectedHeadings.align"
      :label="t('editor.text.alignX')"
      @select="(align) => setField('align', align)"
    />
    <UCheckbox
      :model-value="selectedHeadings.background ?? 'indeterminate'"
      :label="t('editor.text.background')"
      size="xs"
      @update:model-value="(value) => setField('background', value === true)"
    />
    <UCheckbox
      :model-value="selectedHeadings.showPhase ?? 'indeterminate'"
      :label="t('pages.editor.showPhase')"
      size="xs"
      @update:model-value="(value) => setField('showPhase', value === true)"
    />

    <LayoutStyleFields />
  </template>
</template>

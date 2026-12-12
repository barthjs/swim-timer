<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import type { LayoutTextAlignX } from '@/api/types/layout';
import EditorBarField from '@/components/editor/EditorBarField.vue';
import EditorToggleGroup, {
  type EditorToggleItem,
} from '@/components/editor/EditorToggleGroup.vue';
import LayoutStyleFields from '@/components/layout-editor/LayoutStyleFields.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { LINE_ALIGNMENTS } from '@/lib/layout/layout';

// The fields of the selected lane rows in the context bar: where the line sits in its box, its lane,
// and whether it shows the year of birth and the club, followed by the style. A field with different values stays empty.
const { t } = useI18n();
const layoutForm = useLayoutForm();
const { selectedLaneRows } = layoutForm;

// The lanes a pool may have, from 0 for pools that number from 0
const LANE_MIN = 0;
const LANE_MAX = 10;

const alignItems = computed<EditorToggleItem<LayoutTextAlignX>[]>(() =>
  LINE_ALIGNMENTS.map((alignment) => ({
    ...alignment,
    label: t(`editor.text.align.${alignment.value}`),
  })),
);

/** Writes a field of the selected lane rows and records the change, ignoring an emptied input. */
function setField<K extends 'align' | 'lane' | 'showBirthYear' | 'showClub'>(
  field: K,
  value: NonNullable<typeof selectedLaneRows.value>[K] | null,
): void {
  if (!selectedLaneRows.value || value === undefined || value === null) return;
  selectedLaneRows.value[field] = value;
  layoutForm.editor.history.commit();
}
</script>

<template>
  <template v-if="selectedLaneRows">
    <EditorToggleGroup
      :items="alignItems"
      :value="selectedLaneRows.align"
      :label="t('editor.text.alignX')"
      @select="(align) => setField('align', align)"
    />
    <EditorBarField
      icon="i-lucide-hash"
      :label="t('pages.editor.textLane')"
      :help="t('pages.editor.help.laneRowLane')"
    >
      <UInputNumber
        :increment="false"
        :decrement="false"
        :model-value="selectedLaneRows.lane ?? null"
        :placeholder="selectedLaneRows.lane === undefined ? t('editor.mixed') : undefined"
        :min="LANE_MIN"
        :max="LANE_MAX"
        size="sm"
        :aria-label="t('pages.editor.textLane')"
        class="w-14"
        @update:model-value="(value) => setField('lane', value ?? null)"
      />
    </EditorBarField>
    <UCheckbox
      :model-value="selectedLaneRows.showBirthYear ?? 'indeterminate'"
      :label="t('pages.editor.showBirthYear')"
      size="xs"
      @update:model-value="(value) => setField('showBirthYear', value === true)"
    />
    <UCheckbox
      :model-value="selectedLaneRows.showClub ?? 'indeterminate'"
      :label="t('pages.editor.showClub')"
      size="xs"
      @update:model-value="(value) => setField('showClub', value === true)"
    />

    <LayoutStyleFields />
  </template>
</template>

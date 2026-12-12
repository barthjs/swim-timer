<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import EditorBarField from '@/components/editor/EditorBarField.vue';
import LayoutStyleFields from '@/components/layout-editor/LayoutStyleFields.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { LAYOUT_LIMITS } from '@/lib/layout/layout';

// The fields of the selected lists of the splits or of the start lists in the context bar: the rows the box
// is divided into and the gap between them, how long a split stays, and the heading, the columns,
// and the record badge of a start list, followed by the style. A field with different values stays empty.
const { t } = useI18n();
const layoutForm = useLayoutForm();
const { selectedSplits, selectedStartLists } = layoutForm;

// The ranges of the fields as the server checks them
const ROWS_MIN = 1;
const ROWS_MAX = 10;
const GAP_MIN = 0;
const GAP_MAX = 100;
const DURATION_MIN_S = 1;
const DURATION_MAX_S = 60;

// The rows and the gap both kinds of lists share
const list = computed(() => selectedSplits.value ?? selectedStartLists.value);

/** Writes a typed number of a field, ignoring an emptied input, and records the change. */
function setNumber(field: 'rows' | 'gap' | 'durationS', value: number | null | undefined): void {
  if (typeof value !== 'number') return;
  if (field === 'durationS') {
    if (selectedSplits.value) selectedSplits.value.durationS = value;
  } else if (list.value) {
    list.value[field] = value;
  }
  layoutForm.editor.history.commit();
}

/** Shows or hides the heading or a column of the selected start lists. */
function setShown(field: 'showHeading' | 'showBirthYear' | 'showClub', value: boolean): void {
  if (!selectedStartLists.value) return;
  selectedStartLists.value[field] = value;
  layoutForm.editor.history.commit();
}
</script>

<template>
  <template v-if="list">
    <EditorBarField
      icon="i-lucide-rows-3"
      :label="t('pages.editor.rows')"
      :help="t('pages.editor.help.rows')"
    >
      <UInputNumber
        :increment="false"
        :decrement="false"
        :model-value="list.rows ?? null"
        :placeholder="list.rows === undefined ? t('editor.mixed') : undefined"
        :min="ROWS_MIN"
        :max="ROWS_MAX"
        size="sm"
        :aria-label="t('pages.editor.rows')"
        class="w-14"
        @update:model-value="(value) => setNumber('rows', value)"
      />
    </EditorBarField>

    <EditorBarField icon="i-lucide-between-horizontal-start" :label="t('pages.editor.rowGap')">
      <UInputNumber
        :increment="false"
        :decrement="false"
        :model-value="list.gap ?? null"
        :placeholder="list.gap === undefined ? t('editor.mixed') : undefined"
        :min="GAP_MIN"
        :max="GAP_MAX"
        size="sm"
        :aria-label="t('pages.editor.rowGap')"
        class="w-14"
        @update:model-value="(value) => setNumber('gap', value)"
      />
    </EditorBarField>

    <EditorBarField
      v-if="selectedSplits"
      icon="i-lucide-timer"
      :label="t('pages.editor.splitDuration')"
    >
      <UInputNumber
        :increment="false"
        :decrement="false"
        :model-value="selectedSplits.durationS ?? null"
        :placeholder="selectedSplits.durationS === undefined ? t('editor.mixed') : undefined"
        :min="DURATION_MIN_S"
        :max="DURATION_MAX_S"
        size="sm"
        :aria-label="t('pages.editor.splitDuration')"
        class="w-14"
        @update:model-value="(value) => setNumber('durationS', value)"
      />
    </EditorBarField>

    <template v-if="selectedStartLists">
      <UCheckbox
        :model-value="selectedStartLists.showHeading ?? 'indeterminate'"
        :label="t('pages.editor.showHeading')"
        size="xs"
        @update:model-value="(value) => setShown('showHeading', value === true)"
      />
      <UCheckbox
        :model-value="selectedStartLists.showBirthYear ?? 'indeterminate'"
        :label="t('pages.editor.showBirthYear')"
        size="xs"
        @update:model-value="(value) => setShown('showBirthYear', value === true)"
      />
      <UCheckbox
        :model-value="selectedStartLists.showClub ?? 'indeterminate'"
        :label="t('pages.editor.showClub')"
        size="xs"
        @update:model-value="(value) => setShown('showClub', value === true)"
      />
      <EditorBarField icon="i-lucide-award" :label="t('pages.editor.recordBadge')">
        <UInput
          :model-value="selectedStartLists.recordBadge ?? ''"
          :placeholder="
            selectedStartLists.recordBadge === undefined ? t('editor.mixed') : undefined
          "
          :maxlength="LAYOUT_LIMITS.recordBadge"
          :aria-label="t('pages.editor.recordBadge')"
          size="sm"
          class="w-24"
          @update:model-value="(value) => (selectedStartLists!.recordBadge = String(value))"
          @change="layoutForm.editor.history.commit()"
        />
      </EditorBarField>
    </template>

    <LayoutStyleFields />
  </template>
</template>

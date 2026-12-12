<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { TextAnchor } from '@/api/types/layout';
import EditorBarField from '@/components/editor/EditorBarField.vue';
import LayoutStyleFields from '@/components/layout-editor/LayoutStyleFields.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { LAYOUT_LIMITS } from '@/lib/layout/layout';

// The fields of the selected lanes in the context bar: the number of a single lane,
// the side the text starts at, the record badge, and the style, where a field with different values stays empty.
const { t } = useI18n();
const layoutForm = useLayoutForm();
const { selectedLanes, selectedLaneData, lanes } = layoutForm;

const single = computed(() => {
  const [lane] = selectedLanes.value;
  return selectedLanes.value.length === 1 ? lane : undefined;
});

// Every number from 1 to the count of lanes, so a new number swaps with the lane that has it
const numberOptions = computed(() =>
  lanes.value.map((_, index) => ({
    label: String(index + 1),
    value: index + 1,
  })),
);

// The sides of a lane the text can start at
const textAnchorItems = computed(() => [
  {
    label: t('pages.editor.anchorLeft'),
    value: TextAnchor.Left,
  },
  {
    label: t('pages.editor.anchorRight'),
    value: TextAnchor.Right,
  },
]);

/** Applies a chosen text alignment to every selected lane in one undo step. */
function onTextAnchor(value: TextAnchor): void {
  if (!selectedLaneData.value) return;
  selectedLaneData.value.textAnchor = value;
  layoutForm.editor.history.commit();
}

/** Applies a typed record badge to every selected lane. */
function onRecordBadge(value: string | number): void {
  if (!selectedLaneData.value) return;
  selectedLaneData.value.recordBadge = String(value);
}
</script>

<template>
  <template v-if="selectedLaneData">
    <EditorBarField
      v-if="single"
      icon="i-lucide-hash"
      :label="t('pages.editor.laneNumber')"
      :help="t('pages.editor.help.laneNumber')"
    >
      <USelect
        :model-value="single.lane.number"
        :items="numberOptions"
        :aria-label="t('pages.editor.laneNumber')"
        size="sm"
        class="w-16"
        @update:model-value="(value) => layoutForm.changeLaneNumber(single!.id, Number(value))"
      />
    </EditorBarField>

    <EditorBarField
      icon="i-lucide-text-cursor-input"
      :label="t('fields.textAnchor')"
      :help="t('pages.editor.help.textAnchor')"
    >
      <USelect
        :model-value="selectedLaneData.textAnchor"
        :placeholder="selectedLaneData.textAnchor === undefined ? t('editor.mixed') : undefined"
        :items="textAnchorItems"
        :aria-label="t('fields.textAnchor')"
        size="sm"
        class="w-28"
        @update:model-value="onTextAnchor"
      />
    </EditorBarField>

    <LayoutStyleFields />

    <EditorBarField icon="i-lucide-award" :label="t('pages.editor.recordBadge')">
      <UInput
        :model-value="selectedLaneData.recordBadge ?? ''"
        :placeholder="selectedLaneData.recordBadge === undefined ? t('editor.mixed') : undefined"
        :maxlength="LAYOUT_LIMITS.recordBadge"
        :aria-label="t('pages.editor.recordBadge')"
        size="sm"
        class="w-24"
        @update:model-value="onRecordBadge"
        @change="layoutForm.editor.history.commit()"
      />
    </EditorBarField>

    <UTooltip :text="t('editor.reverseNumbers')">
      <UButton
        icon="i-lucide-arrow-down-up"
        :aria-label="t('editor.reverseNumbers')"
        size="sm"
        color="neutral"
        variant="ghost"
        @click="layoutForm.reverseNumbers"
      />
    </UTooltip>
  </template>
</template>

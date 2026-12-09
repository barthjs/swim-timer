<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import EditorStudioPanel from '@/components/editor/EditorStudioPanel.vue';
import EditorTransformFields from '@/components/editor/EditorTransformFields.vue';
import LaneCornerFields from '@/components/layout-editor/LaneCornerFields.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { unionBounds } from '@/lib/editor/geometry';
import { laneAngle, laneBounds } from '@/lib/layout/lanes';

// The place of the movable selection in pixels of the reference resolution, like the transform panel of Affinity,
// and the corners of a single lane in a second tab, which distort it.
// Several lanes move and scale together through the bounds of all of them, a single lane also turns.
// Locked lanes keep their place, so the panel names that instead of fields.
const { t } = useI18n();
const layoutForm = useLayoutForm();
const { movableLanes } = layoutForm;

const movableBounds = computed(() => unionBounds(movableLanes.value.map(laneBounds)));

// A lane stores only its corners, so the rotation is the angle of its top edge in whole degrees
const rotation = computed(() => {
  const [lane] = movableLanes.value;
  return movableLanes.value.length === 1 && lane ? Math.round(laneAngle(lane)) : null;
});

/** Turns the single selected lane to the entered angle. */
function onRotate(degrees: number): void {
  if (rotation.value === null) return;
  layoutForm.rotateSelection(degrees - rotation.value);
}
</script>

<template>
  <EditorStudioPanel
    :tabs="[
      { value: 'transform', label: t('editor.transform.title') },
      { value: 'corners', label: t('pages.editor.corners.title') },
    ]"
    storage-key="editor.studio.transform"
  >
    <template #transform>
      <EditorTransformFields
        v-if="movableBounds"
        :bounds="movableBounds"
        unit="px"
        :rotation="rotation"
        @change="layoutForm.transformSelection"
        @rotate="onRotate"
      />
      <p v-else class="text-muted text-sm">{{ t('editor.transform.empty') }}</p>
    </template>
    <template #corners>
      <LaneCornerFields v-if="movableLanes.length === 1" />
      <p v-else class="text-muted text-sm">{{ t('pages.editor.corners.empty') }}</p>
    </template>
  </EditorStudioPanel>
</template>

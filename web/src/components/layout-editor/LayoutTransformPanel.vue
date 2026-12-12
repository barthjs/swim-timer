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
// and the corners of a single lane in a second tab, which distort it. Several lanes or elements move and scale
// together through the bounds of all of them, a single lane or element that turns also turns.
// A selection of lanes and elements together, and locked ones, keep their place, so the panel names that instead of fields.
const { t } = useI18n();
const layoutForm = useLayoutForm();
const { editor, movableLanes, movableElements, movableRotation } = layoutForm;
const { locked: ratioLocked, toggle: toggleRatioLock } = editor.ratioLock;

const laneBoundsOfSelection = computed(() =>
  movableElements.value.length === 0 ? unionBounds(movableLanes.value.map(laneBounds)) : null,
);
const elementBounds = computed(() =>
  movableLanes.value.length === 0 ? layoutForm.movableBounds.value : null,
);

// A lane stores only its corners, so the rotation is the angle of its top edge in whole degrees
const laneRotation = computed(() => {
  const [lane] = movableLanes.value;
  return movableLanes.value.length === 1 && lane ? Math.round(laneAngle(lane)) : null;
});

/** Turns the single selected lane to the entered angle. */
function onRotateLane(degrees: number): void {
  if (laneRotation.value === null) return;
  layoutForm.rotateSelection(degrees - laneRotation.value);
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
        v-if="elementBounds"
        :bounds="elementBounds"
        unit="px"
        :rotation="movableRotation"
        :ratio-locked="ratioLocked"
        @change="layoutForm.transformSelection"
        @rotate="layoutForm.rotateSelection"
        @toggle-ratio="toggleRatioLock"
      />
      <EditorTransformFields
        v-else-if="laneBoundsOfSelection"
        :bounds="laneBoundsOfSelection"
        unit="px"
        :rotation="laneRotation"
        @change="layoutForm.transformSelection"
        @rotate="onRotateLane"
      />
      <p v-else class="text-muted text-sm">{{ t('editor.transform.empty') }}</p>
    </template>
    <template #corners>
      <LaneCornerFields v-if="movableLanes.length === 1 && movableElements.length === 0" />
      <p v-else class="text-muted text-sm">{{ t('pages.editor.corners.empty') }}</p>
    </template>
  </EditorStudioPanel>
</template>

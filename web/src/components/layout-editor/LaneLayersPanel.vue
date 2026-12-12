<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import EditorLayerList, { type EditorLayer } from '@/components/editor/EditorLayerList.vue';
import EditorStudioPanel from '@/components/editor/EditorStudioPanel.vue';
import EditorBarField from '@/components/editor/EditorBarField.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { useShortcutLabels } from '@/composables/ui/useShortcutLabels';
import { shortcutKeys } from '@/lib/editor/shortcuts';
import { LAYOUT_EDITOR_SHORTCUTS } from '@/lib/layout/layoutEditorShortcuts';
import { LAYOUT_KINDS, LAYOUT_LIMITS } from '@/lib/layout/layout';
import { LANE_GAP_MAX, LANE_GAP_MIN } from '@/lib/layout/lanes';

// The lanes as layers with their lock and visibility, and below them distributing them with the gap between them.
// The list follows the numbers of the lanes, which the properties change, so it does not sort them by dragging.
const { t } = useI18n();
const layoutForm = useLayoutForm();
const { editor, lanes, laneGap } = layoutForm;
const { selection, visibility } = editor;
const { keyLabels } = useShortcutLabels();

// The lanes in the order of their numbers
const layers = computed<EditorLayer[]>(() =>
  lanes.value.map((lane) => ({
    key: lane.id,
    label:
      lane.name ||
      t('pages.editor.lane', {
        number: lane.lane.number,
      }),
    icon: LAYOUT_KINDS.lane.icon,
    locked: lane.locked,
    hidden: visibility.isHidden(lane.id),
    ...(lane.name
      ? {
          badge: String(lane.lane.number),
        }
      : {}),
  })),
);

/** Selects a lane of the list, alone or in addition to the selection. */
function onSelect(id: string, additive: boolean): void {
  if (additive) {
    selection.toggle(id);
    return;
  }
  selection.selectOnly(id);
}

/** Locks or unlocks a lane of the list. */
function onToggleLock(id: string): void {
  const lane = lanes.value.find((element) => element.id === id);
  if (lane) layoutForm.setLocked(id, !lane.locked);
}

/** Changes the gap between the lanes, which distributes them again. */
function onLaneGap(gap: number | null | undefined): void {
  if (typeof gap === 'number') layoutForm.setLaneGap(gap);
}
</script>

<template>
  <EditorStudioPanel
    :tabs="[{ value: 'layers', label: t('pages.editor.lanes') }]"
    storage-key="editor.studio.lanes"
  >
    <template #layers>
      <EditorLayerList
        v-if="layers.length > 0"
        :layers="layers"
        :selected="selection.selected.value"
        renamable
        :name-max="LAYOUT_LIMITS.elementName"
        @select="onSelect"
        @toggle-lock="onToggleLock"
        @toggle-hidden="visibility.toggle"
        @rename="layoutForm.rename"
      />
      <p v-else class="text-muted p-2 text-sm">{{ t('pages.editor.noLanes') }}</p>
    </template>
    <template #layers-footer>
      <!-- Distributing works on all lanes at once, so it sits below their list instead of in the context bar. -->
      <EditorBarField
        icon="i-lucide-between-horizontal-start"
        :label="t('fields.laneGap')"
        :help="t('pages.editor.help.distribute')"
        class="flex-1 pl-1"
      >
        <UInputNumber
          :model-value="laneGap"
          :min="LANE_GAP_MIN"
          :max="LANE_GAP_MAX"
          size="sm"
          :aria-label="t('fields.laneGap')"
          class="w-24"
          @update:model-value="onLaneGap"
        />
      </EditorBarField>
      <UTooltip
        :text="t('pages.editor.alignLanes')"
        :kbds="keyLabels(shortcutKeys(LAYOUT_EDITOR_SHORTCUTS.align))"
      >
        <UButton
          :label="t('pages.editor.distribute')"
          icon="i-lucide-align-vertical-space-around"
          size="sm"
          color="neutral"
          variant="ghost"
          @click="layoutForm.align"
        />
      </UTooltip>
    </template>
  </EditorStudioPanel>
</template>

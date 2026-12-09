<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import EditorLayerList, { type EditorLayer } from '@/components/editor/EditorLayerList.vue';
import EditorStudioPanel from '@/components/editor/EditorStudioPanel.vue';
import HelpHint from '@/components/form/HelpHint.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { useShortcutLabels } from '@/composables/ui/useShortcutLabels';
import { shortcutKeys } from '@/lib/editor/shortcuts';
import { LAYOUT_EDITOR_SHORTCUTS } from '@/lib/layout/layoutEditorShortcuts';
import { LANE_GAP_MAX, LANE_GAP_MIN, LAYOUT_KINDS } from '@/lib/layout/lanes';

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
        number: lane.lane?.number ?? 0,
      }),
    icon: LAYOUT_KINDS.lane.icon,
    locked: lane.locked,
    hidden: visibility.isHidden(lane.id),
    ...(lane.name && lane.lane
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
  if (lane) layoutForm.setLaneLocked(id, !lane.locked);
}

/** Changes the gap between the lanes, which distributes them again. */
function onLaneGap(gap: number | null | undefined): void {
  if (typeof gap === 'number') layoutForm.setLaneGap(gap);
}
</script>

<template>
  <EditorStudioPanel
    :tabs="[{ value: 'layers', label: t('pages.editor.layers') }]"
    storage-key="editor.studio.layers"
    fill
  >
    <template #layers>
      <EditorLayerList
        :layers="layers"
        :selected="selection.selected.value"
        @select="onSelect"
        @toggle-lock="onToggleLock"
        @toggle-hidden="visibility.toggle"
      />
    </template>
    <template #layers-footer>
      <!-- Distributing works on all lanes at once, so it sits below their list instead of in the context bar. -->
      <label class="flex min-w-0 flex-1 items-center gap-2 pl-1">
        <span class="text-muted shrink-0 text-xs font-medium">{{ t('fields.laneGap') }}</span>
        <UInputNumber
          :model-value="laneGap"
          :min="LANE_GAP_MIN"
          :max="LANE_GAP_MAX"
          size="sm"
          class="w-24"
          @update:model-value="onLaneGap"
        />
      </label>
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
      <HelpHint :text="t('pages.editor.help.distribute')" />
    </template>
  </EditorStudioPanel>
</template>

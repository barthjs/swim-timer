<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import type { LayoutElementRequest } from '@/api/types/layout';
import EditorLayerList, {
  type EditorLayer,
  type EditorLayerDrop,
} from '@/components/editor/EditorLayerList.vue';
import EditorStudioPanel from '@/components/editor/EditorStudioPanel.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { useShortcutLabels } from '@/composables/ui/useShortcutLabels';
import type { StackStep } from '@/lib/editor/tree';
import { shortcutKeys } from '@/lib/editor/shortcuts';
import { LAYOUT_EDITOR_SHORTCUTS } from '@/lib/layout/layoutEditorShortcuts';
import { LAYOUT_KINDS, LAYOUT_LIMITS } from '@/lib/layout/layout';
import { elementLabel } from '@/lib/layout/layoutElements';

// The elements above the lanes as layers, the topmost first, which is the stacking order.
// The buttons below change the order and the groups of the selected elements.
const { t } = useI18n();
const { keyLabels } = useShortcutLabels();
const layout = useLayoutForm();
const { editor } = layout;
const { selection, visibility } = editor;

const layers = computed<EditorLayer[]>(() => toLayers(layout.layout.elements));

/** A button of the footer of the layers with its shortcut. */
type LayerAction = {
  key: string;
  icon: string;
  label: string;
  kbds: string[];
  run: () => void;
  disabled: boolean;
};

// The buttons of the footer in their groups, the stacking order and then grouping, with a divider between them
const actionGroups = computed<LayerAction[][]>(() => {
  const none = selection.selected.value.size === 0;
  const restack = (
    step: StackStep,
    shortcut: keyof typeof LAYOUT_EDITOR_SHORTCUTS,
    icon: string,
  ): LayerAction => ({
    key: step,
    icon,
    label: t(`pages.editor.stack.${step}`),
    kbds: keyLabels(shortcutKeys(LAYOUT_EDITOR_SHORTCUTS[shortcut])),
    run: () => layout.restack(step),
    disabled: none,
  });
  return [
    [
      restack('front', 'bringToFront', 'i-lucide-bring-to-front'),
      restack('forward', 'bringForward', 'i-lucide-arrow-up'),
      restack('backward', 'sendBackward', 'i-lucide-arrow-down'),
      restack('back', 'sendToBack', 'i-lucide-send-to-back'),
    ],
    [
      {
        key: 'group',
        icon: 'i-lucide-group',
        label: t('pages.editor.group'),
        kbds: keyLabels(shortcutKeys(LAYOUT_EDITOR_SHORTCUTS.group)),
        run: layout.groupSelection,
        disabled: selection.selected.value.size < 2,
      },
      {
        key: 'ungroup',
        icon: 'i-lucide-ungroup',
        label: t('pages.editor.ungroup'),
        kbds: keyLabels(shortcutKeys(LAYOUT_EDITOR_SHORTCUTS.ungroup)),
        run: layout.ungroupSelection,
        disabled: !layout.selectedElements.value.some((element) => element.group),
      },
    ],
  ];
});

/** Returns elements as layers, the topmost first. */
function toLayers(elements: LayoutElementRequest[]): EditorLayer[] {
  return [...elements].reverse().map((element) => ({
    key: element.id,
    label: elementLabel(element, t, (template) => layout.sampleText(element, template)),
    icon: LAYOUT_KINDS[element.kind].icon,
    locked: element.locked,
    hidden: visibility.isHidden(element.id),
    ...(element.group
      ? {
          children: toLayers(element.group.children),
        }
      : {}),
  }));
}

/** Locks or unlocks an element of the list. */
function onToggleLock(id: string): void {
  const element = layout.locate(id)?.element;
  if (element) layout.setLocked(id, !element.locked);
}

/** Moves a layer above or below another one, which is after or before it in the stacking order. */
function onMove(id: string, target: string, drop: EditorLayerDrop): void {
  layout.moveLayer(id, target, drop === 'above');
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
        v-if="layers.length > 0"
        :layers="layers"
        :selected="selection.selected.value"
        sortable
        renamable
        :name-max="LAYOUT_LIMITS.elementName"
        @select="layout.selectLayer"
        @toggle-lock="onToggleLock"
        @toggle-hidden="visibility.toggle"
        @rename="layout.rename"
        @move="onMove"
      />
      <p v-else class="text-muted p-2 text-sm">{{ t('pages.editor.noElements') }}</p>
    </template>
    <template #layers-footer>
      <template v-for="(group, index) in actionGroups" :key="index">
        <div v-if="index > 0" class="bg-accented mx-1 h-4 w-px"></div>
        <UTooltip
          v-for="action in group"
          :key="action.key"
          :text="action.label"
          :kbds="action.kbds"
        >
          <UButton
            :icon="action.icon"
            size="sm"
            color="neutral"
            variant="ghost"
            :aria-label="action.label"
            :disabled="action.disabled"
            @click="action.run"
          />
        </UTooltip>
      </template>
    </template>
  </EditorStudioPanel>
</template>

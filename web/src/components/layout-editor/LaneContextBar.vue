<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { TextAnchor } from '@/api/types/layout';
import EditorContextBar from '@/components/editor/EditorContextBar.vue';
import HelpHint from '@/components/form/HelpHint.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { useShortcutLabels } from '@/composables/ui/useShortcutLabels';
import { shortcutKeys } from '@/lib/editor/shortcuts';
import { LAYOUT_EDITOR_SHORTCUTS } from '@/lib/layout/layoutEditorShortcuts';
import { LAYOUT_KINDS, LAYOUT_NAME_MAX, TEXT_SIZE_MAX, TEXT_SIZE_MIN } from '@/lib/layout/lanes';

// The fields and actions of the selected lanes in the context toolbar: the name and the number of a single lane,
// the text of all selected lanes, where a field with different values stays empty and a change applies to all,
// and copying their properties, locking, and removing.
const { t } = useI18n();
const { keyLabels } = useShortcutLabels();
const layoutForm = useLayoutForm();
const { selectedLanes, selectedLaneData, lanes } = layoutForm;

const single = computed(() => {
  const [lane] = selectedLanes.value;
  return selectedLanes.value.length === 1 ? lane : undefined;
});

const title = computed(() => {
  const lane = single.value;
  if (!lane?.lane) {
    return t('pages.editor.multipleSelected', {
      n: selectedLanes.value.length,
    });
  }
  return (
    lane.name ||
    t('pages.editor.lane', {
      number: lane.lane.number,
    })
  );
});

const locked = computed(() => selectedLanes.value.every((lane) => lane.locked));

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

/** Returns the key labels of a shortcut of the layout editor for a tooltip. */
function kbds(shortcut: keyof typeof LAYOUT_EDITOR_SHORTCUTS): string[] {
  return keyLabels(shortcutKeys(LAYOUT_EDITOR_SHORTCUTS[shortcut]));
}

/** Applies a typed text size to every selected lane in one undo step. */
function onTextSize(value: number | null | undefined): void {
  if (typeof value !== 'number' || !selectedLaneData.value) return;
  selectedLaneData.value.textSize = value;
  layoutForm.editor.history.commit();
}

/** Applies a chosen text alignment to every selected lane in one undo step. */
function onTextAnchor(value: TextAnchor): void {
  if (!selectedLaneData.value) return;
  selectedLaneData.value.textAnchor = value;
  layoutForm.editor.history.commit();
}
</script>

<template>
  <EditorContextBar
    :label="t('editor.contextBar')"
    :empty-label="t('editor.nothingSelected')"
    :empty="selectedLanes.length === 0 || !selectedLaneData"
  >
    <div class="flex min-w-0 items-center gap-1.5">
      <UIcon :name="LAYOUT_KINDS.lane.icon" class="text-dimmed size-4 shrink-0" />
      <span class="text-highlighted truncate text-sm font-medium">{{ title }}</span>
      <UTooltip :text="t('editor.selectAllOfKind')">
        <UButton
          icon="i-lucide-list-checks"
          size="xs"
          color="neutral"
          variant="ghost"
          :aria-label="t('editor.selectAllOfKind')"
          @click="layoutForm.selectAllOfKind"
        />
      </UTooltip>
    </div>

    <div class="bg-accented h-5 w-px"></div>

    <template v-if="single?.lane">
      <UInput
        :model-value="single.name"
        :maxlength="LAYOUT_NAME_MAX"
        :placeholder="t('pages.editor.laneNamePlaceholder')"
        :aria-label="t('pages.editor.laneName')"
        size="sm"
        class="w-40"
        @update:model-value="(name) => layoutForm.rename(single!.id, String(name))"
      />
      <label class="flex items-center gap-1.5 text-sm">
        <span class="text-muted">{{ t('pages.editor.laneNumber') }}</span>
        <USelect
          :model-value="single.lane.number"
          :items="numberOptions"
          size="sm"
          class="w-16"
          @update:model-value="(value) => layoutForm.changeLaneNumber(single!.id, Number(value))"
        />
        <HelpHint :text="t('pages.editor.help.laneNumber')" />
      </label>
    </template>

    <label v-if="selectedLaneData" class="flex items-center gap-1.5 text-sm">
      <span class="text-muted">{{ t('fields.textSize') }}</span>
      <UInputNumber
        :model-value="selectedLaneData.textSize ?? null"
        :placeholder="selectedLaneData.textSize === undefined ? t('editor.mixed') : undefined"
        :min="TEXT_SIZE_MIN"
        :max="TEXT_SIZE_MAX"
        size="sm"
        class="w-24"
        @update:model-value="onTextSize"
      />
      <HelpHint :text="t('pages.editor.help.textSize')" />
    </label>
    <label v-if="selectedLaneData" class="flex items-center gap-1.5 text-sm">
      <span class="text-muted">{{ t('fields.textAnchor') }}</span>
      <USelect
        :model-value="selectedLaneData.textAnchor"
        :placeholder="selectedLaneData.textAnchor === undefined ? t('editor.mixed') : undefined"
        :items="textAnchorItems"
        size="sm"
        class="w-28"
        @update:model-value="onTextAnchor"
      />
      <HelpHint :text="t('pages.editor.help.textAnchor')" />
    </label>

    <UButton
      icon="i-lucide-arrow-down-up"
      :label="t('editor.reverseNumbers')"
      size="sm"
      color="neutral"
      variant="ghost"
      @click="layoutForm.reverseNumbers"
    />

    <div class="ml-auto flex items-center gap-1">
      <UTooltip v-if="single" :text="t('editor.copyProperties')" :kbds="kbds('copyProperties')">
        <UButton
          icon="i-lucide-paintbrush"
          size="sm"
          color="neutral"
          variant="ghost"
          :aria-label="t('editor.copyProperties')"
          @click="layoutForm.copyProperties"
        />
      </UTooltip>
      <UTooltip :text="t('editor.pasteProperties')" :kbds="kbds('pasteProperties')">
        <UButton
          icon="i-lucide-clipboard-paste"
          size="sm"
          color="neutral"
          variant="ghost"
          :aria-label="t('editor.pasteProperties')"
          :disabled="!layoutForm.copiedProperties.value"
          @click="layoutForm.pasteProperties"
        />
      </UTooltip>
      <UTooltip
        :text="locked ? t('pages.editor.unlock') : t('pages.editor.lock')"
        :kbds="kbds('lock')"
      >
        <UToggle
          :model-value="locked"
          :icon="locked ? 'i-lucide-lock' : 'i-lucide-lock-open'"
          size="sm"
          color="neutral"
          variant="ghost"
          active-color="primary"
          active-variant="soft"
          :aria-label="locked ? t('pages.editor.unlock') : t('pages.editor.lock')"
          @update:model-value="layoutForm.toggleLock"
        />
      </UTooltip>
      <UTooltip :text="t('common.remove')" :kbds="kbds('remove')">
        <UButton
          icon="i-lucide-trash-2"
          size="sm"
          color="error"
          variant="ghost"
          :aria-label="t('common.remove')"
          :disabled="!layoutForm.canRemoveLanes.value"
          @click="layoutForm.removeSelected"
        />
      </UTooltip>
    </div>
  </EditorContextBar>
</template>

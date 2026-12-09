<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DropdownMenuItem } from '@nuxt/ui';

import DocsLink from '@/components/system/DocsLink.vue';
import LayoutNewModal from '@/components/layout-editor/LayoutNewModal.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { useShortcutLabels } from '@/composables/ui/useShortcutLabels';
import { shortcutKeys } from '@/lib/editor/shortcuts';
import { LAYOUT_EDITOR_SHORTCUTS } from '@/lib/layout/layoutEditorShortcuts';

// The file menu with new, import, download, and delete, the button of the document setup,
// and the choice of the stored layout, in the toolbar.
const { t } = useI18n();
const { keyLabels } = useShortcutLabels();
const layoutForm = useLayoutForm();

const layoutSelection = computed<string | undefined>({
  get: () => layoutForm.savedName.value ?? undefined,
  set: (name) => {
    if (name) void layoutForm.selectLayout(name);
  },
});

const importInput = useTemplateRef<HTMLInputElement>('importInput');

const fileItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: t('pages.editor.new'),
      icon: 'i-lucide-plus',
      onSelect: layoutForm.newLayout,
    },
    {
      label: t('pages.editor.importLayout'),
      icon: 'i-lucide-file-up',
      onSelect: () => importInput.value?.click(),
    },
    {
      label: t('pages.editor.downloadLayout'),
      icon: 'i-lucide-file-down',
      disabled: !layoutForm.loaded.value,
      onSelect: layoutForm.downloadLayout,
    },
  ],
  [
    {
      label: t('common.delete'),
      icon: 'i-lucide-trash-2',
      color: 'error',
      disabled: !layoutForm.savedName.value,
      onSelect: () => void layoutForm.deleteLayout(),
    },
  ],
]);

/** Opens the chosen layout file as a new layout. */
function onImportChange(event: Event): void {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0] ?? null;
  // Reset the input so choosing the same file again triggers another change
  input.value = '';
  if (file) void layoutForm.importLayout(file);
}
</script>

<template>
  <!-- The controls take part in the document group of the toolbar, which places them in its row. -->
  <div class="contents">
    <input
      ref="importInput"
      type="file"
      accept=".json,application/json"
      class="hidden"
      @change="onImportChange"
    />
    <UDropdownMenu :items="fileItems" :content="{ align: 'start' }">
      <UButton
        :label="t('pages.editor.file')"
        icon="i-lucide-file"
        trailing-icon="i-lucide-chevron-down"
        size="sm"
        color="neutral"
        variant="ghost"
        :ui="{ label: 'hidden md:inline' }"
        :aria-label="t('pages.editor.file')"
      />
    </UDropdownMenu>
    <UTooltip
      :text="t('pages.editor.documentSetup')"
      :kbds="keyLabels(shortcutKeys(LAYOUT_EDITOR_SHORTCUTS.documentSetup))"
    >
      <UButton
        :label="t('pages.editor.document')"
        icon="i-lucide-file-cog"
        size="sm"
        color="neutral"
        variant="ghost"
        :ui="{ label: 'hidden md:inline' }"
        :aria-label="t('pages.editor.documentSetup')"
        :disabled="!layoutForm.loaded.value"
        @click="layoutForm.documentSetupOpen.value = true"
      />
    </UTooltip>
    <USelectMenu
      v-model="layoutSelection"
      :items="layoutForm.layoutNames.value"
      :search-input="{ placeholder: t('pages.editor.searchLayout') }"
      :placeholder="
        layoutForm.layoutNames.value.length
          ? t('pages.editor.chooseLayout')
          : t('pages.editor.noLayouts')
      "
      :disabled="!layoutForm.layoutNames.value.length"
      :aria-label="t('pages.editor.layout')"
      size="sm"
      class="min-w-0 flex-1 lg:w-56 lg:flex-none"
    >
      <!-- A draft is not in the list yet, so the menu names it and marks it instead of showing the placeholder. -->
      <template v-if="layoutForm.isDraft.value" #default>
        <span class="flex min-w-0 items-center gap-2">
          <span class="truncate">{{ layoutForm.layout.name || t('pages.editor.newLayout') }}</span>
          <UBadge :label="t('pages.editor.draft')" color="info" size="sm" />
        </span>
      </template>
    </USelectMenu>
    <DocsLink page="editor" />

    <LayoutNewModal />
  </div>
</template>

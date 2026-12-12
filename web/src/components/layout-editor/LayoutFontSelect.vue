<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';

import { useLayoutForm } from '@/composables/layout/useLayoutForm';

// Picks a font of the font list by its family and style, each shown in its own font,
// with uploading a font at the end of the list. An undefined font stands for different fonts,
// an empty one for the default font of the browser.
const props = defineProps<{
  font: string | undefined;
}>();

const emit = defineEmits<{
  update: [font: string];
}>();

const { t } = useI18n();
const { files } = useLayoutForm();
const fontInput = useTemplateRef<HTMLInputElement>('fontInput');

const items = computed(() =>
  files.fonts.value.map((font) => ({
    label: [font.family, font.style].filter(Boolean).join(' '),
    value: font.name,
    previewFamily: files.familyOf(font.name),
  })),
);

// A font the list lacks, which the overlay shows in the default font of the browser
const missing = computed(
  () =>
    props.font !== undefined &&
    props.font !== '' &&
    !items.value.some((item) => item.value === props.font),
);

/** Reads the fonts again and loads all of them into the page, so the list can show each in its font. */
async function onOpen(open: boolean): Promise<void> {
  if (!open) return;
  await files.load();
  for (const font of files.fonts.value) void files.ensureFont(font.name);
}

/** Uploads the chosen font file and resets the input, so choosing the same file again uploads it again. */
function onFontChange(event: Event): void {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0];
  input.value = '';
  if (file) void files.uploadFont(file);
}
</script>

<template>
  <input ref="fontInput" type="file" accept=".ttf,.otf" class="hidden" @change="onFontChange" />
  <USelectMenu
    :model-value="font || undefined"
    :placeholder="
      missing
        ? t('editor.text.missingFont')
        : font === undefined
          ? t('editor.mixed')
          : t('editor.text.browserFont')
    "
    :items="items"
    value-key="value"
    size="sm"
    :color="missing ? 'warning' : undefined"
    :highlight="missing"
    :aria-label="t('editor.text.font')"
    :content="{ align: 'start' }"
    :ui="{ content: 'min-w-64' }"
    class="w-44"
    @update:model-value="(value: string) => emit('update', value)"
    @update:open="onOpen"
  >
    <template #empty>{{ t('editor.files.noFonts') }}</template>
    <template #item-label="{ item }">
      <span :style="{ fontFamily: `'${item.previewFamily}', sans-serif` }">{{ item.label }}</span>
    </template>
    <template #content-bottom>
      <div class="border-default flex flex-col border-t p-1">
        <UButton
          :label="t('editor.files.uploadFont')"
          icon="i-lucide-upload"
          size="sm"
          color="neutral"
          variant="ghost"
          :loading="files.uploadingFont.value"
          @click="fontInput?.click()"
        />
      </div>
    </template>
  </USelectMenu>
</template>

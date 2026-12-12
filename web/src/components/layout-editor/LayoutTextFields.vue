<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import type { LayoutTextCase } from '@/api/types/layout';
import EditorBarField from '@/components/editor/EditorBarField.vue';
import EditorTextFields, { type EditorFontOption } from '@/components/editor/EditorTextFields.vue';
import EditorToggleGroup, {
  type EditorToggleItem,
} from '@/components/editor/EditorToggleGroup.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { applyTextChange } from '@/lib/editor/texts';
import { LAYOUT_LIMITS, TEXT_CASES } from '@/lib/layout/layout';
import { usesLane } from '@/lib/overlay/data';

// The fields of the selected texts in the context bar, with the fonts of the server, the placeholders of the overlay,
// and the colors of the palette, followed by the case of the letters, the corners of the background,
// and the lane its placeholders of a lane show, which only texts with such a placeholder offer.
const { t } = useI18n();
const layoutForm = useLayoutForm();
const { files, placeholders, selectedTexts, selectedElements, swatches } = layoutForm;

// The largest font size in points the server accepts
const FONT_SIZE_MAX_PT = 1000;

// The lanes a pool may have, from 0 for pools that number from 0
const LANE_MIN = 0;
const LANE_MAX = 10;

// The largest radius of the corners of the background the field offers, in pixels of the reference resolution
const CORNER_RADIUS_MAX = 1000;

const textCaseItems = computed<EditorToggleItem<LayoutTextCase>[]>(() =>
  TEXT_CASES.map((textCase) => ({
    ...textCase,
    label: t(`editor.text.case.${textCase.value}`),
  })),
);

// The fonts of the application and of the operating system first, then the uploaded ones,
// each shown in its own font in the list.
const fontOptions = computed<EditorFontOption[]>(() =>
  files.fonts.value.map((font) => ({
    name: font.name,
    family: font.family,
    style: font.style,
    previewFamily: files.familyOf(font.name),
    removable: !font.system,
  })),
);

// Whether one of the selected texts shows a lane, which only then has a lane to choose
const showsLane = computed(() =>
  selectedElements.value.some((element) => element.text && usesLane(element.text.template)),
);

/** Reads the fonts again and loads all of them into the page, so the list can show each in its font. */
async function onOpenFonts(): Promise<void> {
  await files.load();
  for (const font of files.fonts.value) void files.ensureFont(font.name);
}

/** Sets the case of the letters of the selected texts. */
function setTextCase(textCase: LayoutTextCase): void {
  if (!selectedTexts.value) return;
  selectedTexts.value.textCase = textCase;
  layoutForm.editor.history.commit();
}

/** Writes a typed number of a field to the selected texts, ignoring an emptied input. */
function setNumber(field: 'lane' | 'cornerRadius', value: number | null | undefined): void {
  if (!selectedTexts.value || typeof value !== 'number') return;
  selectedTexts.value[field] = value;
  layoutForm.editor.history.commit();
}
</script>

<template>
  <template v-if="selectedTexts">
    <EditorTextFields
      :text="selectedTexts"
      :fonts="fontOptions"
      :placeholders="placeholders"
      :template-max="LAYOUT_LIMITS.template"
      :uploading-font="files.uploadingFont.value"
      :font-size-max-pt="FONT_SIZE_MAX_PT"
      :swatches="swatches"
      @update="(change) => applyTextChange(selectedTexts!, change)"
      @open-fonts="onOpenFonts"
      @upload-font="files.uploadFont"
      @remove-font="files.removeFont"
    />

    <EditorToggleGroup
      :items="textCaseItems"
      :value="selectedTexts.textCase"
      :label="t('editor.text.textCase')"
      @select="setTextCase"
    />

    <EditorBarField
      icon="i-lucide-square-round-corner"
      :label="t('pages.editor.cornerRadius')"
      :help="t('pages.editor.help.textRadius')"
    >
      <UInputNumber
        :increment="false"
        :decrement="false"
        :model-value="selectedTexts.cornerRadius ?? null"
        :placeholder="selectedTexts.cornerRadius === undefined ? t('editor.mixed') : undefined"
        :min="0"
        :max="CORNER_RADIUS_MAX"
        size="sm"
        :aria-label="t('pages.editor.cornerRadius')"
        class="w-14"
        @update:model-value="(value) => setNumber('cornerRadius', value)"
      />
    </EditorBarField>

    <EditorBarField
      v-if="showsLane"
      icon="i-lucide-hash"
      :label="t('pages.editor.textLane')"
      :help="t('pages.editor.help.textLane')"
    >
      <UInputNumber
        :increment="false"
        :decrement="false"
        :model-value="selectedTexts.lane ?? null"
        :placeholder="selectedTexts.lane === undefined ? t('editor.mixed') : undefined"
        :min="LANE_MIN"
        :max="LANE_MAX"
        size="sm"
        :aria-label="t('pages.editor.textLane')"
        class="w-14"
        @update:model-value="(value) => setNumber('lane', value)"
      />
    </EditorBarField>
  </template>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import type { LayoutTextCase, PaletteRole } from '@/api/types/layout';
import EditorBarField from '@/components/editor/EditorBarField.vue';
import EditorToggleGroup, {
  type EditorToggleItem,
} from '@/components/editor/EditorToggleGroup.vue';
import ColorField from '@/components/form/ColorField.vue';
import LayoutFontSelect from '@/components/layout-editor/LayoutFontSelect.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import {
  ROW_CORNER_RADIUS_MAX,
  TEXT_CASES,
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
} from '@/lib/layout/layout';
import { PALETTE_ROLES } from '@/lib/overlay/colors';

// The style of the selected lanes, lists, headings, and lane rows: the font, the text size as a share of a row
// or of the box, the case of the letters, the corners, and the colors that differ from the palette of the layout.
// A field with different values stays empty, and a change applies to all of them in one undo step.
const { t } = useI18n();
const layoutForm = useLayoutForm();
const { selectedStyles, swatches } = layoutForm;

const textCaseItems = computed<EditorToggleItem<LayoutTextCase>[]>(() =>
  TEXT_CASES.map((textCase) => ({
    ...textCase,
    label: t(`editor.text.case.${textCase.value}`),
  })),
);

// The colors a widget sets itself, which the button of the colors marks
const ownColors = computed(() =>
  PALETTE_ROLES.some((role) => (selectedStyles.value?.colors[role] ?? '') !== ''),
);

/** Writes a field of the styles and records the change. */
function update(change: () => void): void {
  if (!selectedStyles.value) return;
  change();
  layoutForm.editor.history.commit();
}

/** Applies a typed number of a field, ignoring an emptied input. */
function setNumber(field: 'textSize' | 'cornerRadius', value: number | null | undefined): void {
  if (typeof value !== 'number') return;
  update(() => {
    selectedStyles.value![field] = value;
  });
}

/** Sets the color of a role, or takes it from the palette again with an empty one. */
function setColor(role: PaletteRole, color: string): void {
  update(() => {
    selectedStyles.value!.colors[role] = color;
  });
}
</script>

<template>
  <template v-if="selectedStyles">
    <LayoutFontSelect
      :font="selectedStyles.font"
      @update="(font) => update(() => (selectedStyles!.font = font))"
    />

    <EditorBarField
      icon="i-lucide-a-large-small"
      :label="t('fields.textSize')"
      :help="t('pages.editor.help.textSize')"
    >
      <UInputNumber
        :increment="false"
        :decrement="false"
        :model-value="selectedStyles.textSize ?? null"
        :placeholder="selectedStyles.textSize === undefined ? t('editor.mixed') : undefined"
        :min="TEXT_SIZE_MIN"
        :max="TEXT_SIZE_MAX"
        size="sm"
        :aria-label="t('fields.textSize')"
        class="w-14"
        @update:model-value="(value) => setNumber('textSize', value)"
      />
    </EditorBarField>

    <EditorToggleGroup
      :items="textCaseItems"
      :value="selectedStyles.textCase"
      :label="t('editor.text.textCase')"
      @select="(textCase) => update(() => (selectedStyles!.textCase = textCase))"
    />

    <EditorBarField
      icon="i-lucide-square-round-corner"
      :label="t('pages.editor.cornerRadius')"
      :help="t('pages.editor.help.rowRadius')"
    >
      <UInputNumber
        :increment="false"
        :decrement="false"
        :model-value="selectedStyles.cornerRadius ?? null"
        :placeholder="selectedStyles.cornerRadius === undefined ? t('editor.mixed') : undefined"
        :min="0"
        :max="ROW_CORNER_RADIUS_MAX"
        size="sm"
        :aria-label="t('pages.editor.cornerRadius')"
        class="w-14"
        @update:model-value="(value) => setNumber('cornerRadius', value)"
      />
    </EditorBarField>

    <UPopover :content="{ align: 'start' }">
      <UTooltip :text="t('pages.editor.colors')">
        <UButton
          icon="i-lucide-palette"
          size="sm"
          :color="ownColors ? 'primary' : 'neutral'"
          :variant="ownColors ? 'soft' : 'ghost'"
          :aria-label="t('pages.editor.colors')"
        />
      </UTooltip>
      <template #content>
        <div class="flex w-72 flex-col gap-3 p-3">
          <p class="text-muted text-sm">{{ t('pages.editor.colorsHint') }}</p>
          <UFormField
            v-for="role in PALETTE_ROLES"
            :key="role"
            :label="t(`editor.palette.${role}`)"
          >
            <div class="flex items-center gap-1">
              <ColorField
                :model-value="selectedStyles.colors[role] ?? ''"
                :placeholder="layoutForm.layout.palette[role]"
                :swatches="swatches"
                class="flex-1"
                @update:model-value="(color) => setColor(role, color)"
              />
              <UTooltip :text="t('pages.editor.paletteColor')">
                <UButton
                  icon="i-lucide-rotate-ccw"
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  :disabled="!selectedStyles.colors[role]"
                  :aria-label="t('pages.editor.paletteColor')"
                  @click="setColor(role, '')"
                />
              </UTooltip>
            </div>
          </UFormField>
        </div>
      </template>
    </UPopover>
  </template>
</template>

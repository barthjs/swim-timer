<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import type { LayoutAnimation, LayoutShow } from '@/api/types/layout';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';

// When the selected lanes and elements appear in the overlay and how they appear and disappear,
// in a popover of the context bar. The editor shows every element at once regardless.
const { t } = useI18n();
const layoutForm = useLayoutForm();
const { selectedVisibility } = layoutForm;

const SHOW_VALUES: LayoutShow[] = [
  'always',
  'heat',
  'beforeStart',
  'running',
  'notRunning',
  'finished',
  'official',
  'record',
  'recordNew',
  'recordEqualled',
];

const ANIMATIONS: LayoutAnimation[] = [
  'none',
  'fade',
  'slideLeft',
  'slideRight',
  'slideUp',
  'slideDown',
  'fold',
];

const showItems = computed(() =>
  SHOW_VALUES.map((value) => ({
    label: t(`pages.editor.show.${value}`),
    value,
  })),
);

const animationItems = computed(() =>
  ANIMATIONS.map((value) => ({
    label: t(`pages.editor.animation.${value}`),
    value,
  })),
);

// A visibility other than always, which the button marks
const conditional = computed(() => selectedVisibility.value?.show !== 'always');

/** Sets when the selection appears. */
function setShow(value: LayoutShow): void {
  if (!selectedVisibility.value) return;
  selectedVisibility.value.show = value;
  layoutForm.editor.history.commit();
}

/** Sets how the selection appears and disappears. */
function setAnimation(value: LayoutAnimation): void {
  if (!selectedVisibility.value) return;
  selectedVisibility.value.animation = value;
  layoutForm.editor.history.commit();
}
</script>

<template>
  <UPopover v-if="selectedVisibility" :content="{ align: 'start' }">
    <UTooltip :text="t('pages.editor.visibility')">
      <UButton
        icon="i-lucide-eye"
        size="sm"
        :color="conditional ? 'primary' : 'neutral'"
        :variant="conditional ? 'soft' : 'ghost'"
        :aria-label="t('pages.editor.visibility')"
      />
    </UTooltip>
    <template #content>
      <div class="flex w-72 flex-col gap-3 p-3">
        <UFormField :label="t('pages.editor.showWhen')">
          <USelect
            :model-value="selectedVisibility.show"
            :placeholder="selectedVisibility.show === undefined ? t('editor.mixed') : undefined"
            :items="showItems"
            class="w-full"
            @update:model-value="setShow"
          />
        </UFormField>
        <UFormField :label="t('pages.editor.animationLabel')">
          <USelect
            :model-value="selectedVisibility.animation"
            :placeholder="
              selectedVisibility.animation === undefined ? t('editor.mixed') : undefined
            "
            :items="animationItems"
            class="w-full"
            @update:model-value="setAnimation"
          />
        </UFormField>
        <p class="text-muted text-sm">{{ t('pages.editor.visibilityHint') }}</p>
      </div>
    </template>
  </UPopover>
</template>

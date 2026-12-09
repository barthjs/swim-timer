<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import HelpHint from '@/components/form/HelpHint.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { useRatioLock } from '@/composables/editor/useRatioLock';
import { aspectRatioDiffers } from '@/lib/editor/geometry';
import {
  FRAME_ASPECTS,
  closestResolution,
  findAspect,
  type FrameAspect,
  type FrameSize,
} from '@/lib/layout/frame';
import {
  DIMENSION_MAX,
  DIMENSION_MIN,
  LAYOUT_DESCRIPTION_MAX,
  LAYOUT_NAME_MAX,
  frameOf,
} from '@/lib/layout/lanes';
import { countLabel } from '@/lib/form/validation';

// The selection of the aspect ratio: a common one, or any ratio the fields below give
type AspectChoice = FrameAspect['key'] | 'free';

// The document setup of Affinity: the name of the layout and its reference resolution, with undo and redo.
// The fields belong to the editor page's form, which shows the errors of a failed save,
// and write into the layout at once, so the dialog only closes and saving stays with the toolbar.
const { t } = useI18n();
const layoutForm = useLayoutForm();
const { layout, dirtyForm, documentSetupOpen } = layoutForm;

// While the ratio is locked, the other dimension of the resolution follows a changed one.
// lockedAspect is the common aspect ratio the lock was set to. The selection keeps showing it,
// although sizes rounded to whole pixels do not match it exactly.
const ratioLock = useRatioLock();
const lockedAspect = ref<FrameAspect['key'] | null>(null);

const frame = computed<FrameSize>(() => frameOf(layout));

// An opened layout with a common aspect ratio starts locked to it. The count of opened layouts
// also catches a new draft that follows another draft, whose saved name stays empty.
watch(
  () => layoutForm.openCount.value,
  () => lockToFrame(),
  {
    immediate: true,
  },
);

// Undo, redo, or a typed size can give the frame another aspect ratio.
// The lock then follows the common aspect ratio of the new frame, or ends for any other ratio.
watch(frame, (next) => {
  if (!ratioLock.locked.value) return;
  if (
    !aspectRatioDiffers(next, {
      width: ratioLock.ratio.value,
      height: 1,
    })
  ) {
    return;
  }
  lockToFrame();
});

// The selection shows the locked aspect ratio. An unlocked ratio, or one locked at an uncommon value, is free.
const aspectChoice = computed<AspectChoice>({
  get: () => (ratioLock.locked.value && lockedAspect.value ? lockedAspect.value : 'free'),
  set: (key) => {
    const aspect = FRAME_ASPECTS.find((item) => item.key === key);
    if (!aspect) {
      unlockRatio();
      return;
    }
    lockAspect(aspect);
    if (findAspect(frame.value) === aspect) return;
    const resolution = closestResolution(aspect, frame.value);
    layoutForm.setFrameSize(resolution.width, resolution.height);
  },
});

// The common aspect ratios first, then the free ratio
const aspectItems = computed((): { label: string; value: AspectChoice }[] => [
  ...FRAME_ASPECTS.map((aspect) => ({
    label: aspect.key,
    value: aspect.key,
  })),
  {
    label: t('pages.editor.aspectFree'),
    value: 'free',
  },
]);

// The common resolutions of the selected aspect ratio, or of the ratio the free size has
const resolutions = computed<readonly FrameSize[]>(() => {
  const selected = FRAME_ASPECTS.find((aspect) => aspect.key === aspectChoice.value);
  return (selected ?? findAspect(frame.value))?.resolutions ?? [];
});

/** Locks the ratio at the common aspect ratio of the frame, or unlocks it for any other. */
function lockToFrame(): void {
  const aspect = findAspect(frame.value);
  if (aspect) {
    lockAspect(aspect);
    return;
  }
  unlockRatio();
}

/** Locks the ratio of the resolution at a common aspect ratio. */
function lockAspect(aspect: FrameAspect): void {
  lockedAspect.value = aspect.key;
  ratioLock.lock(aspect.width / aspect.height);
}

/** Locks the ratio of the resolution at its current value, or unlocks it. */
function toggleRatioLock(): void {
  if (ratioLock.locked.value) {
    unlockRatio();
    return;
  }
  lockedAspect.value = findAspect(frame.value)?.key ?? null;
  ratioLock.toggle(layout.frame.width / layout.frame.height);
}

/** Lets the width and the height of the resolution change independently. */
function unlockRatio(): void {
  ratioLock.unlock();
  lockedAspect.value = null;
}

/** Changes the width of the reference resolution, keeping the lanes in place. */
function onFrameWidth(width: number | null | undefined): void {
  if (typeof width !== 'number') return;
  const height = ratioLock.locked.value
    ? clampDimension(ratioLock.heightFor(width))
    : layout.frame.height;
  layoutForm.setFrameSize(width, height);
}

/** Changes the height of the reference resolution, keeping the lanes in place. */
function onFrameHeight(height: number | null | undefined): void {
  if (typeof height !== 'number') return;
  const width = ratioLock.locked.value
    ? clampDimension(ratioLock.widthFor(height))
    : layout.frame.width;
  layoutForm.setFrameSize(width, height);
}

/** Rounds a derived dimension to whole pixels in the range the backend accepts. */
function clampDimension(value: number): number {
  return Math.min(DIMENSION_MAX, Math.max(DIMENSION_MIN, Math.round(value)));
}

/** Reports whether the layout has the given resolution. */
function isCurrentResolution(resolution: FrameSize): boolean {
  return resolution.width === layout.frame.width && resolution.height === layout.frame.height;
}
</script>

<template>
  <UModal v-model:open="documentSetupOpen" :title="t('pages.editor.documentSetup')">
    <template #body>
      <div class="@container flex flex-col gap-3">
        <UFormField
          :label="t('fields.name')"
          :hint="countLabel(layout.name, LAYOUT_NAME_MAX)"
          name="name"
          required
        >
          <UInput
            v-model="layout.name"
            v-bind="dirtyForm.fieldProps('name')"
            :maxlength="LAYOUT_NAME_MAX"
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('fields.description')"
          :hint="countLabel(layout.description ?? '', LAYOUT_DESCRIPTION_MAX)"
          name="description"
        >
          <UInput
            :model-value="layout.description ?? ''"
            v-bind="dirtyForm.fieldProps('description')"
            :maxlength="LAYOUT_DESCRIPTION_MAX"
            class="w-full"
            @update:model-value="(value: string) => (layout.description = value || null)"
            @change="() => layoutForm.editor.history.commit()"
          />
        </UFormField>

        <div class="flex flex-col gap-2">
          <UFormField :label="t('pages.editor.aspectRatio')" name="aspectRatio">
            <template #hint>
              <HelpHint :text="t('pages.editor.help.frameSize')" />
            </template>
            <USelect v-model="aspectChoice" :items="aspectItems" class="w-full" />
          </UFormField>
          <div class="flex items-end gap-2">
            <UFormField
              :label="t('fields.frameWidth')"
              name="frame.width"
              required
              class="min-w-0 flex-1"
            >
              <UInputNumber
                orientation="vertical"
                :model-value="layout.frame.width"
                v-bind="dirtyForm.fieldProps('frame.width')"
                :min="DIMENSION_MIN"
                :max="DIMENSION_MAX"
                class="w-full"
                @update:model-value="onFrameWidth"
              />
            </UFormField>
            <UTooltip
              :text="
                ratioLock.locked.value ? t('pages.editor.unlockRatio') : t('pages.editor.lockRatio')
              "
            >
              <UToggle
                :model-value="ratioLock.locked.value"
                :icon="ratioLock.locked.value ? 'i-lucide-link' : 'i-lucide-link-2-off'"
                color="neutral"
                variant="soft"
                active-color="primary"
                active-variant="soft"
                :aria-label="
                  ratioLock.locked.value
                    ? t('pages.editor.unlockRatio')
                    : t('pages.editor.lockRatio')
                "
                @update:model-value="toggleRatioLock"
              />
            </UTooltip>
            <UFormField
              :label="t('fields.frameHeight')"
              name="frame.height"
              required
              class="min-w-0 flex-1"
            >
              <UInputNumber
                orientation="vertical"
                :model-value="layout.frame.height"
                v-bind="dirtyForm.fieldProps('frame.height')"
                :min="DIMENSION_MIN"
                :max="DIMENSION_MAX"
                class="w-full"
                @update:model-value="onFrameHeight"
              />
            </UFormField>
          </div>
          <div v-if="resolutions.length" class="grid grid-cols-2 gap-1 @sm:grid-cols-4">
            <UButton
              v-for="resolution in resolutions"
              :key="`${resolution.width}x${resolution.height}`"
              :label="`${resolution.width}×${resolution.height}`"
              size="xs"
              class="justify-center px-1.5 tabular-nums"
              :color="isCurrentResolution(resolution) ? 'primary' : 'neutral'"
              :variant="isCurrentResolution(resolution) ? 'soft' : 'outline'"
              @click="layoutForm.setFrameSize(resolution.width, resolution.height)"
            />
          </div>
        </div>
      </div>
    </template>
    <template #footer>
      <UButton :label="t('common.done')" class="ms-auto" @click="documentSetupOpen = false" />
    </template>
  </UModal>
</template>

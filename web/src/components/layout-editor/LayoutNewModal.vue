<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';

import FormModal from '@/components/form/FormModal.vue';
import HelpHint from '@/components/form/HelpHint.vue';
import { useEditDialog } from '@/composables/form/useEditDialog';
import { useFormValidation, type FormErrorTarget } from '@/composables/form/useFormValidation';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { FORM_VALIDATE_ON } from '@/lib/form/validation';
import { FRAME_ASPECTS, type FrameSize } from '@/lib/layout/frame';
import {
  DEFAULT_FRAME_HEIGHT,
  DEFAULT_FRAME_WIDTH,
  DIMENSION_MAX,
  DIMENSION_MIN,
  LAYOUT_KINDS,
  LAYOUT_LIMITS,
} from '@/lib/layout/layout';

// Asks for the name, the reference resolution, and the number of lanes of a new layout,
// whose lanes start evenly spaced in the middle of the image, or which starts without lanes.
// The layout stays a draft in the editor until it is saved, so the dialog stores nothing itself.
type NewLayoutState = {
  name: string;
  width: number;
  height: number;
  laneCount: number;
};

// The lanes a new layout starts with, none, since only an overlay in the perspective of a camera shows them
const DEFAULT_LANE_COUNT = 0;

const { t } = useI18n();
const layoutForm = useLayoutForm();
const form = useTemplateRef<FormErrorTarget>('form');

// The common resolutions of all aspect ratios, which a click takes over
const RESOLUTIONS = FRAME_ASPECTS.flatMap((aspect) => aspect.resolutions);

const {
  open: openProxy,
  state,
  save,
} = useEditDialog<never, NewLayoutState, boolean>({
  open: layoutForm.newLayoutOpen,
  initial: () => ({
    name: '',
    width: DEFAULT_FRAME_WIDTH,
    height: DEFAULT_FRAME_HEIGHT,
    laneCount: DEFAULT_LANE_COUNT,
  }),
  create: async (current) =>
    layoutForm.addLayout(current.name.trim(), current.laneCount, {
      width: current.width,
      height: current.height,
    }),
  form,
});

const { validate } = useFormValidation<NewLayoutState>(() => ({
  name: {
    required: 'required',
    max: LAYOUT_LIMITS.name,
  },
}));

/** Takes a common resolution. */
function applyResolution(resolution: FrameSize): void {
  state.width = resolution.width;
  state.height = resolution.height;
}

/** Reports whether the fields hold a common resolution. */
function isCurrentResolution(resolution: FrameSize): boolean {
  return state.width === resolution.width && state.height === resolution.height;
}
</script>

<template>
  <FormModal
    v-model:open="openProxy"
    :title="t('pages.editor.newLayout')"
    form-id="layout-new-form"
    :submit-label="t('pages.editor.addLayout')"
  >
    <UForm
      id="layout-new-form"
      ref="form"
      :validate-on="FORM_VALIDATE_ON"
      :state="state"
      :validate="validate"
      class="@container flex flex-col gap-4"
      @submit="void save()"
    >
      <UFormField :label="t('fields.name')" name="name" required>
        <UInput v-model="state.name" :maxlength="LAYOUT_LIMITS.name" class="w-full" />
      </UFormField>

      <div class="flex flex-col gap-2">
        <div class="grid grid-cols-2 gap-2">
          <UFormField :label="t('fields.frameWidth')" name="width" required>
            <template #hint>
              <HelpHint :text="t('pages.editor.help.frameSize')" />
            </template>
            <UInputNumber
              v-model="state.width"
              :min="DIMENSION_MIN"
              :max="DIMENSION_MAX"
              class="w-full"
            />
          </UFormField>
          <UFormField :label="t('fields.frameHeight')" name="height" required>
            <UInputNumber
              v-model="state.height"
              :min="DIMENSION_MIN"
              :max="DIMENSION_MAX"
              class="w-full"
            />
          </UFormField>
        </div>
        <div class="grid grid-cols-2 gap-1 @sm:grid-cols-4">
          <UButton
            v-for="resolution in RESOLUTIONS"
            :key="`${resolution.width}x${resolution.height}`"
            :label="`${resolution.width}×${resolution.height}`"
            size="xs"
            class="justify-center px-1.5 tabular-nums"
            :color="isCurrentResolution(resolution) ? 'primary' : 'neutral'"
            :variant="isCurrentResolution(resolution) ? 'soft' : 'outline'"
            @click="applyResolution(resolution)"
          />
        </div>
      </div>

      <UFormField :label="t('pages.editor.laneCount')" name="laneCount" required>
        <template #hint>
          <HelpHint :text="t('pages.editor.help.laneCount')" />
        </template>
        <UInputNumber
          v-model="state.laneCount"
          :min="0"
          :max="LAYOUT_KINDS.lane.count?.max"
          :step="1"
          class="w-full"
        />
      </UFormField>
    </UForm>
  </FormModal>
</template>

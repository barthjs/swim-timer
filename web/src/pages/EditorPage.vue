<script setup lang="ts">
import { computed, onMounted, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { onBeforeRouteLeave } from 'vue-router';
import type { Form, FormErrorEvent, FormSchema } from '@nuxt/ui';

import EditorStudio from '@/components/editor/EditorStudio.vue';
import EditorToolColumn, { type EditorToolItem } from '@/components/editor/EditorToolColumn.vue';
import EditorToolbar from '@/components/editor/EditorToolbar.vue';
import LaneLayersPanel from '@/components/layout-editor/LaneLayersPanel.vue';
import LaneContextBar from '@/components/layout-editor/LaneContextBar.vue';
import LaneTransformPanel from '@/components/layout-editor/LaneTransformPanel.vue';
import LayoutCanvas from '@/components/layout-editor/LayoutCanvas.vue';
import LayoutDocumentModal from '@/components/layout-editor/LayoutDocumentModal.vue';
import LayoutHelpModal from '@/components/layout-editor/LayoutHelpModal.vue';
import LayoutPicker from '@/components/layout-editor/LayoutPicker.vue';
import { useEditorShortcuts } from '@/composables/editor/useEditorShortcuts';
import { useEditorWorkspace } from '@/composables/editor/useEditorWorkspace';
import { useFormValidation } from '@/composables/form/useFormValidation';
import { provideLayoutForm, type LanePlacement } from '@/composables/layout/useLayoutForm';
import { useSaveShortcut } from '@/composables/form/useSaveShortcut';
import { usePasteUpload } from '@/composables/ui/usePasteUpload';
import { useShortcutLabels } from '@/composables/ui/useShortcutLabels';
import { useUnloadGuard } from '@/composables/ui/useUnloadGuard';
import { EDITOR_SHORTCUTS, shortcutKeys } from '@/lib/editor/shortcuts';
import { FORM_VALIDATE_ON } from '@/lib/form/validation';
import {
  LAYOUT_DESCRIPTION_MAX,
  LAYOUT_KINDS,
  LAYOUT_NAME_MAX,
  type EditorLayout,
} from '@/lib/layout/lanes';
import { LAYOUT_EDITOR_SHORTCUTS } from '@/lib/layout/layoutEditorShortcuts';
import { shortcutDefinition } from '@/lib/ui/shortcuts';
import { useLiveStore } from '@/stores/live';

// How far the arrow keys move the selected lanes, in pixels of the reference resolution
const NUDGE_STEP = 1;
const NUDGE_STEP_LARGE = 10;

// The zoom factor of one click on the zoom buttons
const ZOOM_STEP = 1.25;

// The distance of the lines of the grid until the user sets another one, in pixels of the reference resolution
const GRID_STEP_PX = 50;

const { t } = useI18n();
const { keyLabels } = useShortcutLabels();

const form = useTemplateRef<Form<FormSchema>>('form');
const canvas = useTemplateRef<InstanceType<typeof LayoutCanvas>>('canvas');
const layoutForm = provideLayoutForm(form);
const { editor } = layoutForm;
const { selection, history, backgroundImage } = editor;

// The view mode shows the background image with the lanes as the AR overlay draws them.
// A drag or a marquee keeps the keys from changing the lanes under the pointer.
const workspace = useEditorWorkspace({
  storageKey: 'editor',
  onEnterViewMode: () => selection.clear(),
  onEscape: () => selection.clear(),
  onTab: (step) => selection.selectNext(step),
  busy: () => canvas.value?.dragging ?? false,
  gridStep: GRID_STEP_PX,
});
const { sidebarOpen, viewMode, helpOpen, fullscreen, whenEditing, tool } = workspace;

// The tools of the canvas, selecting, moving the canvas, zooming, and drawing a new lane
const tools = computed<EditorToolItem[]>(() => [
  {
    value: 'select',
    icon: 'i-lucide-mouse-pointer-2',
    label: t('editor.tools.select'),
    kbds: keyLabels(shortcutKeys(EDITOR_SHORTCUTS.selectTool)),
  },
  {
    value: 'hand',
    icon: 'i-lucide-hand',
    label: t('editor.tools.hand'),
    tooltip: t('editor.tools.handTooltip'),
    kbds: keyLabels(shortcutKeys(EDITOR_SHORTCUTS.handTool)),
  },
  {
    value: 'zoom',
    icon: 'i-lucide-zoom-in',
    label: t('editor.tools.zoom'),
    kbds: keyLabels(shortcutKeys(EDITOR_SHORTCUTS.zoomTool)),
  },
  {
    value: 'lane',
    icon: LAYOUT_KINDS.lane.icon,
    label: t('pages.editor.addLane'),
    kbds: keyLabels(shortcutKeys(LAYOUT_EDITOR_SHORTCUTS.laneTool)),
    disabled: !layoutForm.canAddLane.value,
  },
]);

// A layout with the most lanes it may hold takes no further one, so the lane tool gives way to selecting
watch(layoutForm.canAddLane, (canAdd) => {
  if (!canAdd && tool.value === 'lane') tool.value = 'select';
});

/** Creates a lane where the lane tool drew or clicked, then goes back to selecting. */
function onDraw(placement: LanePlacement): void {
  layoutForm.addLane(placement);
  tool.value = 'select';
}

// The hidden file input that picks the background image of the layout
const imageInput = useTemplateRef<HTMLInputElement>('imageInput');
const page = useTemplateRef<HTMLElement>('page');

// A pasted image becomes the background image like a picked one
usePasteUpload(
  page,
  (file) => void layoutForm.setBackgroundImage(file),
  'image/*',
  () => layoutForm.loaded.value && !viewMode.value,
);

// The rules repeat the required fields and maximum lengths the server checks for a layout
const { validate } = useFormValidation<EditorLayout>(() => ({
  name: {
    required: 'required',
    max: LAYOUT_NAME_MAX,
  },
  description: {
    max: LAYOUT_DESCRIPTION_MAX,
  },
}));

// Another layout starts fitted, since the zoom and the pan of the last one rarely suit it
watch(
  () => layoutForm.openCount.value,
  () => canvas.value?.resetZoom(),
);

/** Shows the chosen file as the background image and keeps it for the layout. */
function onImageChange(event: Event): void {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0] ?? null;
  // Reset the input so choosing the same file again triggers another change
  input.value = '';
  if (file) void layoutForm.setBackgroundImage(file);
}

const liveStore = useLiveStore();

onMounted(async () => {
  liveStore.connect();
  await layoutForm.loadLayoutNames();

  // Open the first layout right away, so the editor is not empty when layouts exist
  const first = layoutForm.layoutNames.value[0];
  if (first && !layoutForm.loaded.value) {
    await layoutForm.selectLayout(first);
  }
});

// The digit keys select the lane with the number, 0 selects lane 10
const laneShortcuts = Object.fromEntries(
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((digit) => [
    digit,
    whenEditing(() => {
      const number = digit === '0' ? 10 : Number(digit);
      const lane = layoutForm.lanes.value.find((element) => element.lane?.number === number);
      if (lane) selection.selectOnly(lane.id);
    }),
  ]),
);

useEditorShortcuts({
  workspace,
  history,
  canvas: () => canvas.value,
  selectAll: () => {
    if (layoutForm.loaded.value) selection.selectAll();
  },
  pickImage: () => imageInput.value?.click(),
  nudge: layoutForm.nudgeLanes,
  nudgeStep: NUDGE_STEP,
  nudgeStepLarge: NUDGE_STEP_LARGE,
  extra: {
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.lock)]: whenEditing(() => layoutForm.toggleLock()),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.align)]: whenEditing(() => layoutForm.align()),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.laneTool)]: whenEditing(() => {
      if (layoutForm.canAddLane.value) tool.value = 'lane';
    }),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.remove)]: whenEditing(() =>
      layoutForm.removeSelected(),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.removeAlternative)]: whenEditing(() =>
      layoutForm.removeSelected(),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.copyProperties)]: whenEditing(() =>
      layoutForm.copyProperties(),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.pasteProperties)]: whenEditing(() =>
      layoutForm.pasteProperties(),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.documentSetup)]: () => {
      if (layoutForm.loaded.value) layoutForm.documentSetupOpen.value = true;
    },
    ...laneShortcuts,
  },
});

// Ctrl+S also saves while a field of the cards has the focus
const { kbds: saveKbds } = useSaveShortcut(form);

// Saving a draft creates the layout, so the button names that
const saveLabel = computed(() =>
  layoutForm.isDraft.value ? t('common.create') : t('common.save'),
);

// The fields of the document setup, whose errors open it, since they are out of sight in a closed dialog
const DOCUMENT_FIELDS = ['name', 'description', 'frame.'];

/** Opens the document setup when one of its fields has an error. */
function showDocumentErrors(names: (string | undefined)[]): void {
  if (names.some((name) => DOCUMENT_FIELDS.some((field) => name?.startsWith(field)))) {
    layoutForm.documentSetupOpen.value = true;
  }
}

/** Saves the layout and shows the document setup if the server rejected one of its fields. */
async function onSubmit(): Promise<void> {
  await layoutForm.saveLayout();
  showDocumentErrors(form.value?.getErrors().map((error) => error.name) ?? []);
}

/** Shows the document setup if the check before saving found an error in one of its fields. */
function onError(event: FormErrorEvent): void {
  showDocumentErrors(event.errors.map((error) => error.name));
}

useUnloadGuard(() => layoutForm.isDirty.value || layoutForm.isDraft.value);

onBeforeRouteLeave(async () => layoutForm.confirmDiscard());
</script>

<template>
  <!--
    From lg up, the admin layout gives the page the height of its panel, so the canvas size follows
    the layout and not the scroll position. Below lg, the canvas and the tools stack and the page scrolls.
    In fullscreen, the workspace covers the page, so the admin header and the navigation are out of the way.
  -->
  <div
    ref="page"
    class="bg-default flex flex-col gap-2 lg:min-h-0 lg:flex-1"
    :class="{
      'fixed inset-0 z-50 overflow-y-auto p-3 lg:overflow-hidden': fullscreen.isFullscreen.value,
    }"
  >
    <input ref="imageInput" type="file" accept="image/*" class="hidden" @change="onImageChange" />

    <EditorToolbar
      :workspace="workspace"
      :history="history"
      :zoom="canvas?.actualZoom ?? 1"
      :has-selection="selection.selected.value.size > 0"
      :align-count="layoutForm.movableLanes.value.length"
      :image="backgroundImage"
      :image-label="t('pages.editor.backgroundImage')"
      :guides="editor.guides"
      unit="px"
      @zoom-in="canvas?.zoomBy(ZOOM_STEP)"
      @zoom-out="canvas?.zoomBy(1 / ZOOM_STEP)"
      @reset-zoom="canvas?.resetZoom()"
      @zoom-to-selection="canvas?.zoomToSelection()"
      @zoom-to="(factor) => canvas?.zoomToActual(factor)"
      @align="layoutForm.alignSelection"
      @distribute="layoutForm.distributeSelection"
      @pick-image="imageInput?.click()"
      @clear-image="void layoutForm.setBackgroundImage(null)"
    >
      <template #document>
        <LayoutPicker />
      </template>

      <template #actions>
        <UButton
          v-if="layoutForm.isDirty.value"
          :label="t('common.reset')"
          :aria-label="t('common.reset')"
          icon="i-lucide-rotate-ccw"
          size="sm"
          color="neutral"
          variant="outline"
          :ui="{ label: 'hidden sm:inline' }"
          @click="layoutForm.resetLayout"
        />
        <UTooltip :text="saveLabel" :kbds="saveKbds">
          <UButton
            type="submit"
            form="layout-form"
            :label="saveLabel"
            :aria-label="saveLabel"
            icon="i-lucide-save"
            size="sm"
            :ui="{ label: 'hidden sm:inline' }"
            :loading="layoutForm.saving.value"
            :disabled="!layoutForm.loaded.value"
          />
        </UTooltip>
      </template>
    </EditorToolbar>

    <LaneContextBar />

    <UAlert
      v-if="backgroundImage.url.value && backgroundImage.mismatch.value"
      :title="t('pages.editor.imageMismatchTitle')"
      :description="t('pages.editor.imageMismatch')"
      icon="i-lucide-triangle-alert"
      color="warning"
      variant="subtle"
      :ui="{ root: 'px-3 py-2', title: 'text-sm', description: 'text-xs' }"
    />

    <div class="flex flex-col gap-2 lg:min-h-0 lg:flex-1 lg:flex-row">
      <EditorToolColumn
        v-model="tool"
        :tools="tools"
        :disabled="viewMode"
        class="order-1 lg:order-none"
      >
        <div class="bg-accented mx-1 h-5 w-px self-center lg:hidden"></div>
        <UButton
          icon="i-lucide-sliders-horizontal"
          size="sm"
          color="neutral"
          variant="ghost"
          :aria-label="t('editor.settings')"
          class="lg:hidden"
          @click="workspace.toggle(workspace.sidebarOpen)"
        />
      </EditorToolColumn>

      <!--
        Below lg, the column dissolves into the rows of the page, so the tools come right after the canvas,
        where a finger or the wheel over the canvas does not have to scroll past them.
      -->
      <div class="contents lg:flex lg:min-h-0 lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-2">
        <LayoutCanvas
          ref="canvas"
          :view="workspace.view"
          :grid="workspace.grid"
          :tool="tool"
          :view-mode="viewMode"
          @draw="onDraw"
        />
      </div>

      <!-- The form wraps the panels and the document setup, since the save button submits the fields of all. -->
      <UForm
        v-if="layoutForm.loaded.value"
        id="layout-form"
        ref="form"
        :validate-on="FORM_VALIDATE_ON"
        :state="layoutForm.layout"
        :validate="validate"
        class="order-3 contents"
        @submit="onSubmit"
        @error="onError"
      >
        <EditorStudio v-model:open="sidebarOpen" storage-key="editor">
          <LaneTransformPanel />
          <LaneLayersPanel />
        </EditorStudio>
        <LayoutDocumentModal />
      </UForm>
      <UCard v-else-if="sidebarOpen" :ui="{ root: 'bg-elevated' }" class="order-3 lg:w-88">
        <p class="text-muted text-sm">{{ t('pages.editor.emptyState') }}</p>
      </UCard>
    </div>

    <LayoutHelpModal v-model:open="helpOpen" />
  </div>
</template>

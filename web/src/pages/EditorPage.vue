<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { onBeforeRouteLeave, useRoute } from 'vue-router';
import type { DropdownMenuItem, Form, FormErrorEvent, FormSchema } from '@nuxt/ui';
import { useLocalStorage } from '@vueuse/core';

import type { AssetResponse } from '@/api/types/asset';
import EditorStudio from '@/components/editor/EditorStudio.vue';
import EditorToolColumn, { type EditorToolItem } from '@/components/editor/EditorToolColumn.vue';
import EditorToolbar from '@/components/editor/EditorToolbar.vue';
import ElementLayersPanel from '@/components/layout-editor/ElementLayersPanel.vue';
import LaneLayersPanel from '@/components/layout-editor/LaneLayersPanel.vue';
import LayoutCanvas from '@/components/layout-editor/LayoutCanvas.vue';
import LayoutContextBar from '@/components/layout-editor/LayoutContextBar.vue';
import LayoutDocumentModal from '@/components/layout-editor/LayoutDocumentModal.vue';
import LayoutHelpModal from '@/components/layout-editor/LayoutHelpModal.vue';
import LayoutPicker from '@/components/layout-editor/LayoutPicker.vue';
import LayoutTransformPanel from '@/components/layout-editor/LayoutTransformPanel.vue';
import { useEditorShortcuts } from '@/composables/editor/useEditorShortcuts';
import { useEditorWorkspace } from '@/composables/editor/useEditorWorkspace';
import { useFormValidation } from '@/composables/form/useFormValidation';
import {
  provideLayoutForm,
  type CreatedKind,
  type ElementPlacement,
} from '@/composables/layout/useLayoutForm';
import { useSaveShortcut } from '@/composables/form/useSaveShortcut';
import { usePasteUpload } from '@/composables/ui/usePasteUpload';
import { useShortcutLabels } from '@/composables/ui/useShortcutLabels';
import { useUnloadGuard } from '@/composables/ui/useUnloadGuard';
import { EDITOR_SHORTCUTS, shortcutKeys } from '@/lib/editor/shortcuts';
import { FORM_VALIDATE_ON } from '@/lib/form/validation';
import { LAYOUT_KINDS, LAYOUT_LIMITS, type EditorLayout } from '@/lib/layout/layout';
import { LAYOUT_EDITOR_SHORTCUTS } from '@/lib/layout/layoutEditorShortcuts';
import { shortcutDefinition } from '@/lib/ui/shortcuts';
import { useLiveStore } from '@/stores/live';

// How far the arrow keys move the selected lanes and elements, in pixels of the reference resolution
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

// The view mode shows the background image with the layout as the overlay draws it.
// A drag or a marquee keeps the keys from changing the lanes and elements under the pointer.
const workspace = useEditorWorkspace({
  storageKey: 'editor',
  onEnterViewMode: () => selection.clear(),
  onEscape: () => layoutForm.clearSelection(),
  onTab: (step) => selection.selectNext(step),
  busy: () => canvas.value?.dragging ?? false,
  gridStep: GRID_STEP_PX,
});
const { sidebarOpen, viewMode, helpOpen, fullscreen, whenEditing, tool } = workspace;

// The image the image tool places, uploaded when the tool is chosen
const pendingAsset = ref<AssetResponse | null>(null);
// The hidden file input that uploads an image for the image tool
const assetInput = useTemplateRef<HTMLInputElement>('assetInput');

/** Chooses the image tool with an image to place. */
function chooseImageTool(asset: AssetResponse): void {
  pendingAsset.value = asset;
  tool.value = 'image';
}

// The tools of the canvas, selecting, moving the canvas, zooming, and drawing a new lane, text, image, or list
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
  {
    value: 'text',
    icon: LAYOUT_KINDS.text.icon,
    label: t('pages.editor.addText'),
    kbds: keyLabels(shortcutKeys(LAYOUT_EDITOR_SHORTCUTS.textTool)),
    disabled: !canAddElement.value,
  },
  {
    value: 'image',
    icon: 'i-lucide-image-plus',
    label: t('pages.editor.addImage'),
    kbds: keyLabels(shortcutKeys(LAYOUT_EDITOR_SHORTCUTS.imageTool)),
    disabled: !canAddElement.value,
    action: () => assetInput.value?.click(),
  },
  {
    value: 'splits',
    icon: LAYOUT_KINDS.splits.icon,
    label: t('pages.editor.addSplits'),
    disabled: !canAddElement.value,
  },
  {
    value: 'startList',
    icon: LAYOUT_KINDS.startList.icon,
    label: t('pages.editor.addStartList'),
    disabled: !canAddElement.value,
  },
  {
    value: 'heading',
    icon: LAYOUT_KINDS.heading.icon,
    label: t('pages.editor.addHeading'),
    disabled: !canAddElement.value,
  },
  {
    value: 'laneRow',
    icon: LAYOUT_KINDS.laneRow.icon,
    label: t('pages.editor.addLaneRow'),
    disabled: !canAddElement.value,
  },
]);

// Whether a further element fits on the top level of the layout
const canAddElement = computed(() => layoutForm.layout.elements.length < LAYOUT_LIMITS.elements);

// A layout that takes no further lane or element of the chosen tool gives way to selecting
watch(
  () =>
    (tool.value === 'lane' && !layoutForm.canAddLane.value) ||
    (['text', 'image', 'splits', 'startList', 'heading', 'laneRow'].includes(tool.value) &&
      !canAddElement.value),
  (full) => {
    if (full) tool.value = 'select';
  },
);

/** Creates the lane or the element of the chosen tool where it was drawn or clicked, then goes back to selecting. */
function onDraw(placement: ElementPlacement): void {
  if (tool.value === 'image') {
    if (pendingAsset.value) layoutForm.addImage(pendingAsset.value, placement);
  } else if (isCreatedKind(tool.value)) {
    layoutForm.addKind(tool.value, placement);
  }
  tool.value = 'select';
}

/** Reports whether a tool creates a lane, a text, a list, a heading, or a lane row. */
function isCreatedKind(value: string): value is CreatedKind {
  return ['lane', 'text', 'splits', 'startList', 'heading', 'laneRow'].includes(value);
}

/** Uploads the chosen image and chooses the image tool with it. */
async function onAssetChange(event: Event): Promise<void> {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const file = input.files?.[0] ?? null;
  // Resetting the input lets choosing the same file again trigger another change
  input.value = '';
  if (!file) return;
  const asset = await layoutForm.files.uploadAsset(file);
  if (asset) chooseImageTool(asset);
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
    max: LAYOUT_LIMITS.name,
  },
  description: {
    max: LAYOUT_LIMITS.description,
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
const route = useRoute();

// Whether the safe areas of television show and snap like the guides, which the browser keeps
const safeAreas = useLocalStorage('editor.safeAreas', true);
const safeAreaViewItems = computed<DropdownMenuItem[]>(() => [
  {
    label: t('pages.editor.safeAreas'),
    icon: 'i-lucide-scan',
    type: 'checkbox',
    checked: safeAreas.value,
    onUpdateChecked: (checked: boolean) => {
      safeAreas.value = checked;
    },
    // The menu stays open like for the other view options
    onSelect: (event: Event) => event.preventDefault(),
  },
]);

onMounted(async () => {
  liveStore.connect();
  await Promise.all([layoutForm.loadLayouts(), layoutForm.files.load()]);

  // The layout that ?layout= in the address names opens first, else the first one,
  // so the editor is not empty when layouts exist.
  const requested = typeof route.query.layout === 'string' ? route.query.layout : null;
  if (requested && layoutForm.layoutNames.value.includes(requested)) {
    await layoutForm.selectLayout(requested);
    return;
  }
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
      const lane = layoutForm.lanes.value.find((element) => element.lane.number === number);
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
  nudge: layoutForm.nudge,
  nudgeStep: NUDGE_STEP,
  nudgeStepLarge: NUDGE_STEP_LARGE,
  extra: {
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.lock)]: whenEditing(() => layoutForm.toggleLock()),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.align)]: whenEditing(() => layoutForm.align()),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.laneTool)]: whenEditing(() => {
      if (layoutForm.canAddLane.value) tool.value = 'lane';
    }),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.textTool)]: whenEditing(() => {
      if (canAddElement.value) tool.value = 'text';
    }),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.imageTool)]: whenEditing(() => {
      if (canAddElement.value) assetInput.value?.click();
    }),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.copy)]: whenEditing(() =>
      layoutForm.copyElements(),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.paste)]: whenEditing(() =>
      layoutForm.pasteElements(),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.duplicate)]: whenEditing(() =>
      layoutForm.duplicateElements(),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.group)]: whenEditing(() =>
      layoutForm.groupSelection(),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.ungroup)]: whenEditing(() =>
      layoutForm.ungroupSelection(),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.bringForward)]: whenEditing(() =>
      layoutForm.restack('forward'),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.sendBackward)]: whenEditing(() =>
      layoutForm.restack('backward'),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.bringToFront)]: whenEditing(() =>
      layoutForm.restack('front'),
    ),
    [shortcutDefinition(LAYOUT_EDITOR_SHORTCUTS.sendToBack)]: whenEditing(() =>
      layoutForm.restack('back'),
    ),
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
const DOCUMENT_FIELDS = ['name', 'description', 'frame.', 'background.', 'palette.', 'format.'];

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
    <input
      ref="assetInput"
      type="file"
      accept="image/png,image/jpeg"
      class="hidden"
      @change="onAssetChange"
    />

    <EditorToolbar
      :workspace="workspace"
      :history="history"
      :zoom="canvas?.actualZoom ?? 1"
      :has-selection="selection.selected.value.size > 0"
      :align-count="layoutForm.movableCount.value"
      :image="backgroundImage"
      :image-label="t('pages.editor.backgroundImage')"
      :guides="editor.guides"
      :extra-view-items="safeAreaViewItems"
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

    <LayoutContextBar />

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
          :safe-areas="safeAreas"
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
          <LayoutTransformPanel />
          <ElementLayersPanel />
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

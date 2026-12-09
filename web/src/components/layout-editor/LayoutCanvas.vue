<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ContextMenuItem } from '@nuxt/ui';

import EditorCanvasFrame from '@/components/editor/EditorCanvasFrame.vue';
import LaneCanvas from '@/components/layout-editor/LaneCanvas.vue';
import LanePreview from '@/components/layout-editor/LanePreview.vue';
import { EDITOR_SURFACE_ATTRIBUTE, useEditorCanvas } from '@/composables/editor/useEditorCanvas';
import { useAlignMenuItems } from '@/composables/editor/useAlignMenuItems';
import type { EditorGrid, EditorViewOptions } from '@/composables/editor/useEditorWorkspace';
import { useLaneDrag } from '@/composables/layout/useLaneDrag';
import { useRectangleDraw } from '@/composables/editor/useRectangleDraw';
import { useLayoutForm, type LanePlacement } from '@/composables/layout/useLayoutForm';
import { gridTargets, mergeTargets } from '@/lib/editor/snap';
import type { Bounds } from '@/lib/editor/geometry';
import { frameOf, laneBounds, liveFirstLane, polygonPoints } from '@/lib/layout/lanes';
import { useLiveStore } from '@/stores/live';

// The reference resolution of the open layout as the editing canvas, with zoom and pan,
// and the context menu of the selected lanes.
const props = defineProps<{
  view: EditorViewOptions;
  grid: EditorGrid;
  // The tool the left button uses, select, hand, zoom, or the lane tool that draws a new lane
  tool: string;
  // Shows the lanes as the AR overlay draws them, without the view options, and blocks editing
  viewMode: boolean;
}>();

const emit = defineEmits<{
  // The lane tool drew bounds or was clicked
  draw: [placement: LanePlacement];
}>();

// The free space around the fitted canvas, which keeps it clear of the rulers
const CANVAS_PADDING = 32;

const layoutForm = useLayoutForm();
const { layout, editor, loaded } = layoutForm;
const { selection, visibility, backgroundImage } = editor;

// The lanes that are drawn, without the hidden ones
const visibleLanes = computed(() =>
  layoutForm.lanes.value.filter((lane) => !visibility.isHidden(lane.id)),
);

// The live heat tells from which number the pool counts its lanes,
// so the labels and the preview show the lanes of the heat as the AR overlay maps them.
const liveStore = useLiveStore();
const firstLane = computed(() => liveFirstLane(liveStore.state));

const canvas = useEditorCanvas({
  guides: editor.guides,
  contentWidth: () => layout.frame.width,
  contentHeight: () => layout.frame.height,
  padding: CANVAS_PADDING,
  // One pixel of the reference resolution is one pixel of the screen at 100 percent
  actualScale: 1,
  selection,
  // Locked and hidden lanes keep their place, so the marquee leaves them out
  items: () =>
    visibleLanes.value
      .filter((lane) => !lane.locked)
      .map((lane): [string, Bounds] => [lane.id, laneBounds(lane)]),
  gesture: () => editor.dragging.value || draw.drawing.value !== null,
  viewMode: () => props.viewMode,
  panWithPrimary: () => props.tool === 'hand',
  zoomWithPrimary: () => props.tool === 'zoom',
});
const { viewport } = canvas;

const laneDrag = useLaneDrag(
  {
    snapping: () => props.view.snapping.value,
    toFrame: viewport.clientToContent,
    scale: viewport.scale,
    // The guides only snap while the rulers show them, the grid while it shows
    guides: () =>
      mergeTargets(
        props.view.rulers.value
          ? editor.guides.targets()
          : {
              x: [],
              y: [],
            },
        gridShown.value
          ? gridTargets(frameOf(layout), minorStep.value)
          : {
              x: [],
              y: [],
            },
      ),
  },
  layoutForm,
);

const gridShown = computed(() => props.view.grid.value && !props.viewMode);

// The distance of the minor lines of the grid, which the lanes snap to
const minorStep = computed(
  () => props.grid.step.value / Math.max(1, props.grid.subdivisions.value),
);

// The lane tool draws a new lane on the canvas, a click places one in its default size
const creating = computed(
  () => props.tool === 'lane' && !props.viewMode && layoutForm.canAddLane.value,
);
const draw = useRectangleDraw({
  toContent: viewport.clientToContent,
  onDraw: (bounds, start) =>
    emit('draw', {
      bounds,
      start,
    }),
});

// The bounds the lane tool draws, in pixels of the reference resolution
const drawingStyle = computed(() => {
  const bounds = draw.drawing.value;
  if (!bounds) return null;
  return {
    left: `${bounds.minX}px`,
    top: `${bounds.minY}px`,
    width: `${bounds.maxX - bounds.minX}px`,
    height: `${bounds.maxY - bounds.minY}px`,
  };
});

const { t } = useI18n();
const { alignMenuItems } = useAlignMenuItems();

// The actions on the selected lanes, which a right click on the canvas offers
const contextItems = computed<ContextMenuItem[][]>(() => {
  const none = selection.selected.value.size === 0;
  return [
    [
      {
        label: t('pages.editor.addLane'),
        icon: 'i-lucide-plus',
        disabled: !layoutForm.canAddLane.value,
        onSelect: () => layoutForm.addLane(),
      },
      {
        label: t('editor.copyProperties'),
        icon: 'i-lucide-paintbrush',
        disabled: selection.selected.value.size !== 1,
        onSelect: () => layoutForm.copyProperties(),
      },
      {
        label: t('editor.pasteProperties'),
        icon: 'i-lucide-clipboard-paste',
        disabled: none || !layoutForm.copiedProperties.value,
        onSelect: () => layoutForm.pasteProperties(),
      },
    ],
    [
      {
        label: t('pages.editor.toggleLock'),
        icon: 'i-lucide-lock',
        disabled: none,
        onSelect: () => layoutForm.toggleLock(),
      },
      {
        label: t('pages.editor.hideLanes'),
        icon: 'i-lucide-eye-off',
        disabled: none,
        onSelect: () => selection.selected.value.forEach((id) => visibility.toggle(id)),
      },
      {
        label: t('editor.selectAllOfKind'),
        icon: 'i-lucide-list-checks',
        onSelect: () => layoutForm.selectAllOfKind(),
      },
      {
        label: t('editor.align.title'),
        icon: 'i-lucide-align-center-vertical',
        disabled: layoutForm.movableLanes.value.length === 0,
        children: alignMenuItems(
          layoutForm.movableLanes.value.length,
          layoutForm.alignSelection,
          layoutForm.distributeSelection,
        ),
      },
    ],
    [
      {
        label: t('common.remove'),
        icon: 'i-lucide-trash-2',
        color: 'error',
        disabled: none || !layoutForm.canRemoveLanes.value,
        onSelect: () => layoutForm.removeSelected(),
      },
    ],
  ];
});

/** Selects the lane a right click hit, unless it is selected already, so the menu acts on it. */
function onLaneContext(id: string): void {
  if (!selection.has(id)) selection.selectOnly(id);
}
const previewShown = computed(() => props.view.preview.value || props.viewMode);

// --editor-px is one screen pixel in pixels of the reference resolution,
// so outlines, labels, and handles keep their size at every zoom.
const canvasStyle = computed(() => ({
  ...viewport.contentStyle.value,
  '--editor-px': `${1 / viewport.scale.value}px`,
  '--grid-step': `${props.grid.step.value}px`,
  '--grid-minor-step': `${minorStep.value}px`,
}));

/** Fills the canvas with the selected lanes. */
function zoomToSelection(): void {
  canvas.zoomToBounds(layoutForm.selectionBounds.value);
}

defineExpose({
  actualZoom: canvas.actualZoom,
  dragging: canvas.dragging,
  zoomBy: viewport.zoomBy,
  resetZoom: viewport.resetZoom,
  zoomToActual: canvas.zoomToActual,
  zoomToSelection,
});
</script>

<template>
  <!--
    From lg up, the canvas takes the space the flex layout gives it.
    On narrow screens it has a fixed height, so the cards below stay reachable.
  -->
  <UContextMenu :items="contextItems" :disabled="viewMode || creating">
    <EditorCanvasFrame
      :canvas="canvas"
      :content="frameOf(layout)"
      :feedback="laneDrag.feedback.value"
      unit="px"
      :show-rulers="view.rulers.value"
      :show-guides="view.guides.value"
      :show-loupe="view.loupe.value && laneDrag.mode.value === 'corner'"
      :view-mode="viewMode"
      class="h-canvas min-h-72 lg:h-auto lg:min-h-0 lg:flex-1"
      :class="{ 'cursor-crosshair': creating }"
    >
      <div
        v-bind="{ [EDITOR_SURFACE_ATTRIBUTE]: '' }"
        class="bg-default absolute top-0 left-0 shadow-lg"
        :class="{ 'editor-grid': gridShown }"
        :style="canvasStyle"
      >
        <img
          v-if="backgroundImage.url.value"
          :src="backgroundImage.url.value"
          alt=""
          class="pointer-events-none absolute inset-0 size-full object-fill"
          :style="{ opacity: backgroundImage.opacity.value }"
          @load="backgroundImage.onLoad"
        />

        <LanePreview v-if="loaded && previewShown" :layout="layout" :first-lane="firstLane" />

        <LaneCanvas
          v-if="loaded && !viewMode"
          :lanes="visibleLanes"
          :selected-lanes="selection.selected.value"
          :active-lane-id="selection.active.value"
          :first-lane="firstLane"
          :outline-only="view.preview.value"
          @lane-down="laneDrag.startLaneDrag"
          @corner-down="laneDrag.startCornerDrag"
          @rotate-down="laneDrag.startRotate"
          @lane-context="onLaneContext"
        />

        <div
          v-if="drawingStyle"
          class="border-primary bg-primary/10 pointer-events-none absolute border"
          :style="drawingStyle"
        ></div>
      </div>

      <!-- The lane tool takes every press on the canvas, so it draws instead of selecting. -->
      <div
        v-if="creating"
        class="absolute inset-0 z-30 cursor-crosshair touch-none"
        @pointerdown.left.stop="draw.startDraw"
      ></div>

      <template #loupe="{ strokeWidth }">
        <img
          v-if="backgroundImage.url.value"
          :src="backgroundImage.url.value"
          alt=""
          class="absolute inset-0 size-full object-fill"
        />
        <svg class="absolute inset-0 size-full overflow-visible">
          <polygon
            v-for="lane in layout.elements"
            :key="lane.id"
            :points="polygonPoints(lane)"
            class="loupe-outline"
            :stroke-width="strokeWidth"
          />
        </svg>
      </template>
    </EditorCanvasFrame>
  </UContextMenu>
</template>

<style scoped>
/* The main lines of the grid and fainter minor lines between them, each one screen pixel wide. */
.editor-grid {
  background-size:
    var(--grid-step) var(--grid-step),
    var(--grid-step) var(--grid-step),
    var(--grid-minor-step) var(--grid-minor-step),
    var(--grid-minor-step) var(--grid-minor-step);
  background-image:
    linear-gradient(
      to right,
      var(--color-editor-grid) var(--editor-px),
      transparent var(--editor-px)
    ),
    linear-gradient(
      to bottom,
      var(--color-editor-grid) var(--editor-px),
      transparent var(--editor-px)
    ),
    linear-gradient(
      to right,
      color-mix(in oklab, var(--color-editor-grid) 40%, transparent) var(--editor-px),
      transparent var(--editor-px)
    ),
    linear-gradient(
      to bottom,
      color-mix(in oklab, var(--color-editor-grid) 40%, transparent) var(--editor-px),
      transparent var(--editor-px)
    );
}

.loupe-outline {
  fill: none;
  stroke: var(--color-editor-lane);
}
</style>

<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ContextMenuItem } from '@nuxt/ui';

import EditorCanvasFrame from '@/components/editor/EditorCanvasFrame.vue';
import EditorSelectionFrame from '@/components/editor/EditorSelectionFrame.vue';
import LaneCanvas from '@/components/layout-editor/LaneCanvas.vue';
import LanePreview from '@/components/layout-editor/LanePreview.vue';
import LayoutElementView from '@/components/layout-editor/LayoutElementView.vue';
import { EDITOR_SURFACE_ATTRIBUTE, useEditorCanvas } from '@/composables/editor/useEditorCanvas';
import { useAlignMenuItems } from '@/composables/editor/useAlignMenuItems';
import { useBoxDrag } from '@/composables/editor/useBoxDrag';
import type { EditorGrid, EditorViewOptions } from '@/composables/editor/useEditorWorkspace';
import { useRectangleDraw } from '@/composables/editor/useRectangleDraw';
import { useLaneDrag } from '@/composables/layout/useLaneDrag';
import {
  useLayoutForm,
  type CreatedKind,
  type ElementPlacement,
} from '@/composables/layout/useLayoutForm';
import { boxElements, elementBounds, elementFrame, type EditorFrame } from '@/lib/editor/boxes';
import type { Bounds } from '@/lib/editor/geometry';
import { gridTargets, mergeTargets } from '@/lib/editor/snap';
import { MM_PER_PT } from '@/lib/editor/texts';
import { LAYOUT_LIMITS, frameOf } from '@/lib/layout/layout';
import { laneBounds, liveFirstLane, polygonPoints } from '@/lib/layout/lanes';
import { SAFE_AREAS, safeAreaBounds, safeAreaTargets } from '@/lib/layout/safeAreas';
import { layoutChildren } from '@/lib/layout/layoutElements';
import { resolveColor, withOpacity } from '@/lib/overlay/colors';
import { useLiveStore } from '@/stores/live';

// The reference resolution of the open layout as the editing canvas with the lanes below the elements,
// with zoom and pan, the tools that create lanes and elements, editing a text in place,
// and the context menu of the selection.
const props = defineProps<{
  view: EditorViewOptions;
  grid: EditorGrid;
  // The tool the left button uses, select, hand, zoom, or a tool that draws a new lane or element
  tool: string;
  // Shows the layout as the overlay draws it, without the view options, and blocks editing
  viewMode: boolean;
  // Whether the safe areas of television show, which items then snap to
  safeAreas: boolean;
}>();

const emit = defineEmits<{
  // A tool that creates lanes or elements drew bounds or was clicked
  draw: [placement: ElementPlacement];
}>();

// The free space around the fitted canvas, which keeps it clear of the rulers
const CANVAS_PADDING = 32;

// The screen pixels per millimeter of a text, the 96 pixels per inch of CSS
const PIXELS_PER_MM = 96 / 25.4;

// The kinds the tools create, besides selecting, moving the canvas, and zooming
const CREATED_KINDS: readonly string[] = [
  'lane',
  'text',
  'splits',
  'startList',
  'heading',
  'laneRow',
] satisfies CreatedKind[];

const { t } = useI18n();
const layoutForm = useLayoutForm();
const { layout, editor, loaded } = layoutForm;
const { selection, visibility, backgroundImage } = editor;

// The lanes that are drawn, without the hidden ones
const visibleLanes = computed(() =>
  layoutForm.lanes.value.filter((lane) => !visibility.isHidden(lane.id)),
);

// The live heat tells from which number the pool counts its lanes,
// so the labels and the preview show the lanes of the heat as the overlay maps them.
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
  // Locked and hidden lanes and elements keep their place, so the marquee leaves them out
  items: () => [
    ...visibleLanes.value
      .filter((lane) => !lane.locked)
      .map((lane): [string, Bounds] => [lane.id, laneBounds(lane)]),
    ...layoutForm.levelElements.value.flatMap((element): [string, Bounds][] =>
      layoutForm.isLocked(element.id) || layoutForm.isHidden(element.id)
        ? []
        : [[element.id, elementBounds(element, layoutChildren, layoutForm.content.value)]],
    ),
  ],
  gesture: () => editor.dragging.value || draw.drawing.value !== null,
  viewMode: () => props.viewMode,
  panWithPrimary: () => props.tool === 'hand',
  zoomWithPrimary: () => props.tool === 'zoom',
});
const { viewport } = canvas;

// The guides only snap while the rulers show them, the grid and the safe areas while they show
const snapGuides = () =>
  mergeTargets(
    safeAreasShown.value
      ? safeAreaTargets(frameOf(layout))
      : {
          x: [],
          y: [],
        },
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
  );

const laneDrag = useLaneDrag(
  {
    snapping: () => props.view.snapping.value,
    toFrame: viewport.clientToContent,
    scale: viewport.scale,
    guides: snapGuides,
  },
  layoutForm,
);

const elementDrag = useBoxDrag(
  {
    snapping: () => props.view.snapping.value,
    toContent: viewport.clientToContent,
    scale: viewport.scale,
    guides: snapGuides,
  },
  layoutForm.boxModel,
);

// What the gesture of the lanes or of the elements aligned with, whichever runs
const feedback = computed(() =>
  laneDrag.mode.value ? laneDrag.feedback.value : elementDrag.feedback.value,
);

const gridShown = computed(() => props.view.grid.value && !props.viewMode);
const safeAreasShown = computed(() => props.safeAreas && !props.viewMode);

// The rectangles of the safe areas in pixels of the reference resolution, which the canvas is laid out in
const safeAreaRects = computed(() =>
  SAFE_AREAS.map((area) => {
    const bounds = safeAreaBounds(frameOf(layout), area);
    return {
      area,
      x: bounds.minX,
      y: bounds.minY,
      width: bounds.maxX - bounds.minX,
      height: bounds.maxY - bounds.minY,
    };
  }),
);
const previewShown = computed(() => props.view.preview.value || props.viewMode);

// The distance of the minor lines of the grid, which the lanes and the elements snap to
const minorStep = computed(
  () => props.grid.step.value / Math.max(1, props.grid.subdivisions.value),
);

// A tool that creates a lane or an element draws it on the canvas, a click places one in its default size
const creating = computed(() => {
  if (props.viewMode || !CREATED_KINDS.includes(props.tool)) return false;
  return props.tool === 'lane' ? layoutForm.canAddLane.value : layoutForm.canAdd();
});
const draw = useRectangleDraw({
  toContent: viewport.clientToContent,
  onDraw: (bounds, start) =>
    emit('draw', {
      bounds,
      start,
    }),
});

// The bounds a tool draws, in pixels of the reference resolution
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

// The background the overlay fills the image with, if the layout sets one
const background = computed(() => {
  const { enabled, color, opacity } = layout.background;
  return enabled ? withOpacity(resolveColor(color, layout.palette), opacity) : null;
});

// The frames of the selected elements, a turned box as it lies, and the handles around the elements that can move
const selectionFrames = computed(() =>
  layoutForm.selectedElements.value.map((element) =>
    elementFrame(element, layoutChildren, layoutForm.content.value),
  ),
);
const handlesFrame = computed<EditorFrame | null>(() => {
  const bounds = layoutForm.movableBounds.value;
  if (!bounds || layoutForm.movableLanes.value.length > 0) return null;
  return {
    bounds,
    rotationDeg: layoutForm.movableRotation.value ?? 0,
  };
});

// The frames and their handles keep their size on the screen at every zoom,
// so their layer undoes the scale of the canvas: it spans the image in screen pixels and shrinks back to its size.
const selectionLayerStyle = computed(() => ({
  width: `${layout.frame.width * viewport.scale.value}px`,
  height: `${layout.frame.height * viewport.scale.value}px`,
  transform: `scale(${1 / viewport.scale.value})`,
  transformOrigin: '0 0',
}));

// --editor-px is one screen pixel in pixels of the reference resolution,
// so outlines, labels, and handles keep their size at every zoom.
const canvasStyle = computed(() => ({
  ...viewport.contentStyle.value,
  '--editor-px': `${1 / viewport.scale.value}px`,
  '--grid-step': `${props.grid.step.value}px`,
  '--grid-minor-step': `${minorStep.value}px`,
}));

const { alignMenuItems } = useAlignMenuItems();

// The actions on the selected lanes and elements, which a right click on the canvas offers
const contextItems = computed<ContextMenuItem[][]>(() => {
  const none = selection.selected.value.size === 0;
  const elements = layoutForm.selectedElements.value;
  return [
    [
      {
        label: t('pages.editor.addLane'),
        icon: 'i-lucide-plus',
        disabled: !layoutForm.canAddLane.value,
        onSelect: () => layoutForm.addLane(),
      },
      {
        label: t('pages.editor.context.copy'),
        icon: 'i-lucide-copy',
        disabled: elements.length === 0,
        onSelect: () => layoutForm.copyElements(),
      },
      {
        label: t('pages.editor.context.paste'),
        icon: 'i-lucide-clipboard-paste',
        onSelect: () => layoutForm.pasteElements(),
      },
      {
        label: t('pages.editor.context.duplicate'),
        icon: 'i-lucide-copy-plus',
        disabled: elements.length === 0,
        onSelect: () => layoutForm.duplicateElements(),
      },
      {
        label: t('editor.copyProperties'),
        icon: 'i-lucide-paintbrush',
        disabled: !layoutForm.canCopyProperties.value,
        onSelect: () => layoutForm.copyProperties(),
      },
      {
        label: t('editor.pasteProperties'),
        icon: 'i-lucide-paint-roller',
        disabled: !layoutForm.canPasteProperties.value,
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
        label: t('pages.editor.context.hide'),
        icon: 'i-lucide-eye-off',
        disabled: none,
        onSelect: () => selection.selected.value.forEach((id) => visibility.toggle(id)),
      },
      {
        label: t('pages.editor.context.order'),
        icon: 'i-lucide-layers',
        disabled: elements.length === 0,
        children: (['front', 'forward', 'backward', 'back'] as const).map((step) => ({
          label: t(`pages.editor.stack.${step}`),
          onSelect: () => layoutForm.restack(step),
        })),
      },
      {
        label: t('pages.editor.group'),
        icon: 'i-lucide-group',
        disabled: elements.length < 2,
        onSelect: () => layoutForm.groupSelection(),
      },
      {
        label: t('pages.editor.ungroup'),
        icon: 'i-lucide-ungroup',
        disabled: !elements.some((element) => element.group),
        onSelect: () => layoutForm.ungroupSelection(),
      },
      {
        label: t('editor.selectAllOfKind'),
        icon: 'i-lucide-list-checks',
        onSelect: () => layoutForm.selectAllOfKind(),
      },
      {
        label: t('editor.align.title'),
        icon: 'i-lucide-align-center-vertical',
        disabled: layoutForm.movableCount.value === 0,
        children: alignMenuItems(
          layoutForm.movableCount.value,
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
        disabled:
          none || (layoutForm.selectedLanes.value.length > 0 && !layoutForm.canRemoveLanes.value),
        onSelect: () => layoutForm.removeSelected(),
      },
    ],
  ];
});

/** Selects the lane a right click hit, unless it is selected already, so the menu acts on it. */
function onLaneContext(id: string): void {
  if (!selection.has(id)) selection.selectOnly(id);
}

/** Selects the element a right click hit, unless it or one of its groups is selected already. */
function onElementContext(id: string): void {
  const found = layoutForm.locate(id);
  if (!found) return;
  const path = [...found.ancestors, found.element];
  if (path.some((element) => selection.has(element.id))) return;
  layoutForm.pressElement(id, false);
}

// The text whose template is edited in a field on the canvas, opened by a double click
const editingId = ref<string | null>(null);
const editingText = computed(() => {
  if (editingId.value === null) return undefined;
  const element = layoutForm.locate(editingId.value)?.element;
  return element?.text ? element : undefined;
});
const textField = useTemplateRef<HTMLTextAreaElement>('textField');

// The field of the edited text draws in the font, size, and alignment of the text,
// so typing shows about where and how the text appears.
const editingStyle = computed(() => {
  const element = editingText.value;
  if (!element?.text) return {};
  const font = element.text.font;
  return {
    left: `${element.x * layout.frame.width}px`,
    top: `${element.y * layout.frame.height}px`,
    width: `${element.w * layout.frame.width}px`,
    height: `${element.h * layout.frame.height}px`,
    transform: element.rotationDeg ? `rotate(${element.rotationDeg}deg)` : undefined,
    fontFamily: font ? `'${layoutForm.files.familyOf(font)}', sans-serif` : undefined,
    fontSize: `${element.text.fontSizePt * MM_PER_PT * PIXELS_PER_MM}px`,
    lineHeight: element.text.lineHeight,
    textAlign: element.text.alignX,
  };
});

/**
 * Enters the group a double click hit, or edits the text it reached in place,
 * so a text in a group takes a second double click once the group is entered.
 */
async function onElementDoubleClick(id: string): Promise<void> {
  const entered = layoutForm.enteredGroup.value;
  layoutForm.enterGroupAt(id);
  if (layoutForm.enteredGroup.value !== entered) return;
  const target = layoutForm.locate(selection.active.value ?? '')?.element;
  if (!target?.text || target.id !== id || layoutForm.isLocked(id)) return;
  editingId.value = id;
  await nextTick();
  textField.value?.focus();
}

/** Ends editing a text in place and records the change. */
function finishTextEdit(): void {
  if (editingId.value === null) return;
  editingId.value = null;
  editor.history.commit();
}

// The boxes of the elements in the loupe, which magnifies the corner while resizing
const loupeBoxes = computed(() =>
  layout.elements.flatMap((element) => boxElements(element, layoutChildren)),
);

/** Fills the canvas with the selected lanes and elements. */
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
      :feedback="feedback"
      unit="px"
      :show-rulers="view.rulers.value"
      :show-guides="view.guides.value"
      :show-loupe="
        view.loupe.value &&
        (laneDrag.mode.value === 'corner' || elementDrag.mode.value === 'resize')
      "
      :view-mode="viewMode"
      class="h-canvas min-h-72 lg:h-auto lg:min-h-0 lg:flex-1"
      :class="{ 'cursor-crosshair': creating }"
    >
      <div
        v-bind="{ [EDITOR_SURFACE_ATTRIBUTE]: '' }"
        class="bg-default absolute top-0 left-0 shadow-lg"
        :class="{ 'editor-grid': gridShown && !background }"
        :style="canvasStyle"
      >
        <div
          v-if="background"
          class="pointer-events-none absolute inset-0"
          :style="{ background }"
        ></div>

        <img
          v-if="backgroundImage.url.value"
          :src="backgroundImage.url.value"
          alt=""
          class="pointer-events-none absolute inset-0 size-full object-fill"
          :style="{ opacity: backgroundImage.opacity.value }"
          @load="backgroundImage.onLoad"
        />

        <LanePreview v-if="loaded && previewShown" :first-lane="firstLane" />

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

        <template v-if="loaded">
          <LayoutElementView
            v-for="element in layout.elements"
            :key="element.id"
            :element="element"
            :preview="viewMode || view.preview.value"
            :interactive="!viewMode"
            @down="elementDrag.startMove"
            @dblclick="onElementDoubleClick"
            @context="onElementContext"
          />
        </template>

        <svg
          v-if="loaded && safeAreasShown"
          class="pointer-events-none absolute inset-0 size-full overflow-visible"
          aria-hidden="true"
        >
          <rect
            v-for="rect in safeAreaRects"
            :key="rect.area"
            :x="rect.x"
            :y="rect.y"
            :width="rect.width"
            :height="rect.height"
            class="safe-area"
            :class="`safe-area-${rect.area}`"
          />
        </svg>

        <template v-if="loaded && !viewMode">
          <div class="pointer-events-none absolute top-0 left-0" :style="selectionLayerStyle">
            <EditorSelectionFrame
              :frames="selectionFrames"
              :handles="handlesFrame"
              :rotatable="layoutForm.movableRotation.value !== null"
              :content="layoutForm.content.value"
              @corner-down="elementDrag.startResize"
              @rotate-down="elementDrag.startRotate"
            />
          </div>

          <textarea
            v-if="editingText?.text"
            ref="textField"
            v-model="editingText.text.template"
            :maxlength="LAYOUT_LIMITS.template"
            :aria-label="t('editor.text.template')"
            class="bg-default outline-primary absolute z-20 resize-none overflow-hidden p-0 outline-2"
            :style="editingStyle"
            @keydown.escape.stop="finishTextEdit"
            @blur="finishTextEdit"
            @pointerdown.stop
          ></textarea>
        </template>

        <div
          v-if="drawingStyle"
          class="border-primary bg-primary/10 pointer-events-none absolute border"
          :style="drawingStyle"
        ></div>
      </div>

      <!-- A tool that creates lanes or elements takes every press on the canvas, so it draws instead of selecting. -->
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
            v-for="lane in layout.lanes"
            :key="lane.id"
            :points="polygonPoints(lane)"
            class="loupe-outline"
            :stroke-width="strokeWidth"
          />
          <rect
            v-for="box in loupeBoxes"
            :key="box.id"
            :x="box.x * layout.frame.width"
            :y="box.y * layout.frame.height"
            :width="box.w * layout.frame.width"
            :height="box.h * layout.frame.height"
            class="loupe-outline"
            :stroke-width="strokeWidth"
          />
        </svg>
      </template>
    </EditorCanvasFrame>
  </UContextMenu>
</template>

<style scoped>
/* The safe areas are dashed lines one screen pixel wide, the title safe area in the info color. */
.safe-area {
  fill: none;
  stroke: var(--ui-text-dimmed);
  stroke-width: var(--editor-px);
  stroke-dasharray: calc(6 * var(--editor-px)) calc(4 * var(--editor-px));
}

.safe-area-title {
  stroke: var(--ui-info);
}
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

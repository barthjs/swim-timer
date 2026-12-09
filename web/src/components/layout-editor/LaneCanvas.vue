<script setup lang="ts">
import { computed } from 'vue';

import type { CornerKey } from '@/api/types/layout';
import {
  CORNERS,
  heatLaneNumber,
  isLaneValid,
  laneCenter,
  polygonPoints,
  type PixelElement,
} from '@/lib/layout/lanes';

// Draws the lanes of a layout on the canvas in pixels of the reference resolution,
// with the corner handles and the rotation handle of the single selected, unlocked lane.
// A label also names the lane of the heat the AR overlay shows there if it differs.
const props = defineProps<{
  lanes: PixelElement[];
  selectedLanes: ReadonlySet<string>;
  activeLaneId: string | null;
  firstLane: number;
  // Draws only the outlines, so the preview underneath stays visible
  outlineOnly: boolean;
}>();

const emit = defineEmits<{
  laneDown: [event: PointerEvent, laneId: string];
  laneContext: [laneId: string];
  cornerDown: [event: PointerEvent, laneId: string, corner: CornerKey];
  rotateDown: [event: PointerEvent, laneId: string];
}>();

// The distance of the rotation handle above the top edge, in screen pixels
const ROTATE_HANDLE_OFFSET = 24;

const labels = computed(() =>
  props.lanes.flatMap((lane) => {
    if (!lane.lane) return [];
    const number = lane.lane.number;
    const heatLane = heatLaneNumber(number, props.firstLane);
    return [
      {
        id: lane.id,
        center: laneCenter(lane),
        text: heatLane === number ? String(number) : `${number} (${heatLane})`,
      },
    ];
  }),
);

// The lane whose handles are shown, if it can be edited
const handleLane = computed(() => {
  if (!props.activeLaneId) return null;
  const lane = props.lanes.find((candidate) => candidate.id === props.activeLaneId);
  return lane && !lane.locked ? lane : null;
});

// The rotation handle sits above the middle of the top edge, away from the lane along its normal
const rotateHandle = computed(() => {
  const lane = handleLane.value;
  if (!lane) return null;
  const start = lane.tl;
  const end = lane.tr;
  const length = Math.hypot(end.x - start.x, end.y - start.y) || 1;
  const normal = {
    x: (end.y - start.y) / length,
    y: -(end.x - start.x) / length,
  };
  return {
    left: `${(start.x + end.x) / 2}px`,
    top: `${(start.y + end.y) / 2}px`,
    transform: `translate(-50%, -50%) translate(calc(${normal.x * ROTATE_HANDLE_OFFSET} * var(--editor-px)), calc(${normal.y * ROTATE_HANDLE_OFFSET} * var(--editor-px)))`,
    // The rotation handle grabs, while the corners have the crosshair of the class
    cursor: 'grab',
  };
});
</script>

<template>
  <!-- touch-none keeps a finger on a lane or a handle from scrolling the page instead of dragging. -->
  <div class="pointer-events-none absolute inset-0 touch-none">
    <svg class="size-full overflow-visible">
      <polygon
        v-for="lane in lanes"
        :key="lane.id"
        :points="polygonPoints(lane)"
        class="lane"
        :class="{
          selected: selectedLanes.has(lane.id),
          locked: lane.locked,
          invalid: !isLaneValid(lane),
          'outline-only': outlineOnly,
        }"
        @pointerdown.left="emit('laneDown', $event, lane.id)"
        @contextmenu="emit('laneContext', lane.id)"
      />
      <text
        v-for="label in labels"
        :key="`label-${label.id}`"
        :x="label.center.x"
        :y="label.center.y"
        class="label"
      >
        {{ label.text }}
      </text>
    </svg>

    <template v-if="handleLane">
      <div
        v-for="corner in CORNERS"
        :key="corner"
        class="handle"
        :style="{
          left: `${handleLane[corner].x}px`,
          top: `${handleLane[corner].y}px`,
        }"
        @pointerdown.left.stop="emit('cornerDown', $event, handleLane.id, corner)"
      ></div>
      <div
        v-if="rotateHandle"
        class="handle"
        :style="rotateHandle"
        @pointerdown.left.stop="emit('rotateDown', $event, handleLane.id)"
      ></div>
    </template>
  </div>
</template>

<style scoped>
.lane {
  fill: color-mix(in srgb, var(--color-editor-lane) 50%, transparent);
  stroke: var(--color-editor-lane);
  stroke-width: calc(1.5 * var(--editor-px));
  pointer-events: all;
  cursor: grab;
  transition:
    fill 0.2s,
    stroke 0.2s;
}

.lane.locked {
  fill: color-mix(in srgb, var(--color-editor-lane-locked) 15%, transparent);
  stroke: var(--color-editor-lane-locked);
  stroke-dasharray: calc(4 * var(--editor-px));
  cursor: not-allowed;
}

.lane:active:not(.locked) {
  cursor: grabbing;
}

.lane.selected {
  fill: color-mix(in srgb, var(--color-editor-lane-selected) 50%, transparent);
  stroke: var(--color-editor-lane-selected);
  stroke-width: calc(2 * var(--editor-px));
}

.lane.invalid {
  fill: color-mix(in srgb, var(--color-editor-lane-invalid) 50%, transparent);
  stroke: var(--color-editor-lane-invalid);
  stroke-width: calc(2 * var(--editor-px));
}

/* Keeps the polygon clickable while the preview underneath stays visible. */
.lane.outline-only {
  fill: transparent;
}

.label {
  fill: var(--color-editor-handle);
  stroke: var(--color-editor-label-outline);
  stroke-width: calc(3 * var(--editor-px));
  paint-order: stroke;
  font-size: calc(14 * var(--editor-px));
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: central;
  pointer-events: none;
}

.handle {
  position: absolute;
  width: calc(12 * var(--editor-px));
  height: calc(12 * var(--editor-px));
  background: var(--color-editor-handle);
  border: calc(2 * var(--editor-px)) solid var(--color-editor-lane-selected);
  border-radius: 50%;
  transform: translate(-50%, -50%);
  cursor: crosshair;
  pointer-events: all;
}
</style>

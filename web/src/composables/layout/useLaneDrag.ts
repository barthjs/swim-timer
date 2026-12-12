import { ref, toRaw, toValue, type MaybeRefOrGetter } from 'vue';

import type { CornerKey } from '@/api/types/layout';
import { isAdditiveSelect } from '@/composables/editor/useEditorSelection';
import { usePointerDrag } from '@/composables/editor/usePointerDrag';
import type { LayoutForm } from '@/composables/layout/useLayoutForm';
import {
  constrainToAxis,
  rotationTowards,
  translateBounds,
  unionBounds,
  type Bounds,
  type Point,
} from '@/lib/editor/geometry';
import {
  boundsTargets,
  mergeTargets,
  noSnap,
  snapMove,
  snapOffset,
  snapPoint,
  snapPointToAxes,
  snapReach,
  type AxisTargets,
  type MoveTargets,
  type PointTargets,
  type SnapFeedback,
} from '@/lib/editor/snap';
import { measureGaps } from '@/lib/editor/spacing';
import { frameOf } from '@/lib/layout/layout';
import {
  CORNERS,
  clampCoordinate,
  laneAngle,
  laneBounds,
  laneBoundsExcluding,
  laneCenter,
  lanePointTargets,
  rotateLane,
  translateLane,
  type LaneCorners,
  type PixelElement,
} from '@/lib/layout/lanes';

// The corners and edges of the other lanes a dragged corner snaps to, beside the lines the lanes align with
type SnapTargets = MoveTargets & {
  points: PointTargets;
};

type DragState =
  | {
      mode: 'corner';
      laneId: string;
      corner: CornerKey;
      start: Point;
      targets: SnapTargets;
    }
  | {
      mode: 'lane';
      initialLanes: Map<string, PixelElement>;
      start: Point;
      targets: SnapTargets;
    }
  | {
      mode: 'rotate';
      laneId: string;
      initial: LaneCorners;
      center: Point;
      // The angle of the lane at the start, which the pointer angle is measured against
      startAngle: number;
    };

// How far the pointer has to move in screen pixels before a press drags, so a click only selects
const DRAG_THRESHOLD_PX = 3;

// The steps of the rotation in degrees, with Shift and without
const ROTATION_STEP_LARGE = 15;
const ROTATION_STEP = 1;

export type DragMode = DragState['mode'];

export type LaneDragOptions = {
  snapping: MaybeRefOrGetter<boolean>;
  // Converts a position in the browser window into pixels of the reference resolution
  toFrame: (clientX: number, clientY: number) => Point;
  // The screen pixels per pixel of the reference resolution, so the snap reach stays the same on screen
  scale: MaybeRefOrGetter<number>;
  // The guides the lanes snap to, in pixels of the reference resolution
  guides: () => AxisTargets;
};

/**
 * Moves lanes and lane corners with the pointer in pixels of the reference resolution, one history entry per gesture,
 * with snapping that Ctrl or Cmd suspends and Shift keeping a drag on one axis.
 */
export function useLaneDrag(options: LaneDragOptions, layoutForm: LayoutForm) {
  const mode = ref<DragMode | null>(null);
  // What the dragged corner or lanes snapped to and their distances, shown on the canvas
  const feedback = ref<SnapFeedback>(noSnap());
  let state: DragState | null = null;

  const pointerDrag = usePointerDrag(
    {
      onMove: (_dx, _dy, event) => moveTo(event),
      onEnd: () => {
        mode.value = null;
        feedback.value = noSnap();
        state = null;
        layoutForm.editor.dragging.value = false;
        layoutForm.editor.history.commit();
      },
    },
    {
      threshold: DRAG_THRESHOLD_PX,
    },
  );

  /**
   * Collects the snap targets of the guides
   * and of every lane except the dragged ones and the hidden ones.
   */
  function targetsExcluding(dragged: ReadonlySet<string>): SnapTargets {
    const ids = new Set([...dragged, ...layoutForm.editor.visibility.hidden.value]);
    const frame = frameOf(layoutForm.layout);
    const others = laneBoundsExcluding(layoutForm.layout.lanes, ids);
    return {
      points: lanePointTargets(layoutForm.layout.lanes, ids, frame),
      axes: mergeTargets(boundsTargets(others, frame), options.guides()),
      others,
    };
  }

  /** Reports whether snapping applies, since holding Ctrl or Cmd turns it off. */
  function snapEnabled(event: PointerEvent): boolean {
    return toValue(options.snapping) && !event.ctrlKey && !event.metaKey;
  }

  /** Returns the snap reach in pixels of the reference resolution. */
  function snapDistance(): number {
    return snapReach(toValue(options.scale));
  }

  /**
   * Moves a corner or the lanes by the distance the pointer traveled since the start of the gesture,
   * along one axis only while Shift is held.
   */
  function moveTo(event: PointerEvent): void {
    if (!state) return;

    const position = options.toFrame(event.clientX, event.clientY);
    if (state.mode === 'rotate') {
      rotate(state, position, event);
      return;
    }
    const traveled = {
      x: position.x - state.start.x,
      y: position.y - state.start.y,
    };
    const offset = event.shiftKey ? constrainToAxis(traveled) : traveled;
    if (state.mode === 'corner') {
      moveCorner(state, offset, event);
      return;
    }
    // Lanes move from their position at the start, so clamping a lane at the edge of the image
    // does not change the distances within the selection.
    moveLanes(state.initialLanes, state.targets, offset, event);
  }

  /**
   * Turns a lane around its center so its top edge points the way the pointer moved around the center,
   * in whole degrees and with Shift in steps of ROTATION_STEP_LARGE.
   */
  function rotate(
    drag: Extract<DragState, { mode: 'rotate' }>,
    position: Point,
    event: PointerEvent,
  ): void {
    const lane = laneById(drag.laneId);
    if (!lane) return;

    const step = event.shiftKey ? ROTATION_STEP_LARGE : ROTATION_STEP;
    const target = rotationTowards(drag.center, position, step);
    rotateLane(
      lane,
      drag.initial,
      drag.center,
      target - drag.startAngle,
      frameOf(layoutForm.layout),
    );
  }

  /** Moves a corner of a lane from where the gesture started, snapped if enabled. */
  function moveCorner(
    drag: Extract<DragState, { mode: 'corner' }>,
    offset: Point,
    event: PointerEvent,
  ): void {
    const lane = laneById(drag.laneId);
    if (!lane) return;

    let point = {
      x: drag.start.x + offset.x,
      y: drag.start.y + offset.y,
    };
    feedback.value = noSnap();
    if (snapEnabled(event)) {
      const snapped = snapPoint(point, drag.targets.points, snapDistance());
      if (snapped.target && !event.shiftKey) {
        point = snapped.point;
        feedback.value = {
          point: snapped.target,
          lines: [],
          gaps: [],
        };
      } else {
        const aligned = snapPointToAxes(point, drag.targets.axes, snapDistance());
        // A corner kept on one axis does not leave it for a snap
        point = {
          x: event.shiftKey && offset.x === 0 ? point.x : aligned.point.x,
          y: event.shiftKey && offset.y === 0 ? point.y : aligned.point.y,
        };
        feedback.value = aligned.feedback;
      }
    }

    lane[drag.corner].x = clampCoordinate(point.x, layoutForm.layout.frame.width);
    lane[drag.corner].y = clampCoordinate(point.y, layoutForm.layout.frame.height);
  }

  /**
   * Moves the dragged lanes by the pointer distance, snapped if enabled, and shows their distances to the neighbors.
   * Every corner stays inside the image, so a lane pushed against the border gets narrower.
   */
  function moveLanes(
    initialLanes: Map<string, PixelElement>,
    targets: SnapTargets,
    pointerShift: Point,
    event: PointerEvent,
  ): void {
    const moving: [PixelElement, PixelElement][] = [];
    for (const id of layoutForm.editor.selection.selected.value) {
      const lane = laneById(id);
      const initial = initialLanes.get(id);
      if (lane && initial && !lane.locked) {
        moving.push([lane, initial]);
      }
    }
    const initialBounds = unionBounds(moving.map(([, initial]) => laneBounds(initial)));
    if (!initialBounds) return;

    let offset = pointerShift;
    feedback.value = noSnap();
    if (snapEnabled(event)) {
      offset = snapLanes(moving, initialBounds, targets, offset, event.shiftKey);
    }

    const frame = frameOf(layoutForm.layout);
    for (const [lane, initial] of moving) {
      translateLane(lane, initial, offset.x, offset.y, frame);
    }
    feedback.value = {
      ...feedback.value,
      gaps: measureGaps(translateBounds(initialBounds, offset), targets.others, frame),
    };
  }

  /**
   * Snaps the closest corner of the moved lanes onto a corner or an edge of the other lanes, or else aligns the lanes.
   */
  function snapLanes(
    moving: [PixelElement, PixelElement][],
    initialBounds: Bounds,
    targets: SnapTargets,
    offset: Point,
    constrained: boolean,
  ): Point {
    // Without a corner or edge in reach, the moved lanes snap as a whole, see snapMove
    const corners = moving.flatMap(([, initial]) =>
      CORNERS.map((corner) => ({
        x: initial[corner].x + offset.x,
        y: initial[corner].y + offset.y,
      })),
    );
    const snapped = snapOffset(corners, targets.points, snapDistance());
    if (snapped.target && !constrained) {
      feedback.value = {
        point: snapped.target,
        lines: [],
        gaps: [],
      };
      return {
        x: offset.x + snapped.offset.x,
        y: offset.y + snapped.offset.y,
      };
    }

    const aligned = snapMove(initialBounds, offset, targets, snapDistance(), constrained);
    feedback.value = aligned.feedback;
    return aligned.offset;
  }

  /** Selects a lane, or toggles it with a modifier, and starts moving the selection, which a selected lane keeps. */
  function startLaneDrag(event: PointerEvent, laneId: string): void {
    event.preventDefault();

    layoutForm.editor.selection.press(laneId, isAdditiveSelect(event));
    const selection = layoutForm.editor.selection.selected.value;
    if (selection.size === 0 || !selection.has(laneId)) return;

    state = {
      mode: 'lane',
      initialLanes: new Map(
        structuredClone(toRaw(layoutForm.layout.lanes)).map((element) => [element.id, element]),
      ),
      start: options.toFrame(event.clientX, event.clientY),
      // The moved lanes cannot snap onto themselves
      targets: targetsExcluding(selection),
    };
    start('lane', event);
  }

  /** Begins dragging a corner of a lane from its current position. */
  function startCornerDrag(event: PointerEvent, laneId: string, corner: CornerKey): void {
    event.preventDefault();
    const lane = laneById(laneId);
    if (!lane) return;

    state = {
      mode: 'corner',
      laneId,
      corner,
      start: {
        x: lane[corner].x,
        y: lane[corner].y,
      },
      targets: targetsExcluding(new Set([laneId])),
    };
    start('corner', event);
  }

  /** Begins turning a lane around its center with the handle above it. */
  function startRotate(event: PointerEvent, laneId: string): void {
    event.preventDefault();
    const lane = laneById(laneId);
    if (!lane || lane.locked) return;

    state = {
      mode: 'rotate',
      laneId,
      initial: structuredClone(toRaw(lane)),
      center: laneCenter(lane),
      startAngle: laneAngle(lane),
    };
    start('rotate', event);
  }

  /** Begins a gesture, during which the shortcuts and the automatic history checkpoint wait. */
  function start(next: DragMode, event: PointerEvent): void {
    mode.value = next;
    layoutForm.editor.dragging.value = true;
    pointerDrag.start(event);
  }

  /** Returns the lane with the given ID. */
  function laneById(id: string): PixelElement | undefined {
    return layoutForm.layout.lanes.find((element) => element.id === id);
  }

  return {
    mode,
    feedback,
    startLaneDrag,
    startCornerDrag,
    startRotate,
  };
}

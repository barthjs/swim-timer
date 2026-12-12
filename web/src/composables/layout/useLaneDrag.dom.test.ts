import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CornerKey } from '@/api/types/layout';
import { noSnap, type AxisTargets } from '@/lib/editor/snap';
import { laneAngle } from '@/lib/layout/lanes';
import { pointer } from '@/test/pointer';
import { mountLayoutForm, resetLayoutFormMocks } from '@/test/layoutForm';
import { useLaneDrag } from '@/composables/layout/useLaneDrag';

vi.mock('vue-i18n', async () => {
  const { ref } = await import('vue');
  return {
    useI18n: () => ({
      t: (key: string) => key,
      locale: ref('en'),
    }),
  };
});
vi.mock('@nuxt/ui/composables', async () => {
  const { layoutFormMocks } = await import('@/test/layoutFormMocks');
  return {
    useToast: () => layoutFormMocks.toast,
  };
});
vi.mock('@/composables/ui/useConfirm', async () => {
  const { layoutFormMocks } = await import('@/test/layoutFormMocks');
  return {
    useConfirm: () => ({
      confirm: layoutFormMocks.confirm,
    }),
  };
});
vi.mock('@/api/repositories/layout', async () => ({
  layoutRepository: (await import('@/test/layoutFormMocks')).layoutFormMocks.layouts,
}));
vi.mock('@/api/repositories/font', async () => ({
  fontRepository: (await import('@/test/layoutFormMocks')).layoutFormMocks.fonts,
}));
vi.mock('@/api/repositories/asset', async () => ({
  assetRepository: (await import('@/test/layoutFormMocks')).layoutFormMocks.assets,
}));
vi.mock('@/lib/browser/download', async () => ({
  downloadJSON: (await import('@/test/layoutFormMocks')).layoutFormMocks.download,
}));
vi.mock('@/lib/layout/backgroundImages', async () => ({
  backgroundImageStore: (await import('@/test/layoutFormMocks')).layoutFormMocks.images,
}));

describe('useLaneDrag', () => {
  let unmount = () => {};

  beforeEach(() => resetLayoutFormMocks());
  // A test may end with the pointer still pressed, so the gesture is released before the next one
  afterEach(() => {
    window.dispatchEvent(pointer('pointerup'));
    unmount();
  });

  /** Creates the lane drag on an editor with three lanes and the given snapping and zoom. */
  function mount(
    snapping = false,
    scale = 1,
    guides: AxisTargets = {
      x: [],
      y: [],
    },
  ) {
    const mounted = mountLayoutForm(
      (layoutForm) =>
        useLaneDrag(
          {
            snapping,
            toFrame: (clientX, clientY) => ({
              x: clientX / scale,
              y: clientY / scale,
            }),
            scale,
            guides: () => guides,
          },
          layoutForm,
        ),
      3,
    );
    unmount = mounted.unmount;
    return {
      layoutForm: mounted.layoutForm,
      drag: mounted.result,
    };
  }

  describe('startLaneDrag', () => {
    it('selects the lane and starts a lane drag', () => {
      const { layoutForm, drag } = mount();

      drag.startLaneDrag(
        pointer('pointerdown', {
          clientX: 300,
          clientY: 170,
        }),
        '1',
      );

      expect(drag.mode.value).toBe('lane');
      expect([...layoutForm.editor.selection.selected.value]).toEqual(['1']);
    });

    it('moves a lane by the distance of the pointer', () => {
      const { layoutForm, drag } = mount();
      const before = {
        ...layoutForm.layout.lanes[0]![CornerKey.TopLeft],
      };

      drag.startLaneDrag(
        pointer('pointerdown', {
          clientX: 300,
          clientY: 170,
        }),
        '1',
      );
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 310,
          clientY: 175,
        }),
      );
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 320,
          clientY: 180,
        }),
      );
      window.dispatchEvent(pointer('pointerup'));

      expect(layoutForm.layout.lanes[0]![CornerKey.TopLeft]).toEqual({
        x: before.x + 20,
        y: before.y + 10,
      });
      expect(drag.mode.value).toBeNull();
    });

    it('records one history entry for the whole drag', () => {
      const { layoutForm, drag } = mount();
      const before = {
        ...layoutForm.layout.lanes[0]![CornerKey.TopLeft],
      };
      drag.startLaneDrag(
        pointer('pointerdown', {
          clientX: 300,
          clientY: 170,
        }),
        '1',
      );
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 310,
          clientY: 175,
        }),
      );
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 320,
          clientY: 180,
        }),
      );
      window.dispatchEvent(pointer('pointerup'));

      layoutForm.editor.history.undo();

      expect(layoutForm.layout.lanes[0]![CornerKey.TopLeft]).toEqual(before);
    });

    it('moves the whole selection and skips locked lanes', () => {
      const { layoutForm, drag } = mount();
      layoutForm.editor.selection.selected.value = new Set(['1', '2']);
      layoutForm.layout.lanes[1]!.locked = true;
      const locked = {
        ...layoutForm.layout.lanes[1]![CornerKey.TopLeft],
      };
      const moved = {
        ...layoutForm.layout.lanes[0]![CornerKey.TopLeft],
      };

      drag.startLaneDrag(
        pointer('pointerdown', {
          clientX: 0,
          clientY: 0,
        }),
        '1',
      );
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 0,
          clientY: 40,
        }),
      );
      window.dispatchEvent(pointer('pointerup'));

      expect(layoutForm.layout.lanes[0]![CornerKey.TopLeft]).toEqual({
        x: moved.x,
        y: moved.y + 40,
      });
      expect(layoutForm.layout.lanes[1]![CornerKey.TopLeft]).toEqual(locked);
    });

    it('adds a lane to the selection with Shift', () => {
      const { layoutForm, drag } = mount();
      drag.startLaneDrag(pointer('pointerdown'), '1');
      window.dispatchEvent(pointer('pointerup'));

      drag.startLaneDrag(
        pointer('pointerdown', {
          shiftKey: true,
        }),
        '2',
      );
      window.dispatchEvent(pointer('pointerup'));

      expect([...layoutForm.editor.selection.selected.value].sort()).toEqual(['1', '2']);
    });

    it('adds a lane to the selection with Ctrl or Cmd', () => {
      const { layoutForm, drag } = mount();
      layoutForm.editor.selection.selected.value = new Set(['1']);

      drag.startLaneDrag(
        pointer('pointerdown', {
          ctrlKey: true,
        }),
        '2',
      );
      window.dispatchEvent(pointer('pointerup'));

      expect([...layoutForm.editor.selection.selected.value].sort()).toEqual(['1', '2']);
    });

    it('removes a selected lane from the selection with Shift', () => {
      const { layoutForm, drag } = mount();
      layoutForm.editor.selection.selected.value = new Set(['1', '2']);

      drag.startLaneDrag(
        pointer('pointerdown', {
          shiftKey: true,
        }),
        '1',
      );
      window.dispatchEvent(pointer('pointerup'));

      expect([...layoutForm.editor.selection.selected.value]).toEqual(['2']);
    });

    it('starts no drag when Shift removes the last selected lane', () => {
      const { layoutForm, drag } = mount();
      layoutForm.editor.selection.selected.value = new Set(['2']);

      drag.startLaneDrag(
        pointer('pointerdown', {
          shiftKey: true,
        }),
        '2',
      );

      expect(layoutForm.editor.selection.selected.value.size).toBe(0);
      expect(drag.mode.value).toBeNull();
    });

    it('converts the pointer into pixels of the reference resolution', () => {
      const { layoutForm, drag } = mount(false, 0.5);
      const before = {
        ...layoutForm.layout.lanes[0]![CornerKey.TopLeft],
      };

      drag.startLaneDrag(
        pointer('pointerdown', {
          clientX: 100,
          clientY: 100,
        }),
        '1',
      );
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 110,
          clientY: 105,
        }),
      );
      window.dispatchEvent(pointer('pointerup'));

      expect(layoutForm.layout.lanes[0]![CornerKey.TopLeft]).toEqual({
        x: before.x + 20,
        y: before.y + 10,
      });
    });

    it('snaps a moved lane onto its neighbor', () => {
      const { layoutForm, drag } = mount(true);
      const lane1 = layoutForm.layout.lanes[0]!;
      const gap = layoutForm.layout.lanes[1]![CornerKey.TopLeft].y - lane1[CornerKey.BottomLeft].y;

      drag.startLaneDrag(
        pointer('pointerdown', {
          clientX: 0,
          clientY: 0,
        }),
        '1',
      );
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 0,
          clientY: gap - 3,
        }),
      );
      window.dispatchEvent(pointer('pointerup'));

      expect(lane1[CornerKey.BottomLeft].y).toBe(layoutForm.layout.lanes[1]![CornerKey.TopLeft].y);
    });

    it('aligns a moved lane with the edges of the others without a corner in reach', () => {
      const { layoutForm, drag } = mount(true);
      const lane1 = layoutForm.layout.lanes[0]!;
      const left = lane1[CornerKey.TopLeft].x;

      drag.startLaneDrag(
        pointer('pointerdown', {
          clientX: 0,
          clientY: 0,
        }),
        '1',
      );
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 3,
          clientY: -60,
        }),
      );

      expect(lane1[CornerKey.TopLeft].x).toBe(left);
      expect(drag.feedback.value.lines).toEqual([
        {
          axis: 'x',
          value: left,
        },
      ]);
    });

    it('keeps the move on one axis while Shift is held', () => {
      const { layoutForm, drag } = mount();
      const lane = layoutForm.layout.lanes[0]!;
      const before = {
        ...lane[CornerKey.TopLeft],
      };
      drag.startLaneDrag(pointer('pointerdown'), '1');

      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 30,
          clientY: 4,
          shiftKey: true,
        }),
      );

      expect(lane[CornerKey.TopLeft]).toEqual({
        x: before.x + 30,
        y: before.y,
      });
    });

    it('shows the distances to the neighbors', () => {
      const { drag } = mount();
      drag.startLaneDrag(pointer('pointerdown'), '2');

      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 0,
          clientY: 5,
        }),
      );

      expect(drag.feedback.value.gaps.filter((gap) => gap.axis === 'y')).toHaveLength(2);
    });

    it('keeps even gaps to the neighbors without an edge in reach', () => {
      // Zoomed in, so the corners of the neighbors are out of the snap reach
      const { layoutForm, drag } = mount(true, 2);
      const lane = layoutForm.layout.lanes[1]!;
      const top = lane[CornerKey.TopLeft].y;
      drag.startLaneDrag(pointer('pointerdown'), '2');

      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 0,
          clientY: 6,
        }),
      );

      expect(lane[CornerKey.TopLeft].y).toBe(top);
    });

    it('aligns a moved lane with a guide', () => {
      const { layoutForm, drag } = mount(true, 1, {
        x: [500],
        y: [],
      });
      const lane = layoutForm.layout.lanes[0]!;
      drag.startLaneDrag(pointer('pointerdown'), '1');

      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 17,
          clientY: -80,
        }),
      );

      expect(lane[CornerKey.TopLeft].x).toBe(500);
    });

    it('snaps to no hidden lane', () => {
      const { layoutForm, drag } = mount(true);
      layoutForm.editor.visibility.toggle('2');
      const lane1 = layoutForm.layout.lanes[0]!;
      const gap = layoutForm.layout.lanes[1]![CornerKey.TopLeft].y - lane1[CornerKey.BottomLeft].y;
      drag.startLaneDrag(pointer('pointerdown'), '1');

      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 0,
          clientY: gap - 3,
        }),
      );

      expect(lane1[CornerKey.BottomLeft].y).not.toBe(
        layoutForm.layout.lanes[1]![CornerKey.TopLeft].y,
      );
    });

    it('narrows a lane pushed against the image border', () => {
      const { layoutForm, drag } = mount();
      const lane = layoutForm.layout.lanes[0]!;
      const top = lane[CornerKey.TopLeft].y;
      const bottom = lane[CornerKey.BottomLeft].y;

      drag.startLaneDrag(
        pointer('pointerdown', {
          clientX: 0,
          clientY: 0,
        }),
        '1',
      );
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 0,
          clientY: -top - 10,
        }),
      );
      window.dispatchEvent(pointer('pointerup'));

      expect(lane[CornerKey.TopLeft].y).toBe(0);
      expect(lane[CornerKey.BottomLeft].y).toBe(bottom - top - 10);
    });

    it('holds back the automatic history entry until the drag ends', () => {
      const { layoutForm, drag } = mount();

      drag.startLaneDrag(pointer('pointerdown'), '1');
      const during = layoutForm.editor.dragging.value;
      window.dispatchEvent(pointer('pointerup'));

      expect(during).toBe(true);
      expect(layoutForm.editor.dragging.value).toBe(false);
    });
  });

  describe('startCornerDrag', () => {
    it('starts a corner drag', () => {
      const { drag } = mount();

      drag.startCornerDrag(pointer('pointerdown'), '1', CornerKey.TopRight);

      expect(drag.mode.value).toBe('corner');
    });

    it('lets a corner follow the pointer', () => {
      const { layoutForm, drag } = mount();

      drag.startCornerDrag(pointer('pointerdown'), '1', CornerKey.TopRight);
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 812.6,
          clientY: 140,
        }),
      );
      window.dispatchEvent(pointer('pointerup'));

      expect(layoutForm.layout.lanes[0]![CornerKey.TopRight]).toEqual({
        x: 813,
        y: 140,
      });
    });

    it('converts the pointer into pixels of the reference resolution', () => {
      const { layoutForm, drag } = mount(false, 0.5);

      drag.startCornerDrag(pointer('pointerdown'), '1', CornerKey.TopRight);
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 400,
          clientY: 70,
        }),
      );
      window.dispatchEvent(pointer('pointerup'));

      expect(layoutForm.layout.lanes[0]![CornerKey.TopRight]).toEqual({
        x: 800,
        y: 140,
      });
    });

    it('snaps a corner onto a neighboring lane', () => {
      const { layoutForm, drag } = mount(true);
      const target = {
        ...layoutForm.layout.lanes[1]![CornerKey.TopLeft],
      };

      drag.startCornerDrag(pointer('pointerdown'), '1', CornerKey.BottomLeft);
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: target.x + 3,
          clientY: target.y - 4,
        }),
      );

      expect(layoutForm.layout.lanes[0]![CornerKey.BottomLeft]).toEqual(target);
      expect(drag.feedback.value.point).toEqual(target);
    });

    it('aligns a corner with the edges of other lanes without a corner in reach', () => {
      const { layoutForm, drag } = mount(true);
      const right = layoutForm.layout.lanes[1]![CornerKey.TopRight].x;

      drag.startCornerDrag(pointer('pointerdown'), '1', CornerKey.TopRight);
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: right + 3,
          clientY: 50,
        }),
      );

      expect(layoutForm.layout.lanes[0]![CornerKey.TopRight]).toEqual({
        x: right,
        y: 50,
      });
      expect(drag.feedback.value.lines).toEqual([
        {
          axis: 'x',
          value: right,
        },
      ]);
    });

    it('snaps a corner within the reach on the screen when zoomed', () => {
      const { layoutForm, drag } = mount(true, 4);
      const target = {
        ...layoutForm.layout.lanes[1]![CornerKey.TopLeft],
      };

      drag.startCornerDrag(pointer('pointerdown'), '1', CornerKey.BottomLeft);
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: (target.x - 1) * 4,
          clientY: (target.y - 1) * 4,
        }),
      );

      expect(layoutForm.layout.lanes[0]![CornerKey.BottomLeft]).toEqual(target);
    });

    it('keeps the snap reach the same on the screen when zoomed', () => {
      const { layoutForm, drag } = mount(true, 4);
      const target = {
        ...layoutForm.layout.lanes[1]![CornerKey.TopLeft],
      };

      // Within the snap reach in pixels of the reference resolution, but outside it on the screen
      drag.startCornerDrag(pointer('pointerdown'), '1', CornerKey.BottomLeft);
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: (target.x - 4) * 4,
          clientY: (target.y - 4) * 4,
        }),
      );

      expect(drag.feedback.value).toEqual(noSnap());
    });

    it('keeps a corner where the pointer is while Ctrl or Cmd is held', () => {
      const { layoutForm, drag } = mount(true);
      const target = {
        ...layoutForm.layout.lanes[1]![CornerKey.TopLeft],
      };
      drag.startCornerDrag(pointer('pointerdown'), '1', CornerKey.BottomLeft);
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: target.x + 3,
          clientY: target.y - 4,
        }),
      );

      window.dispatchEvent(
        pointer('pointermove', {
          clientX: target.x + 3,
          clientY: target.y - 4,
          ctrlKey: true,
        }),
      );

      expect(layoutForm.layout.lanes[0]![CornerKey.BottomLeft]).toEqual({
        x: target.x + 3,
        y: target.y - 4,
      });
      expect(drag.feedback.value).toEqual(noSnap());
    });

    it('clears the snap feedback on release', () => {
      const { layoutForm, drag } = mount(true);
      const target = {
        ...layoutForm.layout.lanes[1]![CornerKey.TopLeft],
      };
      drag.startCornerDrag(pointer('pointerdown'), '1', CornerKey.BottomLeft);
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: target.x + 3,
          clientY: target.y - 4,
        }),
      );

      window.dispatchEvent(pointer('pointerup'));

      expect(drag.feedback.value).toEqual(noSnap());
    });

    it('keeps dragged corners within the image', () => {
      const { layoutForm, drag } = mount();

      drag.startCornerDrag(pointer('pointerdown'), '1', CornerKey.TopRight);
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 2500,
          clientY: -30,
        }),
      );
      window.dispatchEvent(pointer('pointerup'));

      expect(layoutForm.layout.lanes[0]![CornerKey.TopRight]).toEqual({
        x: 1920,
        y: 0,
      });
    });
  });

  describe('startRotate', () => {
    it('turns the lane towards the pointer around its center', () => {
      const { layoutForm, drag } = mount();

      drag.startRotate(pointer('pointerdown'), '1');
      window.dispatchEvent(
        pointer('pointermove', {
          clientX: 1500,
          clientY: 185,
        }),
      );
      window.dispatchEvent(pointer('pointerup'));

      expect(drag.mode.value).toBeNull();
      expect(laneAngle(layoutForm.layout.lanes[0]!)).toBeCloseTo(90);
      expect(layoutForm.editor.history.canUndo.value).toBe(true);
    });

    it('keeps a locked lane in place', () => {
      const { layoutForm, drag } = mount();
      layoutForm.layout.lanes[0]!.locked = true;

      drag.startRotate(pointer('pointerdown'), '1');

      expect(drag.mode.value).toBeNull();
    });
  });
});

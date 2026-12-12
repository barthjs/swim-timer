import { nextTick, reactive } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CornerKey } from '@/api/types/layout';
import { createLayout, toEditorLayout, type EditorLayout } from '@/lib/layout/layout';
import type { KeyValueStore } from '@/lib/browser/keyValueStore';

import { useLayoutEditor } from '@/composables/layout/useLayoutEditor';
import { imageLoad } from '@/test/image';

const store = vi.hoisted(() => ({
  get: vi.fn<KeyValueStore<Blob>['get']>(async () => null),
  set: vi.fn<KeyValueStore<Blob>['set']>(async () => {}),
  delete: vi.fn<KeyValueStore<Blob>['delete']>(async () => {}),
}));

vi.mock('@/lib/layout/backgroundImages', () => ({
  backgroundImageStore: store,
}));

describe('useLayoutEditor', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Creates the editor over a layout with three lanes in the default reference resolution. */
  function setup() {
    const layout = reactive<EditorLayout>(
      toEditorLayout(
        createLayout('test', {
          laneCount: 3,
          frame: {
            width: 1920,
            height: 1080,
          },
          locale: 'en',
          font: '',
          recordBadge: '',
        }),
      ),
    );
    const editor = useLayoutEditor(
      layout,
      () => ['1', '2', '3'],
      () => 'test',
    );
    editor.history.reset();
    return {
      layout,
      editor,
    };
  }

  describe('selection', () => {
    it('steps through the lanes in the order of their numbers', () => {
      const { editor } = setup();
      editor.selection.selectOnly('3');

      editor.selection.selectNext(1);

      expect(editor.selection.active.value).toBe('1');
    });
  });

  describe('history', () => {
    it('reverts typed changes as one step', async () => {
      const { layout, editor } = setup();
      layout.description = 'a';
      await nextTick();
      vi.advanceTimersByTime(100);
      layout.description = 'ab';
      await nextTick();
      vi.advanceTimersByTime(400);

      editor.history.undo();

      expect(layout.description).toBeNull();
      expect(editor.history.canUndo.value).toBe(false);
    });

    it('leaves the commit of a drag to its end', async () => {
      const { layout, editor } = setup();
      editor.dragging.value = true;

      layout.lanes[0]![CornerKey.TopLeft].x = 10;
      await nextTick();
      vi.advanceTimersByTime(1000);

      expect(editor.history.canUndo.value).toBe(false);
    });
  });

  describe('backgroundImage', () => {
    it('keeps the image of a layout under its name', async () => {
      const { editor } = setup();
      const image = new Blob(['image']);

      await editor.backgroundImage.set(image, 'test');

      expect(store.set).toHaveBeenCalledWith('layout:test', image);
    });

    it('warns about an image with another aspect ratio than the reference resolution', () => {
      const { editor } = setup();

      editor.backgroundImage.onLoad(imageLoad(1000, 1000));

      expect(editor.backgroundImage.mismatch.value).toBe(true);
    });
  });

  describe('guides', () => {
    it('keeps the guides of a layout under its name', async () => {
      const { editor } = setup();
      const lines = [
        {
          axis: 'x' as const,
          value: 100,
        },
      ];

      editor.guides.lines.value = lines;
      await nextTick();

      expect(JSON.parse(localStorage.getItem('editor.guides.test') ?? '[]')).toEqual(lines);
    });
  });
});

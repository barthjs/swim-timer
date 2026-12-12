import { createApp, defineComponent, h, toRaw } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';

import {
  CornerKey,
  TextAnchor,
  type LayoutDetailResponse,
  type LayoutElementRequest,
  type LayoutResponse,
} from '@/api/types/layout';
import { withSetup } from '@/test/withSetup';
import { DEFAULT_LANE_GAP, laneAngle, laneBounds, pixelPoint } from '@/lib/layout/lanes';
import {
  DEFAULT_FRAME_HEIGHT,
  DEFAULT_FRAME_WIDTH,
  LAYOUT_LIMITS,
  createLayout,
  toEditorLayout,
  toLayoutRequest,
} from '@/lib/layout/layout';
import { newGroupElement, newSplitsElement, newTextElement } from '@/lib/layout/layoutElements';
import {
  layoutFormMocks,
  mountLayoutForm,
  resetLayoutFormMocks,
  testLayout,
  TEST_LAYOUT_NAME,
} from '@/test/layoutForm';
import {
  provideLayoutForm,
  useLayoutForm,
  type LayoutForm,
} from '@/composables/layout/useLayoutForm';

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
  const mocks = (await import('@/test/layoutFormMocks')).layoutFormMocks;
  return {
    useToast: () => mocks.toast,
  };
});
vi.mock('@/composables/ui/useConfirm', async () => {
  const mocks = (await import('@/test/layoutFormMocks')).layoutFormMocks;
  return {
    useConfirm: () => ({
      confirm: mocks.confirm,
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

/** Returns a new layout of the given name with lanes, two by default, as stored. */
function storedLayout(name: string, laneCount = 2): LayoutDetailResponse {
  return createLayout(name, {
    laneCount,
    frame: {
      width: DEFAULT_FRAME_WIDTH,
      height: DEFAULT_FRAME_HEIGHT,
    },
    locale: 'en',
    font: '',
    recordBadge: faker.lorem.word(),
  });
}

/** Returns a new layout with two lanes as the editor holds it. */
function toEditorLayoutFor(name: string) {
  return toEditorLayout(storedLayout(name));
}

/** Returns the stored layouts of the given names as the list of layouts holds them. */
function summaries(...names: string[]): LayoutResponse[] {
  return names.map((name) => ({
    name,
    description: null,
    frame: {
      width: DEFAULT_FRAME_WIDTH,
      height: DEFAULT_FRAME_HEIGHT,
    },
  }));
}

/** Returns a group of the given elements. */
function groupOf(...children: LayoutElementRequest[]): LayoutElementRequest {
  return newGroupElement(children);
}

/** Lets pending promise callbacks run. */
async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

/** Lets the mocked repository return every saved layout as stored. */
function echoSave(): void {
  layoutFormMocks.layouts.save.mockImplementation(
    async (_name: string, layout: LayoutDetailResponse): Promise<LayoutDetailResponse> =>
      JSON.parse(JSON.stringify(layout)),
  );
}

describe('provideLayoutForm', () => {
  let unmount = () => {};

  beforeEach(() => {
    localStorage.clear();
    resetLayoutFormMocks();
  });
  afterEach(() => unmount());

  /** Creates the editor with a layout of the given lane count and elements, as saved. */
  function mountWith(laneCount: number, elements: LayoutElementRequest[]) {
    const layoutForm = mount(laneCount);
    Object.assign(layoutForm.layout, testLayout(laneCount));
    layoutForm.layout.elements.push(...elements);
    layoutForm.loaded.value = true;
    layoutForm.dirtyForm.capture();
    layoutForm.editor.history.reset();
    return layoutForm;
  }

  /** Creates the editor with a layout of the given lane count, or without a layout. */
  function mount(laneCount = 0) {
    const mounted = mountLayoutForm((layoutForm) => layoutForm, laneCount);
    unmount = mounted.unmount;
    return mounted.layoutForm;
  }

  describe('loadLayouts', () => {
    it('stores the layouts and their names', async () => {
      const layoutForm = mount();
      const layouts = [faker.lorem.word(), faker.lorem.word()].map((name) => ({
        name,
        description: null,
        frame: {
          width: DEFAULT_FRAME_WIDTH,
          height: DEFAULT_FRAME_HEIGHT,
        },
      }));
      layoutFormMocks.layouts.list.mockResolvedValueOnce(layouts);

      await layoutForm.loadLayouts();

      expect(layoutForm.layouts.value).toEqual(layouts);
      expect(layoutForm.layoutNames.value).toEqual(layouts.map((layout) => layout.name));
    });

    it('reports a failure', async () => {
      const layoutForm = mount();
      layoutFormMocks.layouts.list.mockRejectedValueOnce(new Error(faker.lorem.sentence()));

      await layoutForm.loadLayouts();

      expect(layoutFormMocks.toast.add).toHaveBeenCalledWith(
        expect.objectContaining({
          color: 'error',
        }),
      );
    });
  });

  describe('selectLayout', () => {
    it('opens a stored layout as the saved state in pixels of its reference resolution', async () => {
      const layoutForm = mount();
      const stored: LayoutDetailResponse = toLayoutRequest(testLayout(2));
      layoutFormMocks.layouts.get.mockResolvedValue(stored);
      const name = faker.lorem.word();

      await layoutForm.selectLayout(name);

      expect(layoutForm.layout.lanes[0]![CornerKey.TopLeft]).toEqual({
        x: 480,
        y: 160,
      });
      expect(layoutForm.loaded.value).toBe(true);
      expect(layoutForm.savedName.value).toBe(name);
      expect(layoutForm.isDirty.value).toBe(false);
      expect(layoutForm.isDraft.value).toBe(false);
      expect(layoutForm.editor.history.canUndo.value).toBe(false);
    });

    it('offers the unsaved changes the browser kept for the layout', async () => {
      const layoutForm = mount();
      const name = faker.lorem.word();
      const description = faker.lorem.sentence();
      layoutFormMocks.layouts.get.mockResolvedValue(storedLayout(name));
      localStorage.setItem(
        `editor.draft.${name}`,
        JSON.stringify({
          ...toEditorLayoutFor(name),
          description,
        }),
      );

      await layoutForm.selectLayout(name);

      expect(layoutForm.layout.description).toBe(description);
      expect(layoutForm.isDirty.value).toBe(true);
    });

    it('shows every hidden lane of the last layout again', async () => {
      const layoutForm = mount(2);
      layoutForm.editor.visibility.toggle('1');
      const name = faker.lorem.word();
      layoutFormMocks.layouts.get.mockResolvedValue(storedLayout(name));

      await layoutForm.selectLayout(name);

      expect(layoutForm.editor.visibility.hidden.value.size).toBe(0);
    });

    it('shows the stored background image of an opened layout', async () => {
      const layoutForm = mount();
      const image = new Blob([faker.string.alphanumeric(8)]);
      const name = faker.lorem.word();
      layoutFormMocks.layouts.get.mockResolvedValue(storedLayout(name));
      layoutFormMocks.images.get.mockResolvedValue(image);

      await layoutForm.selectLayout(name);

      expect(layoutFormMocks.images.get).toHaveBeenCalledWith(`layout:${name}`);
      expect(layoutForm.editor.backgroundImage.image.value).toBe(image);
    });

    it('keeps an opened layout when it is selected again', async () => {
      const layoutForm = mount();
      const name = faker.lorem.word();
      layoutFormMocks.layouts.get.mockResolvedValue(storedLayout(name));
      await layoutForm.selectLayout(name);

      await layoutForm.selectLayout(name);

      expect(layoutFormMocks.layouts.get).toHaveBeenCalledOnce();
    });

    it('opens only the latest selected layout when an earlier answer arrives late', async () => {
      const layoutForm = mount();
      let resolveFirst: (layout: LayoutDetailResponse) => void = () => {};
      layoutFormMocks.layouts.get.mockImplementationOnce(
        async () =>
          new Promise<LayoutDetailResponse>((resolve) => {
            resolveFirst = resolve;
          }),
      );
      const [firstName = '', secondName = ''] = faker.helpers.uniqueArray(faker.lorem.word, 2);
      layoutFormMocks.layouts.get.mockResolvedValueOnce(storedLayout(secondName, 3));
      const first = layoutForm.selectLayout(firstName);
      await flush();

      await layoutForm.selectLayout(secondName);
      resolveFirst(storedLayout(firstName));
      await first;

      expect(layoutForm.savedName.value).toBe(secondName);
      expect(layoutForm.layout.lanes).toHaveLength(3);
    });

    it('keeps a new draft when a selected layout arrives late', async () => {
      const layoutForm = mount();
      let resolveStored: (layout: LayoutDetailResponse) => void = () => {};
      layoutFormMocks.layouts.get.mockImplementationOnce(
        async () =>
          new Promise<LayoutDetailResponse>((resolve) => {
            resolveStored = resolve;
          }),
      );
      const [storedName = '', draftName = ''] = faker.helpers.uniqueArray(faker.lorem.word, 2);
      const selection = layoutForm.selectLayout(storedName);
      await flush();

      await layoutForm.addLayout(draftName, 1);
      resolveStored(storedLayout(storedName));
      await selection;

      expect(layoutForm.isDraft.value).toBe(true);
      expect(layoutForm.layout.name).toBe(draftName);
    });

    it('reports a layout that cannot be loaded', async () => {
      const layoutForm = mount();
      layoutFormMocks.layouts.get.mockRejectedValue(new Error(faker.lorem.sentence()));

      await layoutForm.selectLayout(faker.lorem.word());

      expect(layoutForm.loaded.value).toBe(false);
      expect(layoutFormMocks.toast.add).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'pages.editor.loadError',
        }),
      );
    });

    it('asks before unsaved changes are dropped', async () => {
      const layoutForm = mount(2);
      layoutForm.layout.lanes[0]![CornerKey.TopLeft].x += 5;
      layoutFormMocks.confirm.mockResolvedValueOnce(false);

      await layoutForm.selectLayout(faker.lorem.word());

      expect(layoutFormMocks.confirm).toHaveBeenCalledOnce();
      expect(layoutFormMocks.layouts.get).not.toHaveBeenCalled();
      expect(layoutForm.isDirty.value).toBe(true);
    });
  });

  describe('newLayout', () => {
    it('opens the dialog for a new layout', () => {
      const layoutForm = mount();

      layoutForm.newLayout();

      expect(layoutForm.newLayoutOpen.value).toBe(true);
    });
  });

  describe('addLayout', () => {
    it('starts a new draft', async () => {
      const layoutForm = mount();

      const added = await layoutForm.addLayout(faker.lorem.word(), 4);

      expect(added).toBe(true);
      expect(layoutForm.isDraft.value).toBe(true);
      expect(layoutForm.layout.lanes).toHaveLength(4);
    });

    it('counts every opened layout, also a draft after a draft', async () => {
      const layoutForm = mount();
      const before = layoutForm.openCount.value;
      await layoutForm.addLayout(faker.lorem.word(), 2);

      await layoutForm.addLayout(faker.lorem.word(), 2);

      expect(layoutForm.openCount.value).toBe(before + 2);
    });

    it('rejects an existing name', async () => {
      const layoutForm = mount();
      const name = faker.lorem.word();
      layoutForm.layouts.value = summaries(name);

      const added = await layoutForm.addLayout(name, 4);

      expect(added).toBe(false);
      expect(layoutFormMocks.toast.add).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'pages.editor.layoutExists',
        }),
      );
    });
  });

  describe('importLayout', () => {
    it('imports a layout file as a draft', async () => {
      const layoutForm = mount();
      const content = JSON.stringify({
        ...storedLayout(''),
        name: '',
      });

      const name = faker.lorem.word();

      await layoutForm.importLayout(new File([content], `${name}.json`));

      expect(layoutForm.isDraft.value).toBe(true);
      expect(layoutForm.layout.name).toBe(name);
    });

    it('asks before an import replaces an existing layout', async () => {
      const layoutForm = mount();
      const name = faker.lorem.word();
      layoutForm.layouts.value = summaries(name);
      layoutFormMocks.confirm.mockResolvedValueOnce(false);

      await layoutForm.importLayout(
        new File([JSON.stringify(storedLayout(name, 1))], `${faker.lorem.word()}.json`),
      );

      expect(layoutForm.loaded.value).toBe(false);
    });

    it('rejects a file that is not a layout', async () => {
      const layoutForm = mount();

      await layoutForm.importLayout(
        new File([faker.lorem.sentence()], `${faker.lorem.word()}.json`),
      );

      expect(layoutForm.loaded.value).toBe(false);
      expect(layoutFormMocks.toast.add).toHaveBeenCalledOnce();
    });

    it('ignores a missing file', async () => {
      const layoutForm = mount();

      await layoutForm.importLayout(null);

      expect(layoutForm.loaded.value).toBe(false);
      expect(layoutFormMocks.toast.add).not.toHaveBeenCalled();
    });
  });

  describe('downloadLayout', () => {
    it('downloads the layout with unsaved changes', () => {
      const layoutForm = mount(1);
      const description = faker.lorem.sentence();
      layoutForm.layout.description = description;

      layoutForm.downloadLayout();

      expect(layoutFormMocks.download).toHaveBeenCalledWith(
        `${TEST_LAYOUT_NAME}.json`,
        expect.objectContaining({
          description,
          elements: toLayoutRequest(testLayout(1)).elements,
        }),
      );
    });

    it('ignores a missing layout', () => {
      const layoutForm = mount();

      layoutForm.downloadLayout();

      expect(layoutFormMocks.download).not.toHaveBeenCalled();
    });
  });

  describe('saveLayout', () => {
    it('saves after a confirmation and reopens the saved layout', async () => {
      const layoutForm = mount(2);
      const description = faker.lorem.sentence();
      layoutForm.layout.description = description;
      echoSave();

      await layoutForm.saveLayout();
      await flush();

      expect(layoutFormMocks.layouts.save).toHaveBeenCalledWith(
        TEST_LAYOUT_NAME,
        expect.objectContaining({
          description,
          elements: toLayoutRequest(testLayout(2)).elements,
        }),
      );
      expect(layoutForm.isDirty.value).toBe(false);
      expect(layoutFormMocks.layouts.list).toHaveBeenCalled();
    });

    it('stores the background image of a draft on its first save', async () => {
      const layoutForm = mount();
      const image = new Blob([faker.string.alphanumeric(8)]);
      const name = faker.lorem.word();
      await layoutForm.addLayout(name, 2);
      echoSave();
      await layoutForm.setBackgroundImage(image);

      await layoutForm.saveLayout();
      await flush();

      expect(layoutFormMocks.images.set).toHaveBeenCalledWith(`layout:${name}`, image);
    });

    it('saves a renamed layout and deletes it under its old name', async () => {
      const layoutForm = mount(1);
      const name = faker.lorem.word();
      layoutForm.layout.name = name;
      echoSave();

      await layoutForm.saveLayout();
      await flush();

      expect(layoutFormMocks.layouts.save).toHaveBeenCalledWith(name, expect.anything());
      expect(layoutFormMocks.layouts.delete).toHaveBeenCalledWith(TEST_LAYOUT_NAME);
      expect(layoutForm.savedName.value).toBe(name);
    });

    it('rejects a new name another layout already has', async () => {
      const layoutForm = mount(1);
      const otherName = faker.lorem.word();
      layoutForm.layouts.value = summaries(TEST_LAYOUT_NAME, otherName);
      layoutForm.layout.name = otherName;

      await layoutForm.saveLayout();

      expect(layoutFormMocks.layouts.save).not.toHaveBeenCalled();
      expect(layoutFormMocks.toast.add).toHaveBeenCalledOnce();
    });

    it('keeps the layout unsaved without a confirmation', async () => {
      const layoutForm = mount(1);
      layoutFormMocks.confirm.mockResolvedValueOnce(false);

      await layoutForm.saveLayout();

      expect(layoutFormMocks.layouts.save).not.toHaveBeenCalled();
    });

    it('ignores a missing layout', async () => {
      const layoutForm = mount();

      await layoutForm.saveLayout();

      expect(layoutFormMocks.layouts.save).not.toHaveBeenCalled();
    });
  });

  describe('resetLayout', () => {
    it('resets to the saved state after a confirmation', async () => {
      const layoutForm = mount(1);
      layoutForm.layout.description = faker.lorem.sentence();
      layoutForm.editor.selection.selectOnly('1');

      await layoutForm.resetLayout();

      expect(layoutForm.layout.description).toBeNull();
      expect(layoutForm.editor.selection.selected.value.size).toBe(0);
    });

    it('keeps the changes without a confirmation', async () => {
      const layoutForm = mount(1);
      const description = faker.lorem.sentence();
      layoutForm.layout.description = description;
      layoutFormMocks.confirm.mockResolvedValueOnce(false);

      await layoutForm.resetLayout();

      expect(layoutForm.layout.description).toBe(description);
    });
  });

  describe('deleteLayout', () => {
    it('deletes the stored layout after a confirmation', async () => {
      const layoutForm = mount(1);

      await layoutForm.deleteLayout();
      await flush();

      expect(layoutFormMocks.layouts.delete).toHaveBeenCalledWith(TEST_LAYOUT_NAME);
      expect(layoutForm.loaded.value).toBe(false);
    });

    it('deletes the background image with the layout', async () => {
      const layoutForm = mount(1);
      await layoutForm.setBackgroundImage(new Blob([faker.string.alphanumeric(8)]));

      await layoutForm.deleteLayout();
      await flush();

      expect(layoutFormMocks.images.delete).toHaveBeenCalledWith(`layout:${TEST_LAYOUT_NAME}`);
      expect(layoutForm.editor.backgroundImage.image.value).toBeNull();
    });
  });

  describe('placeholders', () => {
    it('offers every placeholder with its value for the sample heat', () => {
      const layoutForm = mount(1);

      const time = layoutForm.placeholders.value.find(
        (placeholder) => placeholder.token === '{{time}}',
      );
      const event = layoutForm.placeholders.value.find(
        (placeholder) => placeholder.token === '{{event}}',
      );

      expect(time?.label).toBe('editor.placeholders.time');
      expect(time?.sample).toMatch(/^\d:\d{2}\.\d{2}$/);
      expect(event?.sample).toBe('12');
    });
  });

  describe('sampleText', () => {
    it('fills the name of a text that shows with a record from the lane of the record', () => {
      const layoutForm = mount(1);
      const heatText = newTextElement('{{name}}');
      const recordText = newTextElement('{{name}}');
      recordText.visibility.show = 'record';

      const heatName = layoutForm.sampleText(heatText, '{{name}}');
      const recordName = layoutForm.sampleText(recordText, '{{name}}');

      expect(heatName).not.toBe('');
      expect(recordName).not.toBe('');
      expect(recordName).not.toBe(heatName);
    });
  });

  describe('isLocked', () => {
    it('keeps an element in place whose group is locked', () => {
      const layoutForm = mountWith(1, [groupOf(newTextElement(''), newTextElement(''))]);
      const group = layoutForm.layout.elements[0]!;
      group.locked = true;

      expect(layoutForm.isLocked(group.group!.children[0]!.id)).toBe(true);
      expect(layoutForm.isLocked('1')).toBe(false);
    });
  });

  describe('isHidden', () => {
    it('hides an element whose group is hidden', () => {
      const layoutForm = mountWith(0, [groupOf(newTextElement(''), newTextElement(''))]);
      const group = layoutForm.layout.elements[0]!;

      layoutForm.editor.visibility.toggle(group.id);

      expect(layoutForm.isHidden(group.group!.children[1]!.id)).toBe(true);
    });
  });

  describe('align', () => {
    it('aligns the lanes in one history entry', () => {
      const layoutForm = mount(3);
      layoutForm.layout.lanes[2]![CornerKey.BottomRight] = pixelPoint(1440, 400);

      layoutForm.align();

      expect(layoutForm.editor.history.canUndo.value).toBe(true);
    });

    it('reports an invalid outline', () => {
      const layoutForm = mount(3);
      layoutForm.layout.lanes[2]![CornerKey.BottomRight] = pixelPoint(500, 160);

      layoutForm.align();

      expect(layoutFormMocks.toast.add).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'pages.editor.alignError',
        }),
      );
      expect(layoutForm.editor.history.canUndo.value).toBe(false);
    });

    it('ignores a missing layout', () => {
      const layoutForm = mount();

      layoutForm.align();

      expect(layoutFormMocks.toast.add).not.toHaveBeenCalled();
    });
  });

  describe('setLaneGap', () => {
    it('distributes the lanes again when the lane gap changes', () => {
      const layoutForm = mount(3);

      layoutForm.setLaneGap(0);

      expect(layoutForm.laneGap.value).toBe(0);
      expect(layoutForm.layout.lanes[1]![CornerKey.TopLeft].y).toBe(
        layoutForm.layout.lanes[0]![CornerKey.BottomLeft].y,
      );
      expect(layoutForm.editor.history.canUndo.value).toBe(true);
    });

    it('records the distributed lanes in the history', () => {
      const layoutForm = mount(3);
      const before = structuredClone(toRaw(layoutForm.layout.lanes[1]!));
      layoutForm.setLaneGap(0);

      layoutForm.editor.history.undo();

      expect(layoutForm.layout.lanes[1]).toEqual(before);
    });

    it('keeps the lanes when the lane gap changes without a valid outline', () => {
      const layoutForm = mount(3);
      layoutForm.layout.lanes[2]![CornerKey.BottomRight] = pixelPoint(500, 160);
      const before = structuredClone(toRaw(layoutForm.layout.lanes[1]!));

      layoutForm.setLaneGap(50);

      expect(layoutForm.laneGap.value).toBe(50);
      expect(layoutForm.layout.lanes[1]).toEqual(before);
      expect(layoutFormMocks.toast.add).not.toHaveBeenCalled();
    });

    it.each([
      {
        laneGap: 101,
      },
      {
        laneGap: 2.5,
      },
    ])('ignores the lane gap $laneGap the backend rejects', ({ laneGap }) => {
      const layoutForm = mount(3);

      layoutForm.setLaneGap(laneGap);

      expect(layoutForm.laneGap.value).toBe(DEFAULT_LANE_GAP);
    });
  });

  describe('addLane', () => {
    it('adds a lane with the next number where the tool drew it and selects it', () => {
      const layoutForm = mount(2);

      layoutForm.addLane({
        bounds: {
          minX: 100,
          minY: 600,
          maxX: 900,
          maxY: 650,
        },
        start: {
          x: 100,
          y: 600,
        },
      });

      const added = layoutForm.layout.lanes[2]!;
      expect(added.lane.number).toBe(3);
      expect(added[CornerKey.TopLeft]).toEqual({
        x: 100,
        y: 600,
      });
      expect([...layoutForm.editor.selection.selected.value]).toEqual([added.id]);
      expect(layoutForm.editor.history.canUndo.value).toBe(true);
    });

    it('places a clicked lane in its default size around the point', () => {
      const layoutForm = mount(1);

      layoutForm.addLane({
        bounds: null,
        start: {
          x: 960,
          y: 540,
        },
      });

      expect(laneBounds(layoutForm.layout.lanes[1]!)).toEqual({
        minX: 480,
        minY: 513,
        maxX: 1440,
        maxY: 567,
      });
    });

    it('adds no lane beyond the most a layout holds', () => {
      const layoutForm = mount(10);

      layoutForm.addLane();

      expect(layoutForm.layout.lanes).toHaveLength(10);
      expect(layoutForm.canAddLane.value).toBe(false);
    });
  });

  describe('addKind', () => {
    it('adds a text where the tool drew it, selects it, and records it', () => {
      const layoutForm = mount(1);

      layoutForm.addKind('text', {
        bounds: {
          minX: 192,
          minY: 108,
          maxX: 960,
          maxY: 216,
        },
        start: {
          x: 192,
          y: 108,
        },
      });

      const added = layoutForm.layout.elements[0]!;
      expect(added.kind).toBe('text');
      expect([added.x, added.y, added.w, added.h]).toEqual([0.1, 0.1, 0.4, 0.1]);
      expect([...layoutForm.editor.selection.selected.value]).toEqual([added.id]);
      expect(layoutForm.editor.history.canUndo.value).toBe(true);
    });

    it('adds a list in its default size around a clicked point', () => {
      const layoutForm = mount(1);

      layoutForm.addKind('startList', {
        bounds: null,
        start: {
          x: 960,
          y: 540,
        },
      });

      const added = layoutForm.layout.elements[0]!;
      expect(added.startList?.recordBadge).toBe('editor.sample.recordBadge');
      expect(added.x + added.w / 2).toBeCloseTo(0.5, 2);
    });

    it('adds a lane like addLane', () => {
      const layoutForm = mount(1);

      layoutForm.addKind('lane');

      expect(layoutForm.layout.lanes).toHaveLength(2);
    });

    it('adds no element beyond the most a layout holds', () => {
      const layoutForm = mountWith(
        0,
        Array.from(
          {
            length: LAYOUT_LIMITS.elements,
          },
          () => newTextElement(''),
        ),
      );

      layoutForm.addKind('splits');

      expect(layoutForm.layout.elements).toHaveLength(LAYOUT_LIMITS.elements);
      expect(layoutFormMocks.toast.add).toHaveBeenCalledOnce();
    });
  });

  describe('addImage', () => {
    it('adds an image in the shape of the asset', () => {
      const layoutForm = mountWith(0, []);

      layoutForm.addImage({
        name: `${faker.lorem.word()}.png`,
        width: 400,
        height: 200,
      });

      const added = layoutForm.layout.elements[0]!;
      expect((added.w * 1920) / (added.h * 1080)).toBeCloseTo(2, 2);
    });
  });

  describe('removeSelected', () => {
    it('removes the selected lanes and numbers the rest without gaps', () => {
      const layoutForm = mount(3);
      layoutForm.editor.selection.selectOnly('1');

      layoutForm.removeSelected();

      expect(layoutForm.layout.lanes.map((lane) => lane.lane.number)).toEqual([1, 2]);
      expect(layoutForm.editor.selection.selected.value.size).toBe(0);
    });

    it('removes the last lane as well, since a layout needs none', () => {
      const layoutForm = mount(1);
      layoutForm.editor.selection.selectOnly('1');

      layoutForm.removeSelected();

      expect(layoutForm.layout.lanes).toEqual([]);
    });

    it('removes the selected elements and every group they leave empty', () => {
      const layoutForm = mountWith(1, [
        groupOf(newTextElement(''), newTextElement('')),
        newTextElement(''),
      ]);
      const [group, text] = layoutForm.layout.elements;
      layoutForm.editor.selection.set([
        ...group!.group!.children.map((child) => child.id),
        text!.id,
      ]);

      layoutForm.removeSelected();

      expect(layoutForm.layout.elements).toEqual([]);
      expect(layoutForm.layout.lanes).toHaveLength(1);
    });
  });

  describe('changeLaneNumber', () => {
    it('swaps the number with the lane that had it', () => {
      const layoutForm = mount(3);

      layoutForm.changeLaneNumber('1', 3);

      expect(layoutForm.layout.lanes.map((lane) => lane.lane.number)).toEqual([3, 2, 1]);
    });
  });

  describe('reverseNumbers', () => {
    it('turns the numbers of the lanes around', () => {
      const layoutForm = mount(3);

      layoutForm.reverseNumbers();

      expect(layoutForm.layout.lanes.map((lane) => lane.lane.number)).toEqual([3, 2, 1]);
    });
  });

  describe('rename', () => {
    it('names a lane and removes the name with an empty one', () => {
      const layoutForm = mount(1);

      const name = faker.lorem.word();

      layoutForm.rename('1', ` ${name} `);
      const named = layoutForm.layout.lanes[0]!.name;
      layoutForm.rename('1', ' ');

      expect(named).toBe(name);
      expect(layoutForm.layout.lanes[0]!.name).toBe('');
    });

    it('names an element in a group', () => {
      const layoutForm = mountWith(0, [groupOf(newTextElement(''), newTextElement(''))]);
      const child = layoutForm.layout.elements[0]!.group!.children[0]!;
      const name = faker.lorem.word();

      layoutForm.rename(child.id, name);

      expect(child.name).toBe(name);
    });
  });

  describe('selectAllOfKind', () => {
    it('selects every lane', () => {
      const layoutForm = mount(3);

      layoutForm.selectAllOfKind();

      expect([...layoutForm.editor.selection.selected.value]).toEqual(['1', '2', '3']);
    });

    it('selects every element of the kind of the selected one', () => {
      const layoutForm = mountWith(1, [
        newTextElement(''),
        newSplitsElement(''),
        newTextElement(''),
      ]);
      const [first, , third] = layoutForm.layout.elements;
      layoutForm.editor.selection.selectOnly(first!.id);

      layoutForm.selectAllOfKind();

      expect([...layoutForm.editor.selection.selected.value]).toEqual([first!.id, third!.id]);
    });
  });

  describe('selectedLaneData', () => {
    it('edits the data of the selected lanes together', () => {
      const layoutForm = mount(2);
      layoutForm.layout.lanes[1]!.lane.textAnchor = TextAnchor.Right;
      layoutForm.editor.selection.set(['1', '2']);

      const mixed = layoutForm.selectedLaneData.value!.textAnchor;
      layoutForm.selectedLaneData.value!.textAnchor = TextAnchor.Left;

      expect(mixed).toBeUndefined();
      expect(layoutForm.layout.lanes.map((lane) => lane.lane.textAnchor)).toEqual([
        TextAnchor.Left,
        TextAnchor.Left,
      ]);
    });
  });

  describe('selectedStyles', () => {
    it('edits the style of lanes and lists together', () => {
      const layoutForm = mountWith(1, [newSplitsElement('')]);
      const list = layoutForm.layout.elements[0]!;
      layoutForm.editor.selection.set(['1', list.id]);

      layoutForm.selectedStyles.value!.textSize = 42;

      expect(layoutForm.layout.lanes[0]!.lane.style.textSize).toBe(42);
      expect(list.splits?.style.textSize).toBe(42);
    });

    it('offers no style for a selection with a text', () => {
      const layoutForm = mountWith(1, [newTextElement('')]);
      layoutForm.editor.selection.set(['1', layoutForm.layout.elements[0]!.id]);

      expect(layoutForm.selectedStyles.value).toBeUndefined();
    });
  });

  describe('selectedVisibility', () => {
    it('edits the visibility of every selected lane and element', () => {
      const layoutForm = mountWith(1, [newTextElement('')]);
      layoutForm.editor.selection.set(['1', layoutForm.layout.elements[0]!.id]);

      layoutForm.selectedVisibility.value!.show = 'official';

      expect(layoutForm.layout.lanes[0]!.visibility.show).toBe('official');
      expect(layoutForm.layout.elements[0]!.visibility.show).toBe('official');
    });
  });

  describe('pasteProperties', () => {
    it('gives the selected lanes the copied data and keeps their numbers', () => {
      const layoutForm = mount(2);
      layoutForm.layout.lanes[0]!.lane.style.textSize = 30;
      layoutForm.layout.lanes[0]!.visibility.show = 'always';
      layoutForm.editor.selection.selectOnly('1');
      layoutForm.copyProperties();
      layoutForm.editor.selection.selectOnly('2');

      layoutForm.pasteProperties();

      expect(layoutForm.layout.lanes[1]!.lane).toEqual({
        ...layoutForm.layout.lanes[0]!.lane,
        number: 2,
      });
      expect(layoutForm.layout.lanes[1]!.visibility.show).toBe('always');
    });

    it('gives the selected texts the copied text and keeps their boxes', () => {
      const layoutForm = mountWith(0, [newTextElement(''), newTextElement('')]);
      const [source, target] = layoutForm.layout.elements;
      source!.text!.template = faker.lorem.words(3);
      target!.x = 0.5;
      layoutForm.editor.selection.selectOnly(source!.id);
      layoutForm.copyProperties();
      layoutForm.editor.selection.selectOnly(target!.id);

      layoutForm.pasteProperties();

      expect(target!.text).toEqual(source!.text);
      expect(target!.x).toBe(0.5);
    });
  });

  describe('rotateSelection', () => {
    it('turns the selected lane around its center', () => {
      const layoutForm = mount(1);
      layoutForm.editor.selection.selectOnly('1');

      layoutForm.rotateSelection(90);

      expect(laneAngle(layoutForm.layout.lanes[0]!)).toBeCloseTo(90);
      expect(layoutForm.editor.history.canUndo.value).toBe(true);
    });

    it('turns a single element to an angle', () => {
      const layoutForm = mountWith(0, [newTextElement('')]);
      layoutForm.editor.selection.selectOnly(layoutForm.layout.elements[0]!.id);

      layoutForm.rotateSelection(270);

      expect(layoutForm.layout.elements[0]!.rotationDeg).toBe(180);
    });
  });

  describe('toggleLock', () => {
    it('locks the selected lane', () => {
      const layoutForm = mount(2);
      layoutForm.editor.selection.selectOnly('1');

      layoutForm.toggleLock();

      expect(layoutForm.activeLane.value?.locked).toBe(true);
    });

    it('records the lock in the history', () => {
      const layoutForm = mount(2);
      layoutForm.editor.selection.selectOnly('1');
      layoutForm.toggleLock();

      layoutForm.editor.history.undo();

      expect(layoutForm.activeLane.value?.locked).toBe(false);
    });

    it('ignores an empty selection', () => {
      const layoutForm = mount(2);

      layoutForm.toggleLock();

      expect(layoutForm.editor.history.canUndo.value).toBe(false);
    });
  });

  describe('setLocked', () => {
    it('locks a single lane', () => {
      const layoutForm = mount(2);

      layoutForm.setLocked('2', true);

      expect(layoutForm.layout.lanes[1]!.locked).toBe(true);
      expect(layoutForm.layout.lanes[0]!.locked).toBe(false);
    });
  });

  describe('restack', () => {
    it('moves the selected element to the top of the stack', () => {
      const layoutForm = mountWith(0, [newTextElement(''), newTextElement(''), newTextElement('')]);
      const [first, second, third] = layoutForm.layout.elements;
      layoutForm.editor.selection.selectOnly(first!.id);

      layoutForm.restack('front');

      expect(layoutForm.layout.elements.map((element) => element.id)).toEqual([
        second!.id,
        third!.id,
        first!.id,
      ]);
    });
  });

  describe('moveLayer', () => {
    it('moves an element after another one of its list', () => {
      const layoutForm = mountWith(0, [newTextElement(''), newTextElement(''), newTextElement('')]);
      const [first, second, third] = layoutForm.layout.elements;

      layoutForm.moveLayer(first!.id, third!.id, true);

      expect(layoutForm.layout.elements.map((element) => element.id)).toEqual([
        second!.id,
        third!.id,
        first!.id,
      ]);
    });

    it('moves no lane', () => {
      const layoutForm = mountWith(1, [newTextElement('')]);

      layoutForm.moveLayer('1', layoutForm.layout.elements[0]!.id, true);

      expect(layoutForm.editor.history.canUndo.value).toBe(false);
    });
  });

  describe('groupSelection', () => {
    it('puts the selected elements into a group and selects it', () => {
      const layoutForm = mountWith(0, [newTextElement(''), newSplitsElement('')]);
      const ids = layoutForm.layout.elements.map((element) => element.id);
      layoutForm.editor.selection.set(ids);

      layoutForm.groupSelection();

      const [group] = layoutForm.layout.elements;
      expect(group?.group?.children.map((child) => child.id)).toEqual(ids);
      expect([...layoutForm.editor.selection.selected.value]).toEqual([group!.id]);
    });
  });

  describe('ungroupSelection', () => {
    it('replaces the selected group by its children and selects them', () => {
      const layoutForm = mountWith(0, [groupOf(newTextElement(''), newTextElement(''))]);
      const group = layoutForm.layout.elements[0]!;
      const ids = group.group!.children.map((child) => child.id);
      layoutForm.editor.selection.selectOnly(group.id);

      layoutForm.ungroupSelection();

      expect(layoutForm.layout.elements.map((element) => element.id)).toEqual(ids);
      expect([...layoutForm.editor.selection.selected.value]).toEqual(ids);
    });
  });

  describe('pressElement', () => {
    it('selects the outermost group of a pressed element', () => {
      const layoutForm = mountWith(0, [groupOf(newTextElement(''), newTextElement(''))]);
      const group = layoutForm.layout.elements[0]!;

      const target = layoutForm.pressElement(group.group!.children[0]!.id, false);

      expect(target).toBe(group.id);
      expect([...layoutForm.editor.selection.selected.value]).toEqual([group.id]);
    });
  });

  describe('enterGroupAt', () => {
    it('enters the group of a double-clicked element and selects the element', () => {
      const layoutForm = mountWith(0, [groupOf(newTextElement(''), newTextElement(''))]);
      const group = layoutForm.layout.elements[0]!;
      const child = group.group!.children[1]!;

      layoutForm.enterGroupAt(child.id);

      expect(layoutForm.enteredGroup.value).toBe(group.id);
      expect([...layoutForm.editor.selection.selected.value]).toEqual([child.id]);
      expect(layoutForm.pressElement(child.id, false)).toBe(child.id);
    });
  });

  describe('selectLayer', () => {
    it('steps into the group of a selected layer', () => {
      const layoutForm = mountWith(0, [groupOf(newTextElement(''), newTextElement(''))]);
      const group = layoutForm.layout.elements[0]!;

      layoutForm.selectLayer(group.group!.children[0]!.id, false);

      expect(layoutForm.enteredGroup.value).toBe(group.id);
    });

    it('adds a lane to the selection', () => {
      const layoutForm = mount(2);
      layoutForm.editor.selection.selectOnly('1');

      layoutForm.selectLayer('2', true);

      expect([...layoutForm.editor.selection.selected.value]).toEqual(['1', '2']);
    });
  });

  describe('duplicateInPlace', () => {
    it('puts copies above the selected elements and selects them', () => {
      const layoutForm = mountWith(0, [newTextElement('')]);
      const original = layoutForm.layout.elements[0]!;
      layoutForm.editor.selection.selectOnly(original.id);

      layoutForm.duplicateInPlace();

      const copy = layoutForm.layout.elements[1]!;
      expect(copy.id).not.toBe(original.id);
      expect(copy.x).toBe(original.x);
      expect([...layoutForm.editor.selection.selected.value]).toEqual([copy.id]);
    });
  });

  describe('transformSelection', () => {
    it('moves and scales the selected lanes into new bounds', () => {
      const layoutForm = mount(2);
      layoutForm.editor.selection.selectAll();
      const from = laneBounds(layoutForm.layout.lanes[0]!);

      layoutForm.transformSelection({
        minX: 0,
        maxX: 480,
        minY: 160,
        maxY: 270,
      });

      expect(laneBounds(layoutForm.layout.lanes[0]!)).toEqual({
        minX: 0,
        maxX: 480,
        minY: from.minY,
        maxY: from.maxY,
      });
    });

    it('keeps a locked lane in place', () => {
      const layoutForm = mount(2);
      layoutForm.layout.lanes[1]!.locked = true;
      const before = laneBounds(layoutForm.layout.lanes[1]!);
      layoutForm.editor.selection.selectAll();

      layoutForm.transformSelection({
        minX: 0,
        maxX: 100,
        minY: 0,
        maxY: 100,
      });

      expect(laneBounds(layoutForm.layout.lanes[1]!)).toEqual(before);
    });

    it('moves and scales a selected element into new bounds on whole pixels', () => {
      const layoutForm = mountWith(0, [newTextElement('')]);
      const element = layoutForm.layout.elements[0]!;
      layoutForm.editor.selection.selectOnly(element.id);

      layoutForm.transformSelection({
        minX: 100,
        minY: 200,
        maxX: 500.4,
        maxY: 300,
      });

      expect([element.x * 1920, element.y * 1080, element.w * 1920, element.h * 1080]).toEqual([
        100, 200, 400, 100,
      ]);
    });
  });

  describe('nudge', () => {
    it('moves the selected lane', () => {
      const layoutForm = mount(2);
      layoutForm.editor.selection.selectOnly('1');
      const before = layoutForm.layout.lanes[0]![CornerKey.TopLeft].x;

      layoutForm.nudge(10, 0);

      expect(layoutForm.layout.lanes[0]![CornerKey.TopLeft].x).toBe(before + 10);
    });

    it('keeps a locked lane in place', () => {
      const layoutForm = mount(2);
      layoutForm.editor.selection.selectOnly('1');
      layoutForm.toggleLock();
      const before = layoutForm.layout.lanes[0]![CornerKey.TopLeft].x;

      layoutForm.nudge(10, 0);

      expect(layoutForm.layout.lanes[0]![CornerKey.TopLeft].x).toBe(before);
    });

    it('ignores a missing layout', () => {
      const layoutForm = mount();

      layoutForm.nudge(1, 1);

      expect(layoutForm.editor.history.canUndo.value).toBe(false);
    });

    it('moves the selected lanes and elements together', () => {
      const layoutForm = mountWith(1, [newTextElement('')]);
      const element = layoutForm.layout.elements[0]!;
      const lane = layoutForm.layout.lanes[0]!;
      const before = [element.x * 1920, lane[CornerKey.TopLeft].x];
      layoutForm.editor.selection.set(['1', element.id]);

      layoutForm.nudge(10, 0);

      expect(element.x * 1920).toBeCloseTo(before[0]! + 10, 6);
      expect(lane[CornerKey.TopLeft].x).toBe(before[1]! + 10);
    });
  });

  describe('alignSelection', () => {
    it('lines up the selected lanes at an edge', () => {
      const layoutForm = mount(2);
      layoutForm.layout.lanes[1]![CornerKey.TopLeft].x = 400;
      layoutForm.layout.lanes[1]![CornerKey.BottomLeft].x = 400;
      layoutForm.editor.selection.set(['1', '2']);

      layoutForm.alignSelection('left');

      expect(laneBounds(layoutForm.layout.lanes[0]!).minX).toBe(400);
    });

    it('records the alignment as one history entry', () => {
      const layoutForm = mount(2);
      layoutForm.layout.lanes[1]![CornerKey.TopLeft].x = 400;
      layoutForm.layout.lanes[1]![CornerKey.BottomLeft].x = 400;
      layoutForm.editor.history.commit();
      layoutForm.editor.selection.set(['1', '2']);
      layoutForm.alignSelection('left');

      layoutForm.editor.history.undo();

      expect(laneBounds(layoutForm.layout.lanes[0]!).minX).toBe(480);
    });

    it('centers a single lane in the image', () => {
      const layoutForm = mount(1);
      layoutForm.editor.selection.selectOnly('1');

      layoutForm.alignSelection('centerY');

      const bounds = laneBounds(layoutForm.layout.lanes[0]!);
      expect((bounds.minY + bounds.maxY) / 2).toBe(540);
    });

    it('keeps a locked lane in place', () => {
      const layoutForm = mount(2);
      layoutForm.layout.lanes[1]!.locked = true;
      const before = laneBounds(layoutForm.layout.lanes[1]!);
      layoutForm.editor.selection.set(['1', '2']);

      layoutForm.alignSelection('top');

      expect(laneBounds(layoutForm.layout.lanes[1]!)).toEqual(before);
    });
  });

  describe('distributeSelection', () => {
    it('evens out the gaps between the selected lanes', () => {
      const layoutForm = mount(3);
      layoutForm.layout.lanes[1]![CornerKey.TopLeft].y += 20;
      layoutForm.layout.lanes[1]![CornerKey.TopRight].y += 20;
      layoutForm.layout.lanes[1]![CornerKey.BottomRight].y += 20;
      layoutForm.layout.lanes[1]![CornerKey.BottomLeft].y += 20;
      layoutForm.editor.selection.selectAll();

      layoutForm.distributeSelection('y');

      expect(laneBounds(layoutForm.layout.lanes[1]!).minY).toBe(220);
    });
  });

  describe('copyElements', () => {
    it('keeps the selected elements for pasting', () => {
      const layoutForm = mountWith(0, [newTextElement('')]);
      layoutForm.editor.selection.selectOnly(layoutForm.layout.elements[0]!.id);

      layoutForm.copyElements();
      layoutForm.pasteElements();

      expect(layoutForm.layout.elements).toHaveLength(2);
    });
  });

  describe('pasteElements', () => {
    it('adds the copies shifted and selects them, each paste further away', () => {
      const layoutForm = mountWith(0, [newTextElement('')]);
      const original = layoutForm.layout.elements[0]!;
      layoutForm.editor.selection.selectOnly(original.id);
      layoutForm.copyElements();

      layoutForm.pasteElements();
      layoutForm.pasteElements();

      const [, first, second] = layoutForm.layout.elements;
      expect(first!.x * 1920).toBeCloseTo(original.x * 1920 + 20, 6);
      expect(second!.x * 1920).toBeCloseTo(original.x * 1920 + 40, 6);
      expect([...layoutForm.editor.selection.selected.value]).toEqual([second!.id]);
    });
  });

  describe('duplicateElements', () => {
    it('adds shifted copies of the selected elements', () => {
      const layoutForm = mountWith(0, [newTextElement('')]);
      layoutForm.editor.selection.selectOnly(layoutForm.layout.elements[0]!.id);

      layoutForm.duplicateElements();

      expect(layoutForm.layout.elements).toHaveLength(2);
      expect(layoutForm.editor.history.canUndo.value).toBe(true);
    });
  });

  describe('setFrameSize', () => {
    it('changes the reference resolution and keeps the lanes in place', () => {
      const layoutForm = mount(1);

      layoutForm.setFrameSize(1280, 720);

      expect(layoutForm.layout.frame.width).toBe(1280);
      expect(layoutForm.layout.frame.height).toBe(720);
      expect(layoutForm.layout.lanes[0]![CornerKey.TopLeft]).toEqual({
        x: 320,
        y: 106.67,
      });
    });

    it('records the reference resolution in the history', () => {
      const layoutForm = mount(1);
      layoutForm.setFrameSize(1280, 720);

      layoutForm.editor.history.undo();

      expect(layoutForm.layout.frame.width).toBe(1920);
      expect(layoutForm.layout.lanes[0]![CornerKey.TopLeft]).toEqual({
        x: 480,
        y: 160,
      });
    });

    it.each([
      {
        width: 0,
      },
      {
        width: 1280.5,
      },
    ])('ignores the width $width the backend rejects', ({ width }) => {
      const layoutForm = mount(1);

      layoutForm.setFrameSize(width, 720);

      expect(layoutForm.layout.frame.width).toBe(1920);
      expect(layoutForm.editor.history.canUndo.value).toBe(false);
    });

    it('ignores a missing layout', () => {
      const layoutForm = mount();

      layoutForm.setFrameSize(1280, 720);

      expect(layoutForm.editor.history.canUndo.value).toBe(false);
    });
  });

  describe('setBackgroundImage', () => {
    it('stores the background image of a saved layout at once', async () => {
      const layoutForm = mount(1);
      const image = new Blob([faker.string.alphanumeric(8)]);

      await layoutForm.setBackgroundImage(image);

      expect(layoutFormMocks.images.set).toHaveBeenCalledWith(`layout:${TEST_LAYOUT_NAME}`, image);
    });

    it('deletes the background image of a saved layout at once', async () => {
      const layoutForm = mount(1);
      await layoutForm.setBackgroundImage(new Blob([faker.string.alphanumeric(8)]));

      await layoutForm.setBackgroundImage(null);

      expect(layoutFormMocks.images.delete).toHaveBeenCalledWith(`layout:${TEST_LAYOUT_NAME}`);
      expect(layoutForm.editor.backgroundImage.image.value).toBeNull();
    });

    it('keeps the background image of a draft until its first save', async () => {
      const layoutForm = mount();
      const image = new Blob([faker.string.alphanumeric(8)]);
      await layoutForm.addLayout(faker.lorem.word(), 2);

      await layoutForm.setBackgroundImage(image);

      expect(layoutFormMocks.images.set).not.toHaveBeenCalled();
    });
  });
});

describe('useLayoutForm', () => {
  let unmount = () => {};

  afterEach(() => unmount());

  it('returns the layout form provided by the editor page', () => {
    let provided: LayoutForm | undefined;
    let injected: LayoutForm | undefined;
    const Child = defineComponent({
      setup() {
        injected = useLayoutForm();
        return () => null;
      },
    });
    const app = createApp({
      setup() {
        provided = provideLayoutForm(null);
        return () => h(Child);
      },
    });

    app.mount(document.createElement('div'));
    unmount = () => app.unmount();

    expect(injected).toBe(provided);
  });

  it('fails outside of the editor page', () => {
    const setup = () => withSetup(() => useLayoutForm());

    expect(setup).toThrow('useLayoutForm must be used below provideLayoutForm');
  });
});

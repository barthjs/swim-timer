import {
  computed,
  inject,
  provide,
  reactive,
  ref,
  shallowRef,
  toRaw,
  toValue,
  type InjectionKey,
  type MaybeRefOrGetter,
} from 'vue';
import { useI18n } from 'vue-i18n';
import { useToast } from '@nuxt/ui/composables';

import { layoutRepository } from '@/api/repositories/layout';
import type { LayoutLaneRequest, LayoutResponse } from '@/api/types/layout';
import { useApiError } from '@/composables/form/useApiError';
import { useConfirm } from '@/composables/ui/useConfirm';
import { useDeleteConfirm } from '@/composables/ui/useDeleteConfirm';
import { useDraftRecovery } from '@/composables/editor/useDraftRecovery';
import { useDiscardGuard } from '@/composables/form/useDiscardConfirm';
import { useDirtyForm } from '@/composables/form/useDirtyForm';
import type { FormErrorTarget } from '@/composables/form/useFormValidation';
import { useMutation } from '@/composables/form/useMutation';
import { useLayoutEditor } from '@/composables/layout/useLayoutEditor';
import { downloadJSON } from '@/lib/browser/download';
import {
  alignOffsets,
  alignReference,
  distributeOffsets,
  type AlignEdge,
  type DistributeAxis,
} from '@/lib/editor/align';
import { mapPointBetween, unionBounds, type Bounds, type Point } from '@/lib/editor/geometry';
import { canAddElement, canRemoveElement } from '@/lib/editor/kinds';
import {
  changeNumber,
  nextNumber,
  renumber,
  reverseNumbers as reverseSequence,
} from '@/lib/editor/sequence';
import { sharedData, type Shared } from '@/lib/editor/shared';
import type { FrameSize } from '@/lib/layout/frame';
import {
  CORNERS,
  DEFAULT_LANE_GAP,
  LANE_SEQUENCE,
  LAYOUT_KINDS,
  alignLanes,
  clampCoordinate,
  createLayout,
  frameOf,
  isDimension,
  isLaneGap,
  laneBounds,
  laneCenter,
  layoutLanes,
  newLaneElement,
  parseLayout,
  rotateLane,
  scaleElements,
  toEditorLayout,
  toLayoutRequest,
  translateLane,
  type EditorLayout,
  type PixelElement,
} from '@/lib/layout/lanes';

/** The size of a lane that a click with the lane tool places, as a share of the frame. */
const NEW_LANE_WIDTH = 0.5;
const NEW_LANE_HEIGHT = 0.05;

/** Where the lane tool places a new lane: the bounds drawn in pixels, or null and the clicked point for a click. */
export type LanePlacement = {
  bounds: Bounds | null;
  start: Point;
};

export type LayoutForm = ReturnType<typeof createLayoutForm>;

const layoutFormKey: InjectionKey<LayoutForm> = Symbol('layoutForm');

/** Creates the layout form for a page and makes it available to its components. */
export function provideLayoutForm(
  form: MaybeRefOrGetter<FormErrorTarget | null | undefined>,
): LayoutForm {
  const layoutForm = createLayoutForm(form);
  provide(layoutFormKey, layoutForm);
  return layoutForm;
}

/** Returns the layout form provided by the editor page. */
export function useLayoutForm(): LayoutForm {
  const layoutForm = inject(layoutFormKey);
  if (!layoutForm) {
    throw new Error('useLayoutForm must be used below provideLayoutForm');
  }
  return layoutForm;
}

/**
 * Holds the edited layout, the editing state of the canvas, and the operations on lanes and stored layouts.
 * The layout is edited in pixels of its reference resolution
 * and converted from and into the stored fractions only when it enters or leaves the editor.
 */
function createLayoutForm(form: MaybeRefOrGetter<FormErrorTarget | null | undefined>) {
  const { t } = useI18n();
  const { messageFor } = useApiError();
  const { confirm } = useConfirm();
  const { confirmDelete } = useDeleteConfirm();
  const toast = useToast();

  const layoutNames = ref<string[]>([]);
  // The name the edited layout is saved under, or null for a new, unsaved draft
  const savedName = ref<string | null>(null);
  const loaded = ref(false);
  // Counts every opened layout, also consecutive drafts without a saved name,
  // so views can reset their editing aids whenever another layout opens.
  const openCount = ref(0);
  // Numbers the opened layouts and the requests for stored ones, so a stored layout that arrives
  // after another one was selected or opened does not replace it.
  let latestOpen = 0;
  const layout = reactive<EditorLayout>(toEditorLayout(createLayout('', 0)));

  // The gap that distributing the lanes keeps, an editing aid that the layout does not store
  const laneGap = ref(DEFAULT_LANE_GAP);

  // The lanes in the order of their numbers, which the selection, Tab, and the layers follow
  const lanes = computed(() => layoutLanes(layout.elements));

  const editor = useLayoutEditor(
    layout,
    () => lanes.value.map((lane) => lane.id),
    () => savedName.value,
  );
  const { selection, visibility, history, backgroundImage, guides } = editor;
  const dirtyForm = useDirtyForm(layout);

  const isDirty = computed(() => loaded.value && dirtyForm.isDirty.value);
  const isDraft = computed(() => loaded.value && savedName.value === null);
  // An unsaved draft is dropped on leaving it, so it counts as a change to discard
  const { confirmDiscard } = useDiscardGuard(computed(() => isDirty.value || isDraft.value));

  // The unsaved changes of a saved layout survive a reload in the browser, opening it again offers them
  const recovery = useDraftRecovery({
    storageKey: 'editor',
    document: () => savedName.value,
    state: layout,
    dirty: isDirty,
    confirm: async () =>
      confirm({
        title: t('editor.draft.title'),
        description: t('editor.draft.description'),
        confirmLabel: t('editor.draft.restore'),
        cancelLabel: t('editor.draft.discard'),
        icon: 'i-lucide-history',
      }),
  });

  // The selected lanes in the order of their numbers
  const selectedLanes = computed(() => lanes.value.filter((lane) => selection.has(lane.id)));

  const activeLane = computed(() =>
    selection.active.value ? (laneById(selection.active.value) ?? null) : null,
  );

  // The selected lanes that can move, since a locked lane keeps its place
  const movableLanes = computed(() => selectedLanes.value.filter((lane) => !lane.locked));

  // The bounds of the selected lanes, which zooming to the selection fills the canvas with
  const selectionBounds = computed<Bounds | null>(() =>
    unionBounds(selectedLanes.value.map(laneBounds)),
  );

  // The lane data of the selected lanes read and written together, where a field with different values is empty
  const selectedLaneData = computed<Shared<LayoutLaneRequest> | undefined>(() =>
    selectedLanes.value.length > 0
      ? sharedData(selectedLanes.value.flatMap((lane) => lane.lane ?? []))
      : undefined,
  );

  // Whether another lane fits, or one of the selected ones can go, within the count of the kind
  const canAddLane = computed(() => canAddElement(LAYOUT_KINDS.lane, lanes.value.length));
  const canRemoveLanes = computed(() =>
    canRemoveElement(LAYOUT_KINDS.lane, lanes.value.length - selectedLanes.value.length + 1),
  );

  // The lane whose data was copied last, kept for pasting into other lanes
  const copiedProperties = shallowRef<LayoutLaneRequest | null>(null);

  // Whether the dialog with the name and the reference resolution of the layout is open
  const documentSetupOpen = ref(false);

  /**
   * Removes the field errors of a failed save, which no longer apply to another state.
   */
  function clearForm(): void {
    toValue(form)?.clear();
  }

  /**
   * Opens a layout as the saved state: the undo history and the dirty check start from it.
   */
  function applyLayout(next: LayoutResponse, name: string | null): void {
    latestOpen++;
    Object.assign(layout, toEditorLayout(structuredClone(next)));
    savedName.value = name;
    loaded.value = true;
    openCount.value++;
    dirtyForm.capture();
    selection.clear();
    visibility.showAll();
    clearForm();
    history.reset();
  }

  /** Closes the open layout without saving it. */
  function closeLayout(): void {
    latestOpen++;
    savedName.value = null;
    loaded.value = false;
    selection.clear();
  }

  /** Reads the names of the stored layouts. */
  async function loadLayoutNames(): Promise<void> {
    try {
      layoutNames.value = await layoutRepository.list();
    } catch (err) {
      toast.add({
        title: messageFor(err),
        icon: 'i-lucide-circle-alert',
        color: 'error',
      });
    }
  }

  /**
   * Opens a stored layout after asking to discard unsaved changes.
   * Only the latest selection is opened, the answer for an earlier one is dropped.
   */
  async function selectLayout(name: string): Promise<void> {
    if (name === savedName.value) return;
    if (!(await confirmDiscard())) return;

    const request = ++latestOpen;
    try {
      const stored = await layoutRepository.get(name);
      if (request !== latestOpen) return;
      applyLayout(stored, name);
    } catch (err) {
      if (request !== latestOpen) return;
      toast.add({
        title: t('pages.editor.loadError', {
          name,
        }),
        description: messageFor(err),
        icon: 'i-lucide-circle-alert',
        color: 'error',
      });
      return;
    }
    await backgroundImage.show(name);
    await recovery.offer();
  }

  // Whether the dialog that asks for the name, the resolution, and the lanes of a new layout is open
  const newLayoutOpen = ref(false);

  /** Opens the dialog for a new layout. */
  function newLayout(): void {
    newLayoutOpen.value = true;
  }

  /**
   * Starts a new draft with evenly spaced lanes after asking to discard unsaved changes,
   * and reports whether it did. The draft is stored on the first save.
   */
  async function addLayout(name: string, laneCount: number, frame?: FrameSize): Promise<boolean> {
    if (layoutNames.value.includes(name)) {
      toast.add({
        title: t('pages.editor.layoutExists'),
        icon: 'i-lucide-circle-alert',
        color: 'error',
      });
      return false;
    }

    if (!(await confirmDiscard())) return false;

    applyLayout(createLayout(name, laneCount, frame), null);
    return true;
  }

  /**
   * Opens a layout file as a draft, named after the file if it holds no name.
   * A stored layout with the same name is replaced on save, so the import asks first.
   */
  async function importLayout(file: File | null | undefined): Promise<void> {
    if (!file) return;

    const imported = parseLayout(await file.text());
    if (!imported) {
      toast.add({
        title: t('pages.editor.importError', {
          name: file.name,
        }),
        icon: 'i-lucide-circle-alert',
        color: 'error',
      });
      return;
    }

    const name = imported.name.trim() || file.name.replace(/\.json$/i, '');

    if (layoutNames.value.includes(name)) {
      const replace = await confirm({
        title: t('pages.editor.importReplaceTitle'),
        description: t('pages.editor.importReplaceDescription', {
          name,
        }),
        confirmLabel: t('pages.editor.importReplace'),
        color: 'error',
        icon: 'i-lucide-file-up',
      });
      if (!replace) return;
    }

    if (!(await confirmDiscard())) return;

    applyLayout(
      {
        ...imported,
        name,
      },
      null,
    );
  }

  /**
   * Saves the layout as shown in the editor, including unsaved changes,
   * as a file that importLayout reads back.
   */
  function downloadLayout(): void {
    if (!loaded.value || !layout.name) return;
    downloadJSON(`${layout.name}.json`, toLayoutRequest(toRaw(layout)));
  }

  const { mutate: persistLayout, pending: saving } = useMutation(
    async () => layoutRepository.save(layout.name, toLayoutRequest(layout)),
    {
      success: () => t('pages.editor.saveSuccess'),
      form,
      values: layout,
      onSuccess: async (saved) => {
        const previous = savedName.value;
        applyLayout(saved, saved.name);
        // A draft or a renamed layout takes the image along, and a renamed layout leaves nothing under its old name
        await backgroundImage.persist(saved.name, previous);
        guides.persist(saved.name, previous);
        if (previous !== null && previous !== saved.name) recovery.discard(previous);
        if (previous !== null && previous !== saved.name) await layoutRepository.delete(previous);
        await loadLayoutNames();
      },
    },
  );

  /** Stores the open layout after a confirmation, a renamed one in place of the stored one unless the name is taken. */
  async function saveLayout(): Promise<void> {
    if (!loaded.value || !layout.name) return;

    const renamed = savedName.value !== null && savedName.value !== layout.name;
    if (renamed && layoutNames.value.includes(layout.name)) {
      toast.add({
        title: t('pages.editor.layoutExists'),
        icon: 'i-lucide-circle-alert',
        color: 'error',
      });
      return;
    }

    const confirmed = await confirm({
      title: t('pages.editor.saveTitle'),
      description: renamed
        ? t('pages.editor.renameDescription', {
            from: savedName.value,
            name: layout.name,
          })
        : t('pages.editor.saveDescription', {
            name: layout.name,
          }),
      confirmLabel: t('common.save'),
      icon: 'i-lucide-save',
    });
    if (confirmed) void persistLayout();
  }

  /** Drops all changes since the layout was opened or saved. */
  async function resetLayout(): Promise<void> {
    const confirmed = await confirm({
      title: t('common.discardTitle'),
      description: t('common.discardDescription'),
      confirmLabel: t('common.discardConfirm'),
      color: 'error',
      icon: 'i-lucide-rotate-ccw',
    });
    if (!confirmed) return;

    dirtyForm.reset();
    selection.clear();
    clearForm();
    history.reset();
  }

  const { mutate: removeLayout, pending: deleting } = useMutation(
    async (name: string) => layoutRepository.delete(name),
    {
      confirm: async (name) =>
        confirmDelete({
          title: t('pages.editor.deleteTitle'),
          description: t('pages.editor.deleteDescription', {
            name,
          }),
        }),
      success: () => t('pages.editor.deleteSuccess'),
      onSuccess: async (_, name) => {
        closeLayout();
        await backgroundImage.remove(name);
        guides.remove(name);
        recovery.discard(name);
        await loadLayoutNames();
      },
    },
  );

  /** Deletes the open layout after a confirmation. */
  async function deleteLayout(): Promise<void> {
    const name = savedName.value;
    if (!name) return;

    await removeLayout(name);
  }

  /** Distributes the lanes between lane 1 and the last lane, see alignLanes. */
  function align(): void {
    if (!loaded.value) return;

    if (!alignLanes(layout.elements, frameOf(layout), laneGap.value)) {
      toast.add({
        title: t('pages.editor.alignError'),
        icon: 'i-lucide-circle-alert',
        color: 'error',
      });
      return;
    }
    history.commit();
  }

  /** Changes the gap between the lanes and aligns them again in one undo step, ignoring values out of range. */
  function setLaneGap(gap: number): void {
    if (!loaded.value || !isLaneGap(gap) || gap === laneGap.value) return;

    laneGap.value = gap;
    alignLanes(layout.elements, frameOf(layout), gap);
    history.commit();
  }

  /**
   * Adds a lane with the next number and selects it alone, unless the layout holds the most lanes it may.
   * With a placement, it fills the drawn bounds, or keeps its default size centered on the clicked point.
   */
  function addLane(placement?: LanePlacement): void {
    if (!loaded.value || !canAddLane.value) return;

    const frame = frameOf(layout);
    const lane = newLaneElement(
      nextNumber(lanes.value, LANE_SEQUENCE),
      laneBoundsFor(placement, frame),
    );
    layout.elements.push(lane);
    selection.selectOnly(lane.id);
    history.commit();
  }

  /**
   * Removes the selected lanes and numbers the remaining ones without gaps,
   * as long as the layout keeps the fewest lanes it needs.
   */
  function removeSelected(): void {
    const remove = new Set(selection.selected.value);
    if (!loaded.value || remove.size === 0) return;
    if (!canRemoveElement(LAYOUT_KINDS.lane, lanes.value.length - remove.size + 1)) {
      toast.add({
        title: t('pages.editor.removeLastLane'),
        icon: 'i-lucide-circle-alert',
        color: 'error',
      });
      return;
    }

    // Removing in place keeps the raw elements in the state, which the history clones
    for (let index = layout.elements.length - 1; index >= 0; index--) {
      if (remove.has(layout.elements[index]!.id)) layout.elements.splice(index, 1);
    }
    renumber(layoutLanes(layout.elements), LANE_SEQUENCE);
    selection.clear();
    visibility.showAll();
    history.commit();
  }

  /** Gives a lane another number, which the lane that had it takes over. */
  function changeLaneNumber(id: string, number: number): void {
    const lane = laneById(id);
    if (!lane || !changeNumber(lanes.value, LANE_SEQUENCE, lane, number)) return;
    history.commit();
  }

  /** Turns the numbers of the lanes around, so the lane at the top shows the last lane of the heat. */
  function reverseNumbers(): void {
    if (!loaded.value) return;
    reverseSequence(lanes.value, LANE_SEQUENCE);
    history.commit();
  }

  /** Gives a lane a name, which an empty one removes again. */
  function rename(id: string, name: string): void {
    const lane = laneById(id);
    if (!lane) return;
    lane.name = name.trim();
    history.commit();
  }

  /** Selects every lane, so the properties edit them together. */
  function selectAllOfKind(): void {
    selection.set(lanes.value.map((lane) => lane.id));
  }

  /** Keeps the lane data of the single selected lane for pasting into other lanes. */
  function copyProperties(): void {
    const [lane] = selectedLanes.value;
    if (selectedLanes.value.length !== 1 || !lane?.lane) return;
    copiedProperties.value = structuredClone(toRaw(lane.lane));
  }

  /** Gives the selected lanes the copied text size and alignment, while their number and corners stay. */
  function pasteProperties(): void {
    const source = copiedProperties.value;
    if (!source || selectedLanes.value.length === 0) return;
    for (const lane of selectedLanes.value) {
      if (!lane.lane) continue;
      lane.lane.textSize = source.textSize;
      lane.lane.textAnchor = source.textAnchor;
    }
    history.commit();
  }

  /** Turns the single selected, unlocked lane around its center to an angle relative to its current one. */
  function rotateSelection(degrees: number): void {
    const [lane] = movableLanes.value;
    if (!loaded.value || movableLanes.value.length !== 1 || !lane || degrees === 0) return;
    rotateLane(lane, structuredClone(toRaw(lane)), laneCenter(lane), degrees, frameOf(layout));
    history.commit();
  }

  /** Locks every selected lane while one of them is unlocked, and unlocks them otherwise. */
  function toggleLock(): void {
    const selected = selectedLanes.value;
    if (selected.length === 0) return;

    const lock = selected.some((lane) => !lane.locked);
    for (const lane of selected) {
      lane.locked = lock;
    }
    history.commit();
  }

  /**
   * Moves every selected, unlocked lane. A series of nudges becomes one history entry once it rests.
   */
  function nudgeLanes(dx: number, dy: number): void {
    if (!loaded.value) return;
    moveLanes(
      movableLanes.value,
      movableLanes.value.map(() => ({
        x: dx,
        y: dy,
      })),
    );
  }

  /**
   * Lines up the selected, unlocked lanes at an edge
   * or a center line of their bounds, or a single lane with the image.
   */
  function alignSelection(edge: AlignEdge): void {
    const moved = movableLanes.value;
    if (!loaded.value || moved.length === 0) return;

    const bounds = moved.map(laneBounds);
    moveLanes(moved, alignOffsets(bounds, edge, alignReference(bounds, frameOf(layout))));
    history.commit();
  }

  /** Spaces the selected, unlocked lanes evenly along an axis. */
  function distributeSelection(axis: DistributeAxis): void {
    const moved = movableLanes.value;
    if (!loaded.value) return;

    moveLanes(moved, distributeOffsets(moved.map(laneBounds), axis));
    history.commit();
  }

  /** Locks or unlocks a single lane. */
  function setLaneLocked(id: string, locked: boolean): void {
    const lane = laneById(id);
    if (!lane || lane.locked === locked) return;
    lane.locked = locked;
    history.commit();
  }

  /**
   * Moves and scales the selected, unlocked lanes together into new bounds,
   * so they keep their places relative to each other. Every corner stays inside the image.
   */
  function transformSelection(target: Bounds): void {
    const transformed = movableLanes.value;
    const from = unionBounds(transformed.map(laneBounds));
    if (!loaded.value || !from) return;

    const frame = frameOf(layout);
    for (const lane of transformed) {
      for (const corner of CORNERS) {
        const moved = mapPointBetween(lane[corner], from, target);
        lane[corner].x = clampCoordinate(moved.x, frame.width);
        lane[corner].y = clampCoordinate(moved.y, frame.height);
      }
    }
    history.commit();
  }

  /** Moves each lane by its own shift. Every corner stays inside the image, see translateLane. */
  function moveLanes(moved: PixelElement[], offsets: Point[]): void {
    const frame = frameOf(layout);
    moved.forEach((lane, index) => {
      const offset = offsets[index]!;
      translateLane(lane, structuredClone(toRaw(lane)), offset.x, offset.y, frame);
    });
  }

  /**
   * Changes the reference resolution with the lanes keeping their place in the image, ignoring sizes the backend rejects.
   */
  function setFrameSize(width: number, height: number): void {
    if (!loaded.value || !isDimension(width) || !isDimension(height)) return;
    if (width === layout.frame.width && height === layout.frame.height) return;

    scaleElements(layout.elements, frameOf(layout), {
      width,
      height,
    });
    layout.frame.width = width;
    layout.frame.height = height;
    history.commit();
  }

  /** Shows an image behind the lanes, or removes it with null, see useBackgroundImage. */
  async function setBackgroundImage(image: Blob | null): Promise<void> {
    await backgroundImage.set(image, savedName.value);
  }

  /** Returns the lane with the given ID. */
  function laneById(id: string): PixelElement | undefined {
    return layout.elements.find((element) => element.id === id);
  }

  return {
    layout,
    editor,
    layoutNames,
    savedName,
    loaded,
    openCount,
    dirtyForm,
    isDirty,
    isDraft,
    laneGap,
    lanes,
    selectedLanes,
    activeLane,
    movableLanes,
    selectionBounds,
    selectedLaneData,
    canAddLane,
    canRemoveLanes,
    copiedProperties,
    documentSetupOpen,
    saving,
    deleting,
    confirmDiscard,
    loadLayoutNames,
    selectLayout,
    newLayout,
    newLayoutOpen,
    addLayout,
    importLayout,
    downloadLayout,
    saveLayout,
    resetLayout,
    deleteLayout,
    align,
    setLaneGap,
    addLane,
    removeSelected,
    changeLaneNumber,
    reverseNumbers,
    rename,
    selectAllOfKind,
    copyProperties,
    pasteProperties,
    rotateSelection,
    toggleLock,
    nudgeLanes,
    setLaneLocked,
    alignSelection,
    distributeSelection,
    transformSelection,
    setFrameSize,
    setBackgroundImage,
  };
}

/** Returns the bounds of a new lane in whole pixels within the frame, see addLane. */
function laneBoundsFor(placement: LanePlacement | undefined, frame: FrameSize): Bounds {
  if (placement?.bounds) {
    return {
      minX: clampCoordinate(placement.bounds.minX, frame.width),
      minY: clampCoordinate(placement.bounds.minY, frame.height),
      maxX: clampCoordinate(placement.bounds.maxX, frame.width),
      maxY: clampCoordinate(placement.bounds.maxY, frame.height),
    };
  }
  const width = frame.width * NEW_LANE_WIDTH;
  const height = frame.height * NEW_LANE_HEIGHT;
  const center = placement?.start ?? {
    x: frame.width / 2,
    y: frame.height / 2,
  };
  const minX = clampCoordinate(Math.min(center.x - width / 2, frame.width - width), frame.width);
  const minY = clampCoordinate(
    Math.min(center.y - height / 2, frame.height - height),
    frame.height,
  );
  return {
    minX,
    minY,
    maxX: clampCoordinate(minX + width, frame.width),
    maxY: clampCoordinate(minY + height, frame.height),
  };
}

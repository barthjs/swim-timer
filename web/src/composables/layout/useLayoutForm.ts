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
import type { AssetResponse } from '@/api/types/asset';
import type {
  LayoutDetailResponse,
  LayoutElementKind,
  LayoutElementRequest,
  LayoutImageRequest,
  LayoutLaneRequest,
  LayoutResponse,
  LayoutSplitsRequest,
  LayoutHeadingRequest,
  LayoutLaneRowRequest,
  LayoutStartListRequest,
  LayoutStyleRequest,
  LayoutTextRequest,
  LayoutVisibilityRequest,
} from '@/api/types/layout';
import type { ColorSwatch } from '@/components/form/ColorField.vue';
import type { BoxDragModel } from '@/composables/editor/useBoxDrag';
import { useDraftRecovery } from '@/composables/editor/useDraftRecovery';
import { useEditorFiles } from '@/composables/editor/useEditorFiles';
import { useApiError } from '@/composables/form/useApiError';
import { useDiscardGuard } from '@/composables/form/useDiscardConfirm';
import { useDirtyForm } from '@/composables/form/useDirtyForm';
import type { FormErrorTarget } from '@/composables/form/useFormValidation';
import { useMutation } from '@/composables/form/useMutation';
import { useLayoutEditor } from '@/composables/layout/useLayoutEditor';
import { useConfirm } from '@/composables/ui/useConfirm';
import { useDeleteConfirm } from '@/composables/ui/useDeleteConfirm';
import { downloadJSON } from '@/lib/browser/download';
import {
  alignOffsets,
  alignReference,
  distributeOffsets,
  type AlignEdge,
  type DistributeAxis,
} from '@/lib/editor/align';
import {
  boxBounds,
  boxElements,
  boxesBounds,
  elementBounds,
  fitElement,
  isTurned,
  moveElement,
  roundBox,
} from '@/lib/editor/boxes';
import {
  clamp,
  clampOffset,
  mapPointBetween,
  sizeBounds,
  unionBounds,
  type Bounds,
  type Point,
} from '@/lib/editor/geometry';
import { canAddElement, canRemoveElement } from '@/lib/editor/kinds';
import {
  changeNumber,
  nextNumber,
  renumber,
  reverseNumbers as reverseSequence,
} from '@/lib/editor/sequence';
import { sharedData, type Shared } from '@/lib/editor/shared';
import type { TextPlaceholder } from '@/lib/editor/texts';
import {
  copyElement,
  groupElements,
  locateElement,
  removeElements,
  restackElements,
  ungroupElement,
  type ElementLocation,
  type StackStep,
} from '@/lib/editor/tree';
import type { FrameSize } from '@/lib/layout/frame';
import {
  CORNERS,
  DEFAULT_LANE_GAP,
  LANE_SEQUENCE,
  alignLanes,
  clampCoordinate,
  isLaneGap,
  laneBounds,
  laneCenter,
  layoutLanes,
  newLaneElement,
  rotateLane,
  scaleElements,
  translateLane,
  type PixelElement,
} from '@/lib/layout/lanes';
import {
  DEFAULT_FRAME_HEIGHT,
  DEFAULT_FRAME_WIDTH,
  LAYOUT_KINDS,
  LAYOUT_LIMITS,
  createLayout,
  defaultStyle,
  frameOf,
  isDimension,
  parseLayout,
  toEditorLayout,
  toLayoutRequest,
  type EditorLayout,
} from '@/lib/layout/layout';
import {
  isRotatable,
  layoutChildren,
  newGroupElement,
  newImageElement,
  newSplitsElement,
  newHeadingElement,
  newLaneRowElement,
  newStartListElement,
  newTextElement,
} from '@/lib/layout/layoutElements';
import {
  PLACEHOLDER_KEYS,
  elementLane,
  fillTemplate,
  usesLane,
  placeholderToken,
  type OverlayData,
} from '@/lib/overlay/data';
import { PALETTE_ROLES, roleColor } from '@/lib/overlay/colors';
import { sampleData } from '@/lib/overlay/sample';

/** The size of a lane that a click with the lane tool places, as a share of the frame. */
const NEW_LANE_WIDTH = 0.5;
const NEW_LANE_HEIGHT = 0.05;

/** The smallest width or height of a box, as a fraction of the image. */
export const MIN_SIZE_FRACTION = 0.005;

/** How far pasted and duplicated elements lie from their originals, in pixels of the reference resolution. */
const PASTE_OFFSET_PX = 20;

/** Where a tool places a new element: the bounds drawn in pixels, or null and the clicked point for a click. */
export type ElementPlacement = {
  bounds: Bounds | null;
  start: Point;
};

/** A kind of element a tool of the editor creates. */
export type CreatedKind = Exclude<LayoutElementKind, 'group' | 'image'>;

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
 * Holds the edited layout, the editing state of the canvas, and the operations on its lanes,
 * its elements, and the stored layouts. The lanes are edited in pixels of the reference resolution
 * and converted from and into the stored fractions only when they enter or leave the editor,
 * while the boxes of the elements stay fractions. Both share the pixels of the reference resolution
 * as the units of the canvas, the bounds, and the fields.
 */
function createLayoutForm(form: MaybeRefOrGetter<FormErrorTarget | null | undefined>) {
  const { t, locale } = useI18n();
  const { messageFor } = useApiError();
  const { confirm } = useConfirm();
  const { confirmDelete } = useDeleteConfirm();
  const toast = useToast();

  const layouts = ref<LayoutResponse[]>([]);
  const layoutNames = computed(() => layouts.value.map((stored) => stored.name));
  // The name the edited layout is saved under, or null for a new, unsaved draft
  const savedName = ref<string | null>(null);
  const loaded = ref(false);
  // Counts every opened layout, also consecutive drafts without a saved name,
  // so views can reset their editing aids whenever another layout opens.
  const openCount = ref(0);
  // Numbers the opened layouts and the requests for stored ones, so a stored layout that arrives
  // after another one was selected or opened does not replace it.
  let latestOpen = 0;
  const layout = reactive<EditorLayout>(
    toEditorLayout(
      createLayout('', {
        laneCount: 0,
        frame: {
          width: 1,
          height: 1,
        },
        locale: locale.value,
        font: '',
        recordBadge: '',
      }),
    ),
  );

  // The size of the image in pixels, the units the canvas, the bounds, and the fields work in
  const content = computed<FrameSize>(() => frameOf(layout));

  // The fonts and images the texts, widgets, and images of the layouts use
  const files = useEditorFiles();

  // The gap that distributing the lanes keeps, an editing aid that the layout does not store
  const laneGap = ref(DEFAULT_LANE_GAP);

  // The lanes in the order of their numbers, which the selection, Tab, and the layers follow
  const lanes = computed(() => layoutLanes(layout.lanes));

  // The group whose elements a click on the canvas selects, entered by a double click, or null for the top level
  const enteredGroup = ref<string | null>(null);

  // The elements the selection and Tab step through after the lanes, the children of the entered group or the top level
  const levelElements = computed<LayoutElementRequest[]>(() => {
    if (enteredGroup.value !== null) {
      const group = locate(enteredGroup.value);
      if (group?.element.group) return group.element.group.children;
    }
    return layout.elements;
  });

  const editor = useLayoutEditor(
    layout,
    () => [
      ...lanes.value.map((lane) => lane.id),
      ...levelElements.value.map((element) => element.id),
    ],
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
    accepts: isLayoutDraft,
  });

  // The sample heat the elements show in the editor, with every text of it in the language of the interface
  const sample = computed<OverlayData>(() =>
    sampleData(t('editor.sample.eventName'), t('editor.sample.recordTable')),
  );

  // The placeholders a text can hold, each with the value of the sample heat for lane 1
  const placeholders = computed<TextPlaceholder[]>(() => {
    const lane = elementLane(sample.value, 'heat', 1);
    return PLACEHOLDER_KEYS.map((key) => ({
      token: placeholderToken(key),
      label: t(`editor.placeholders.${key}`),
      sample: fillTemplate(placeholderToken(key), sample.value, lane, layout.format),
    }));
  });

  /**
   * Fills the placeholders of a template of an element with the sample heat as the canvas shows it,
   * with the lane of a record for a text that only shows with a record.
   */
  function sampleText(element: LayoutElementRequest, template: string): string {
    const lane = usesLane(template)
      ? elementLane(sample.value, element.visibility.show, element.text?.lane ?? 1)
      : null;
    return fillTemplate(template, sample.value, lane, layout.format);
  }

  // The colors of the palette, which the colors of the texts and the widgets offer to refer to
  const swatches = computed<ColorSwatch[]>(() =>
    PALETTE_ROLES.map((role) => ({
      label: t(`editor.palette.${role}`),
      value: roleColor(role),
      color: layout.palette[role],
    })),
  );

  // The selected lanes in the order of their numbers, and the selected elements in stacking order
  const selectedLanes = computed(() => lanes.value.filter((lane) => selection.has(lane.id)));
  const selectedElements = computed<LayoutElementRequest[]>(() =>
    levelElements.value.filter((element) => selection.has(element.id)),
  );

  // The kind all selected lanes and elements share, whose fields the context bar edits together, or null
  const selectedKind = computed<LayoutElementKind | null>(() => {
    const kinds = new Set<LayoutElementKind>([
      ...selectedLanes.value.map((lane) => lane.kind),
      ...selectedElements.value.map((element) => element.kind),
    ]);
    return kinds.size === 1 ? [...kinds][0]! : null;
  });

  const activeLane = computed(() =>
    selection.active.value ? (laneById(selection.active.value) ?? null) : null,
  );

  // The single selected element, whose details the panels show
  const selectedElement = computed<LayoutElementRequest | undefined>(() =>
    selection.active.value !== null ? locate(selection.active.value)?.element : undefined,
  );

  // The selected lanes and elements that can move, since a locked one or one in a locked group keeps its place
  const movableLanes = computed(() => selectedLanes.value.filter((lane) => !lane.locked));
  const movableElements = computed<LayoutElementRequest[]>(() =>
    selectedElements.value.filter((element) => !isLocked(element.id)),
  );
  const movableCount = computed(() => movableLanes.value.length + movableElements.value.length);

  // The bounds of the selection in pixels, which zooming to the selection fills the canvas with
  const selectionBounds = computed<Bounds | null>(() =>
    unionBounds([
      ...selectedLanes.value.map(laneBounds),
      ...selectedElements.value.map((element) =>
        elementBounds(element, layoutChildren, content.value),
      ),
    ]),
  );

  // The single selected element that can move and turns, whose box the transform fields show before its rotation
  const turnableElement = computed<LayoutElementRequest | undefined>(() => {
    const [element] = movableElements.value;
    return movableLanes.value.length === 0 &&
      movableElements.value.length === 1 &&
      element &&
      isRotatable(element)
      ? element
      : undefined;
  });

  // The bounds of the selected elements that can move, which the transform fields of the boxes show,
  // and for a single turned element its box before the rotation.
  const movableBounds = computed<Bounds | null>(() => {
    const turnable = turnableElement.value;
    if (turnable && isTurned(turnable)) return boxBounds(turnable, content.value);
    return unionBounds(
      movableElements.value.map((element) => elementBounds(element, layoutChildren, content.value)),
    );
  });

  // The rotation of the single element that can move and turns, or null for a selection that does not turn
  const movableRotation = computed<number | null>(() => turnableElement.value?.rotationDeg ?? null);

  // The data of the selected lanes and elements of a kind read and written together,
  // where a field with different values is empty.
  const selectedLaneData = computed<Shared<LayoutLaneRequest> | undefined>(() =>
    selectedKind.value === 'lane'
      ? sharedData(selectedLanes.value.map((lane) => lane.lane))
      : undefined,
  );
  const selectedTexts = computed<Shared<LayoutTextRequest> | undefined>(() =>
    selectedKind.value === 'text'
      ? sharedData(selectedElements.value.flatMap((element) => element.text ?? []))
      : undefined,
  );
  const selectedImages = computed<Shared<LayoutImageRequest> | undefined>(() =>
    selectedKind.value === 'image'
      ? sharedData(selectedElements.value.flatMap((element) => element.image ?? []))
      : undefined,
  );
  const selectedSplits = computed<Shared<LayoutSplitsRequest> | undefined>(() =>
    selectedKind.value === 'splits'
      ? sharedData(selectedElements.value.flatMap((element) => element.splits ?? []))
      : undefined,
  );
  const selectedStartLists = computed<Shared<LayoutStartListRequest> | undefined>(() =>
    selectedKind.value === 'startList'
      ? sharedData(selectedElements.value.flatMap((element) => element.startList ?? []))
      : undefined,
  );
  const selectedHeadings = computed<Shared<LayoutHeadingRequest> | undefined>(() =>
    selectedKind.value === 'heading'
      ? sharedData(selectedElements.value.flatMap((element) => element.heading ?? []))
      : undefined,
  );
  const selectedLaneRows = computed<Shared<LayoutLaneRowRequest> | undefined>(() =>
    selectedKind.value === 'laneRow'
      ? sharedData(selectedElements.value.flatMap((element) => element.laneRow ?? []))
      : undefined,
  );

  // The styles of the selected lanes, lists, headings, and lane rows, which share their fields
  const selectedStyles = computed<Shared<LayoutStyleRequest> | undefined>(() => {
    const styles = [
      ...selectedLanes.value.map((lane) => lane.lane.style),
      ...selectedElements.value.flatMap(
        (element) =>
          element.splits?.style ??
          element.startList?.style ??
          element.heading?.style ??
          element.laneRow?.style ??
          [],
      ),
    ];
    const count = selectedLanes.value.length + selectedElements.value.length;
    return styles.length > 0 && styles.length === count ? sharedData(styles) : undefined;
  });

  // The visibility of every selected lane and element
  const selectedVisibility = computed<Shared<LayoutVisibilityRequest> | undefined>(() => {
    const visibilities = [
      ...selectedLanes.value.map((lane) => lane.visibility),
      ...selectedElements.value.map((element) => element.visibility),
    ];
    return visibilities.length > 0 ? sharedData(visibilities) : undefined;
  });

  // Whether another lane fits, or one of the selected ones can go, within the count of the kind
  const canAddLane = computed(() => canAddElement(LAYOUT_KINDS.lane, lanes.value.length));
  const canRemoveLanes = computed(() =>
    canRemoveElement(LAYOUT_KINDS.lane, lanes.value.length - selectedLanes.value.length + 1),
  );

  // The elements copied last, kept for pasting into any layout
  const clipboard = ref<LayoutElementRequest[]>([]);

  // The lane or element whose data was copied last, kept for pasting into others of its kind.
  // A shallow ref keeps it a plain object, which structuredClone copies.
  const copiedProperties = shallowRef<PixelElement | LayoutElementRequest | null>(null);
  const canCopyProperties = computed(
    () =>
      selection.selected.value.size === 1 &&
      (activeLane.value !== null ||
        (selectedElement.value !== undefined && selectedElement.value.kind !== 'group')),
  );
  const canPasteProperties = computed(
    () => copiedProperties.value !== null && selectedKind.value === copiedProperties.value.kind,
  );

  // Whether the dialog with the name, the resolution, the colors, and the formats of the layout is open
  const documentSetupOpen = ref(false);

  // Whether the dialog that asks for the name, the resolution, and the lanes of a new layout is open
  const newLayoutOpen = ref(false);

  /** Removes the field errors of a failed save, which no longer apply to another state. */
  function clearForm(): void {
    toValue(form)?.clear();
  }

  /** Opens a layout as the saved state: the undo history and the dirty check start from it. */
  function applyLayout(next: LayoutDetailResponse, name: string | null): void {
    latestOpen++;
    Object.assign(layout, toEditorLayout(structuredClone(next)));
    savedName.value = name;
    loaded.value = true;
    openCount.value++;
    enteredGroup.value = null;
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
    enteredGroup.value = null;
    selection.clear();
  }

  /** Reads the stored layouts. */
  async function loadLayouts(): Promise<void> {
    try {
      layouts.value = await layoutRepository.list();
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

  /** Opens the dialog for a new layout. */
  function newLayout(): void {
    newLayoutOpen.value = true;
  }

  /**
   * Starts a new draft with evenly spaced lanes after asking to discard unsaved changes,
   * and reports whether it did. The draft is stored on the first save.
   */
  async function addLayout(
    name: string,
    laneCount: number,
    frame: FrameSize = {
      width: DEFAULT_FRAME_WIDTH,
      height: DEFAULT_FRAME_HEIGHT,
    },
  ): Promise<boolean> {
    if (layoutNames.value.includes(name)) {
      toast.add({
        title: t('pages.editor.layoutExists'),
        icon: 'i-lucide-circle-alert',
        color: 'error',
      });
      return false;
    }

    if (!(await confirmDiscard())) return false;

    await files.load();
    applyLayout(
      createLayout(name, {
        laneCount,
        frame,
        locale: locale.value,
        font: defaultFont(),
        recordBadge: t('editor.sample.recordBadge'),
      }),
      null,
    );
    return true;
  }

  /**
   * Opens a layout file as a draft, named after the file if it holds no name.
   * A stored layout with the same name is replaced on save, so the import asks first.
   */
  async function importLayout(file: File | null | undefined): Promise<void> {
    if (!file) return;

    const imported = parseLayout(await file.text(), locale.value);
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
        await loadLayouts();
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
    enteredGroup.value = null;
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
        await loadLayouts();
      },
    },
  );

  /** Deletes the open layout after a confirmation. */
  async function deleteLayout(): Promise<void> {
    const name = savedName.value;
    if (!name) return;

    await removeLayout(name);
  }

  /** Returns the font a new lane, text, or widget starts with, or an empty name without fonts. */
  function defaultFont(): string {
    return (files.fonts.value.find((font) => font.default) ?? files.fonts.value[0])?.name ?? '';
  }

  /** Returns where the element with the given ID sits among the elements, or null for a lane or an unknown ID. */
  function locate(id: string): ElementLocation<LayoutElementRequest> | null {
    return locateElement(layout.elements, id, layoutChildren);
  }

  /** Reports whether a lane or an element keeps its place, since it or one of its groups is locked. */
  function isLocked(id: string): boolean {
    const lane = laneById(id);
    if (lane) return lane.locked;
    const found = locate(id);
    if (!found) return false;
    return found.element.locked || found.ancestors.some((group) => group.locked);
  }

  /** Reports whether a lane or an element is hidden, an element also through one of its groups. */
  function isHidden(id: string): boolean {
    const found = locate(id);
    if (!found) return visibility.isHidden(id);
    return [...found.ancestors, found.element].some((element) => visibility.isHidden(element.id));
  }

  /** Distributes the lanes between lane 1 and the last lane, see alignLanes. */
  function align(): void {
    if (!loaded.value) return;

    if (!alignLanes(layout.lanes, frameOf(layout), laneGap.value)) {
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
    alignLanes(layout.lanes, frameOf(layout), gap);
    history.commit();
  }

  /**
   * Adds a lane with the next number and selects it alone, unless the layout holds the most lanes it may.
   * With a placement, it fills the drawn bounds, or keeps its default size centered on the clicked point.
   */
  function addLane(placement?: ElementPlacement): void {
    if (!loaded.value || !canAddLane.value) return;

    const frame = frameOf(layout);
    // The style of the existing lanes comes from the reactive state, which structuredClone cannot copy
    const existing = lanes.value[0];
    const style = existing ? toRaw(existing.lane.style) : defaultStyle(defaultFont());
    const lane = newLaneElement(
      nextNumber(lanes.value, LANE_SEQUENCE),
      laneBoundsFor(placement, frame),
      style,
      existing?.lane.recordBadge ?? t('editor.sample.recordBadge'),
    );
    layout.lanes.push(lane);
    enteredGroup.value = null;
    selection.selectOnly(lane.id);
    history.commit();
  }

  /** Reports whether a further element fits on the top level, within the most elements a list takes. */
  function canAdd(): boolean {
    return layout.elements.length < LAYOUT_LIMITS.elements;
  }

  /**
   * Adds an element on top of the layout and selects it alone. With a placement, its box fills the drawn bounds,
   * or keeps its size centered on the clicked point, and stays on the image.
   */
  function addElement(element: LayoutElementRequest, placement?: ElementPlacement): void {
    if (!loaded.value || !hasRoom(layout.elements, 1)) return;
    if (placement) placeBox(element, placement);
    layout.elements.push(element);
    enteredGroup.value = null;
    selection.selectOnly(element.id);
    history.commit();
  }

  /** Moves the box of a new element to where a tool placed it, on whole pixels. */
  function placeBox(element: LayoutElementRequest, placement: ElementPlacement): void {
    const { width, height } = content.value;
    if (placement.bounds) {
      element.x = clamp(placement.bounds.minX / width, 0, 1);
      element.y = clamp(placement.bounds.minY / height, 0, 1);
      element.w = Math.max(
        MIN_SIZE_FRACTION,
        (placement.bounds.maxX - placement.bounds.minX) / width,
      );
      element.h = Math.max(
        MIN_SIZE_FRACTION,
        (placement.bounds.maxY - placement.bounds.minY) / height,
      );
    } else {
      element.x = placement.start.x / width - element.w / 2;
      element.y = placement.start.y / height - element.h / 2;
    }
    roundBox(element, content.value, MIN_SIZE_FRACTION);
  }

  /** Adds an element of a kind a tool creates where it placed it, a lane by addLane. */
  function addKind(kind: CreatedKind, placement?: ElementPlacement): void {
    const font = defaultFont();
    switch (kind) {
      case 'lane':
        addLane(placement);
        return;
      case 'text':
        addElement(newTextElement(font), placement);
        return;
      case 'splits':
        addElement(newSplitsElement(font), placement);
        return;
      case 'startList':
        addElement(newStartListElement(font, t('editor.sample.recordBadge')), placement);
        return;
      case 'heading':
        addElement(newHeadingElement(font), placement);
        return;
      case 'laneRow':
        addElement(newLaneRowElement(font), placement);
        return;
    }
  }

  /** Adds an image of an asset in the shape of the asset and selects it. */
  function addImage(asset: AssetResponse, placement?: ElementPlacement): void {
    addElement(
      newImageElement(
        asset.name,
        asset.width / Math.max(asset.height, 1),
        layout.frame.width / layout.frame.height,
      ),
      placement,
    );
  }

  /**
   * Removes the selected lanes and elements and every group they leave empty,
   * and numbers the remaining lanes without gaps. The hidden ones are shown again, since their IDs may be gone.
   */
  function removeSelected(): void {
    const remove = new Set(selection.selected.value);
    if (!loaded.value || remove.size === 0) return;
    const removedLanes = layout.lanes.filter((lane) => remove.has(lane.id)).length;
    if (!canRemoveElement(LAYOUT_KINDS.lane, lanes.value.length - removedLanes + 1)) return;

    // Removing in place keeps the raw lanes in the state, which the history clones
    for (let index = layout.lanes.length - 1; index >= 0; index--) {
      if (remove.has(layout.lanes[index]!.id)) layout.lanes.splice(index, 1);
    }
    renumber(layoutLanes(layout.lanes), LANE_SEQUENCE);
    removeElements(layout.elements, remove, layoutChildren);
    if (enteredGroup.value !== null && !locate(enteredGroup.value)) enteredGroup.value = null;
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

  /** Gives a lane or an element a name, which an empty one removes again. */
  function rename(id: string, name: string): void {
    const target = laneById(id) ?? locate(id)?.element;
    if (!target) return;
    target.name = name.trim();
    history.commit();
  }

  /** Selects every lane, or every element of the level of the selection of the kind of the selected ones. */
  function selectAllOfKind(): void {
    const kind = selectedKind.value ?? 'lane';
    if (kind === 'lane') {
      selection.set(lanes.value.map((lane) => lane.id));
      return;
    }
    selection.set(
      levelElements.value.filter((element) => element.kind === kind).map((element) => element.id),
    );
  }

  /** Keeps the data of the single selected lane or element for pasting into others of its kind. */
  function copyProperties(): void {
    if (!canCopyProperties.value) return;
    const source = activeLane.value ?? selectedElement.value;
    if (source) copiedProperties.value = structuredClone(toRaw(source));
  }

  /**
   * Gives the selected lanes or elements of the kind of the copied one its data and its visibility,
   * while their number, their place, and their place in the stack stay.
   */
  function pasteProperties(): void {
    const source = copiedProperties.value;
    if (!source || !canPasteProperties.value) return;

    if ('lane' in source) {
      for (const lane of selectedLanes.value) {
        lane.lane = {
          ...structuredClone(source.lane),
          number: lane.lane.number,
        };
        lane.visibility = structuredClone(source.visibility);
      }
    } else {
      for (const target of selectedElements.value) {
        target.visibility = structuredClone(source.visibility);
        if (source.text) target.text = structuredClone(source.text);
        if (source.image) target.image = structuredClone(source.image);
        if (source.splits) target.splits = structuredClone(source.splits);
        if (source.startList) target.startList = structuredClone(source.startList);
        if (source.heading) target.heading = structuredClone(source.heading);
        if (source.laneRow) target.laneRow = structuredClone(source.laneRow);
      }
    }
    history.commit();
  }

  /**
   * Turns the single selected, unlocked lane around its center by an angle relative to its current one,
   * or the single element that turns to an angle in degrees, from -180 to 180.
   */
  function rotateSelection(degrees: number): void {
    const [lane] = movableLanes.value;
    if (
      loaded.value &&
      movableLanes.value.length === 1 &&
      movableElements.value.length === 0 &&
      lane
    ) {
      if (degrees === 0) return;
      rotateLane(lane, structuredClone(toRaw(lane)), laneCenter(lane), degrees, frameOf(layout));
      history.commit();
      return;
    }
    const element = turnableElement.value;
    if (!element) return;
    element.rotationDeg = clamp(degrees, -180, 180);
    history.commit();
  }

  /** Locks every selected lane and element while one of them is unlocked, and unlocks them otherwise. */
  function toggleLock(): void {
    const selected = [...selectedLanes.value, ...selectedElements.value];
    if (selected.length === 0) return;

    const lock = selected.some((target) => !target.locked);
    for (const target of selected) {
      target.locked = lock;
    }
    history.commit();
  }

  /** Locks or unlocks a single lane or element. */
  function setLocked(id: string, locked: boolean): void {
    const target = laneById(id) ?? locate(id)?.element;
    if (!target || target.locked === locked) return;
    target.locked = locked;
    history.commit();
  }

  /** Moves the selected elements within their list up or down the stack, or to its top or bottom. */
  function restack(step: StackStep): void {
    const ids = new Set(selection.selected.value);
    const lists = new Set(
      [...ids].map((id) => locate(id)?.siblings).filter((list) => list !== undefined),
    );
    if (lists.size === 0) return;
    for (const list of lists) {
      restackElements(list, ids, step);
    }
    history.commit();
  }

  /**
   * Moves an element of a layer list to the place of another one of the same list,
   * before it in stacking order or after it.
   */
  function moveLayer(id: string, targetId: string, after: boolean): void {
    const moved = locate(id);
    const target = locate(targetId);
    if (!moved || moved.siblings !== target?.siblings) return;

    const siblings = moved.siblings;
    const [element] = siblings.splice(moved.index, 1);
    const targetIndex = siblings.findIndex((candidate) => candidate.id === targetId);
    siblings.splice(after ? targetIndex + 1 : targetIndex, 0, element!);
    history.commit();
  }

  /** Puts the selected elements of one list into a new group and selects it. */
  function groupSelection(): void {
    const ids = new Set(selectedElements.value.map((element) => element.id));
    if (ids.size < 2) return;

    // The children come from the reactive state, and the history can only clone a group of raw elements
    const created = groupElements(layout.elements, ids, layoutChildren, (children) =>
      newGroupElement(children.map((child) => toRaw(child))),
    );
    if (!created) return;
    selection.selectOnly(created.id);
    history.commit();
  }

  /** Replaces the selected groups by their children and selects these. */
  function ungroupSelection(): void {
    const groups = selectedElements.value.filter((element) => element.group);
    if (groups.length === 0) return;

    const children = groups.flatMap((element) => {
      const found = locate(element.id);
      if (!found) return [];
      const added = (element.group?.children.length ?? 0) - 1;
      if (!hasRoom(found.siblings, added)) return [];
      return ungroupElement(found.siblings, element.id, layoutChildren);
    });
    if (children.length === 0) return;
    selection.set(children.map((child) => child.id));
    history.commit();
  }

  /**
   * Selects what a press on an element of the canvas reaches: the element in the entered group,
   * or else the outermost group it is part of. A modifier adds it to the selection or removes it.
   */
  function pressElement(id: string, additive: boolean): string | null {
    const target = canvasTarget(id);
    if (target === null) return null;
    selection.press(target, additive);
    return target;
  }

  /** Enters the group of the element a double click hit and selects the element of it that the click reaches. */
  function enterGroupAt(id: string): void {
    const found = locate(id);
    if (!found) return;

    const path = [...found.ancestors, found.element];
    const enteredIndex = path.findIndex((element) => element.id === enteredGroup.value);
    const group = path[enteredIndex + 1];
    const next = path[enteredIndex + 2];
    if (!group?.group || !next) return;
    enteredGroup.value = group.id;
    selection.selectOnly(next.id);
  }

  /** Returns the element of the path to id that a press on the canvas reaches. */
  function canvasTarget(id: string): string | null {
    const found = locate(id);
    if (!found) return null;

    const path = [...found.ancestors, found.element];
    const enteredIndex = path.findIndex((element) => element.id === enteredGroup.value);
    // A press outside the entered group leaves it
    if (enteredGroup.value !== null && enteredIndex === -1) enteredGroup.value = null;
    return path[enteredIndex + 1]?.id ?? null;
  }

  /** Selects a lane or an element of the layer list, also one in a group, which the canvas then steps into. */
  function selectLayer(id: string, additive: boolean): void {
    const found = locate(id);
    const parent = found?.ancestors.at(-1)?.id ?? null;
    if (parent !== enteredGroup.value) {
      enteredGroup.value = parent;
      selection.selectOnly(id);
      return;
    }
    if (additive) {
      selection.toggle(id);
      return;
    }
    selection.selectOnly(id);
  }

  /** Leaves the entered group and selects nothing. */
  function clearSelection(): void {
    enteredGroup.value = null;
    selection.clear();
  }

  /**
   * Adds unlocked copies of the selected elements above their originals and selects the copies,
   * so a drag can move them away. It records no history entry, the drag does.
   */
  function duplicateInPlace(): void {
    const lists = new Set(
      selectedElements.value
        .map((element) => locate(element.id)?.siblings)
        .filter((list) => list !== undefined),
    );
    for (const list of lists) {
      const added = selectedElements.value.filter((element) => list.includes(element)).length;
      if (!hasRoom(list, added)) return;
    }
    const copies = selectedElements.value.map((element) => {
      const copy = copyElement(toRaw(element), layoutChildren);
      const siblings = locate(element.id)?.siblings;
      siblings?.splice(siblings.indexOf(element) + 1, 0, copy);
      return copy;
    });
    selection.set(copies.map((copy) => copy.id));
  }

  /**
   * Moves and scales the selected, unlocked lanes or elements together into new bounds in pixels,
   * so they keep their places relative to each other. Every corner and box stays inside the image.
   */
  function transformSelection(target: Bounds): void {
    if (!loaded.value) return;

    if (movableElements.value.length === 0) {
      const from = unionBounds(movableLanes.value.map(laneBounds));
      if (!from) return;
      const frame = frameOf(layout);
      for (const lane of movableLanes.value) {
        for (const corner of CORNERS) {
          const moved = mapPointBetween(lane[corner], from, target);
          lane[corner].x = clampCoordinate(moved.x, frame.width);
          lane[corner].y = clampCoordinate(moved.y, frame.height);
        }
      }
      history.commit();
      return;
    }

    const from = movableBounds.value;
    if (!from) return;
    for (const element of movableElements.value) {
      fitElement(element, layoutChildren, from, target, content.value, MIN_SIZE_FRACTION);
      for (const box of boxElements(element, layoutChildren)) {
        roundBox(box, content.value, MIN_SIZE_FRACTION);
      }
    }
    history.commit();
  }

  /**
   * Moves every selected, unlocked lane and element by whole pixels within the image.
   * A series of nudges becomes one history entry once it rests.
   */
  function nudge(dx: number, dy: number): void {
    if (!loaded.value) return;
    const items = movableItems();
    moveItems(
      items,
      items.map(() => ({
        x: dx,
        y: dy,
      })),
    );
  }

  /** Lines up the selected, unlocked lanes and elements at an edge or a center line of their bounds, or one with the image. */
  function alignSelection(edge: AlignEdge): void {
    const items = movableItems();
    if (!loaded.value || items.length === 0) return;

    const bounds = items.map((item) => item.bounds);
    moveItems(items, alignOffsets(bounds, edge, alignReference(bounds, content.value)));
    history.commit();
  }

  /** Spaces the selected, unlocked lanes and elements evenly along an axis. */
  function distributeSelection(axis: DistributeAxis): void {
    const items = movableItems();
    if (!loaded.value) return;

    moveItems(
      items,
      distributeOffsets(
        items.map((item) => item.bounds),
        axis,
      ),
    );
    history.commit();
  }

  /** Returns the bounds of every selected, unlocked lane and element, with the way it moves by a distance in pixels. */
  function movableItems(): { bounds: Bounds; move: (offset: Point) => void }[] {
    const frame = frameOf(layout);
    const image = sizeBounds(content.value);
    return [
      ...movableLanes.value.map((lane) => ({
        bounds: laneBounds(lane),
        // Every corner stays inside the image, see translateLane
        move: (offset: Point) =>
          translateLane(lane, structuredClone(toRaw(lane)), offset.x, offset.y, frame),
      })),
      ...movableElements.value.map((element) => ({
        bounds: elementBounds(element, layoutChildren, content.value),
        move: (offset: Point) => {
          const boxes = boxesBounds([element], layoutChildren, content.value);
          if (!boxes) return;
          const kept = clampOffset(boxes, image, offset);
          moveElement(element, layoutChildren, kept.x, kept.y, content.value);
          for (const box of boxElements(element, layoutChildren)) {
            roundBox(box, content.value, MIN_SIZE_FRACTION);
          }
        },
      })),
    ];
  }

  /** Keeps the selected elements for pasting. */
  function copyElements(): void {
    clipboard.value = selectedElements.value.map((element) => structuredClone(toRaw(element)));
  }

  /**
   * Adds the copied elements to the layout, shifted a little, and selects them.
   * Pasting again shifts the next copies further.
   */
  function pasteElements(): void {
    if (clipboard.value.length === 0) return;
    clipboard.value = addCopies(clipboard.value).map((copy) => structuredClone(toRaw(copy)));
  }

  /** Adds shifted copies of the selected elements to the layout and selects them. */
  function duplicateElements(): void {
    addCopies(selectedElements.value);
  }

  /**
   * Adds unlocked copies of elements on top of the layout, shifted by PASTE_OFFSET_PX and kept on the image,
   * selects them, and returns them.
   */
  function addCopies(elements: LayoutElementRequest[]): LayoutElementRequest[] {
    if (!loaded.value || elements.length === 0 || !hasRoom(layout.elements, elements.length)) {
      return [];
    }

    const image = sizeBounds(content.value);
    const copies = elements.map((element) => {
      const copy = copyElement(toRaw(element), layoutChildren);
      const bounds = boxesBounds([copy], layoutChildren, content.value);
      if (bounds) {
        const offset = clampOffset(bounds, image, {
          x: PASTE_OFFSET_PX,
          y: PASTE_OFFSET_PX,
        });
        moveElement(copy, layoutChildren, offset.x, offset.y, content.value);
      }
      layout.elements.push(copy);
      return copy;
    });

    enteredGroup.value = null;
    selection.set(copies.map((copy) => copy.id));
    history.commit();
    return copies;
  }

  /** Reports whether a list of elements takes added further ones, or tells why it does not. */
  function hasRoom(list: LayoutElementRequest[], added: number): boolean {
    if (list.length + added <= LAYOUT_LIMITS.elements) return true;

    toast.add({
      title: t('pages.editor.elementLimit', {
        max: LAYOUT_LIMITS.elements,
      }),
      icon: 'i-lucide-circle-alert',
      color: 'warning',
    });
    return false;
  }

  /**
   * Changes the reference resolution with the lanes keeping their place in the image, ignoring sizes the backend rejects.
   * The elements are fractions of the image and keep their place anyway.
   */
  function setFrameSize(width: number, height: number): void {
    if (!loaded.value || !isDimension(width) || !isDimension(height)) return;
    if (width === layout.frame.width && height === layout.frame.height) return;

    scaleElements(layout.lanes, frameOf(layout), {
      width,
      height,
    });
    layout.frame.width = width;
    layout.frame.height = height;
    history.commit();
  }

  /** Shows an image behind the layout, or removes it with null, see useBackgroundImage. */
  async function setBackgroundImage(image: Blob | null): Promise<void> {
    await backgroundImage.set(image, savedName.value);
  }

  /** Returns the lane with the given ID. */
  function laneById(id: string): PixelElement | undefined {
    return layout.lanes.find((lane) => lane.id === id);
  }

  // The elements of the level of the selection as boxes in pixels, which the canvas moves and resizes
  const boxModel: BoxDragModel<LayoutElementRequest> = {
    childrenOf: layoutChildren,
    content: () => content.value,
    minSizeFraction: MIN_SIZE_FRACTION,
    snapElements: () => levelElements.value.filter((element) => !isHidden(element.id)),
    movable: () => movableElements.value,
    press: pressElement,
    isSelected: (id) => selection.has(id),
    selectOnly: (id) => selection.selectOnly(id),
    duplicate: duplicateInPlace,
    lockedRatio: () => (editor.ratioLock.locked.value ? editor.ratioLock.ratio.value : null),
    rotatable: isRotatable,
    dragging: editor.dragging,
    commit: () => history.commit(),
  };

  return {
    boxModel,
    content,
    layout,
    editor,
    files,
    sample,
    placeholders,
    sampleText,
    swatches,
    layouts,
    layoutNames,
    savedName,
    loaded,
    openCount,
    dirtyForm,
    isDirty,
    isDraft,
    laneGap,
    lanes,
    enteredGroup,
    levelElements,
    selectedLanes,
    selectedElements,
    selectedKind,
    selectedElement,
    activeLane,
    movableLanes,
    movableElements,
    movableCount,
    selectionBounds,
    movableBounds,
    movableRotation,
    selectedLaneData,
    selectedTexts,
    selectedImages,
    selectedSplits,
    selectedStartLists,
    selectedHeadings,
    selectedLaneRows,
    selectedStyles,
    selectedVisibility,
    canAddLane,
    canRemoveLanes,
    canCopyProperties,
    canPasteProperties,
    copiedProperties,
    documentSetupOpen,
    newLayoutOpen,
    saving,
    deleting,
    confirmDiscard,
    loadLayouts,
    selectLayout,
    newLayout,
    addLayout,
    importLayout,
    downloadLayout,
    saveLayout,
    resetLayout,
    deleteLayout,
    defaultFont,
    locate,
    isLocked,
    isHidden,
    align,
    setLaneGap,
    addLane,
    canAdd,
    addKind,
    addImage,
    removeSelected,
    changeLaneNumber,
    reverseNumbers,
    rename,
    selectAllOfKind,
    copyProperties,
    pasteProperties,
    rotateSelection,
    toggleLock,
    setLocked,
    restack,
    moveLayer,
    groupSelection,
    ungroupSelection,
    pressElement,
    enterGroupAt,
    selectLayer,
    clearSelection,
    duplicateInPlace,
    transformSelection,
    nudge,
    alignSelection,
    distributeSelection,
    copyElements,
    pasteElements,
    duplicateElements,
    setFrameSize,
    setBackgroundImage,
  };
}

/** Returns the bounds of a new lane in whole pixels within the frame, see addLane. */
function laneBoundsFor(placement: ElementPlacement | undefined, frame: FrameSize): Bounds {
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

/** Moves each item by its own distance in pixels. */
function moveItems(items: { move: (offset: Point) => void }[], offsets: Point[]): void {
  items.forEach((item, index) => {
    item.move(offsets[index]!);
  });
}

/** Reports whether a kept draft holds lanes and elements, the shape the editor works on. */
function isLayoutDraft(draft: unknown): boolean {
  return (
    typeof draft === 'object' &&
    draft !== null &&
    'lanes' in draft &&
    'elements' in draft &&
    Array.isArray(draft.lanes) &&
    Array.isArray(draft.elements)
  );
}

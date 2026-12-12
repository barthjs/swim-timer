import { ref } from 'vue';

import { useBackgroundImage } from '@/composables/editor/useBackgroundImage';
import { useEditorGuides } from '@/composables/editor/useEditorGuides';
import { useEditorSelection } from '@/composables/editor/useEditorSelection';
import { useEditorVisibility } from '@/composables/editor/useEditorVisibility';
import { useHistory } from '@/composables/editor/useHistory';
import { useRatioLock } from '@/composables/editor/useRatioLock';
import { backgroundImageStore } from '@/lib/layout/backgroundImages';
import { frameOf, type EditorLayout } from '@/lib/layout/layout';

/**
 * Holds the editing state of the layout canvas apart from the saved layout,
 * with the selection by the keys of the elements in the order Tab steps through them.
 */
export function useLayoutEditor(
  layout: EditorLayout,
  elementKeys: () => readonly string[],
  savedName: () => string | null,
) {
  const selection = useEditorSelection(elementKeys);

  // The elements hidden for a while
  const visibility = useEditorVisibility<string>();

  // Whether elements are dragged, which holds back the automatic history checkpoint until the drag ends
  const dragging = ref(false);

  const history = useHistory(layout, {
    paused: () => dragging.value,
  });

  // The image behind the layout to trace the lanes on
  const backgroundImage = useBackgroundImage({
    store: backgroundImageStore,
    keyPrefix: 'layout',
    storageKey: 'editor',
    content: () => frameOf(layout),
  });

  // The lines dragged out of the rulers, which the browser keeps per saved layout
  const guides = useEditorGuides({
    storageKey: 'editor',
    document: savedName,
  });

  // The ratio lock of the selected element is an editing aid and not saved
  const ratioLock = useRatioLock();

  return {
    selection,
    visibility,
    dragging,
    history,
    backgroundImage,
    guides,
    ratioLock,
  };
}

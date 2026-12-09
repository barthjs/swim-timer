import { ref } from 'vue';

import { useBackgroundImage } from '@/composables/editor/useBackgroundImage';
import { useEditorGuides } from '@/composables/editor/useEditorGuides';
import { useEditorSelection } from '@/composables/editor/useEditorSelection';
import { useEditorVisibility } from '@/composables/editor/useEditorVisibility';
import { useHistory } from '@/composables/editor/useHistory';
import { backgroundImageStore } from '@/lib/layout/backgroundImages';
import { frameOf, type EditorLayout } from '@/lib/layout/lanes';

/**
 * Holds the editing state of the layout canvas apart from the saved layout,
 * with the selection by lane keys in the order of their numbers.
 */
export function useLayoutEditor(
  layout: EditorLayout,
  laneKeys: () => readonly string[],
  savedName: () => string | null,
) {
  const selection = useEditorSelection(laneKeys);

  // The lanes hidden for a while, such as to reach one that another covers
  const visibility = useEditorVisibility<string>();

  // Whether lanes are dragged, which holds back the automatic history checkpoint until the drag ends
  const dragging = ref(false);

  const history = useHistory(layout, {
    paused: () => dragging.value,
  });

  // The image behind the lanes, such as a snapshot of the camera, to trace the lanes on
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

  return {
    selection,
    visibility,
    dragging,
    history,
    backgroundImage,
    guides,
  };
}

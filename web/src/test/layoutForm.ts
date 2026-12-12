import { vi } from 'vitest';
import { faker } from '@faker-js/faker';

import { withSetup } from '@/test/withSetup';
import type { FormErrorTarget } from '@/composables/form/useFormValidation';
import type { LayoutForm } from '@/composables/layout/useLayoutForm';
import { provideLayoutForm } from '@/composables/layout/useLayoutForm';
import { newLaneElement } from '@/lib/layout/lanes';
import {
  DEFAULT_BACKGROUND,
  DEFAULT_FRAME_HEIGHT,
  DEFAULT_FRAME_WIDTH,
  DEFAULT_PALETTE,
  defaultFormat,
  defaultStyle,
  type EditorLayout,
} from '@/lib/layout/layout';

export { layoutFormMocks, resetLayoutFormMocks } from '@/test/layoutFormMocks';

/** The name of testLayout, of three words, so no name of a single word a test chooses matches it. */
export const TEST_LAYOUT_NAME = faker.lorem.words(3);

/**
 * Returns a layout of the given number of lanes and no other element in the 1920 x 1080 reference resolution,
 * see mountLayoutForm. Lane n has the ID and the number n and spans x 480 to 1440 and y 100 + 60n to 150 + 60n.
 */
export function testLayout(laneCount: number): EditorLayout {
  return {
    name: TEST_LAYOUT_NAME,
    description: null,
    frame: {
      width: DEFAULT_FRAME_WIDTH,
      height: DEFAULT_FRAME_HEIGHT,
    },
    background: {
      ...DEFAULT_BACKGROUND,
    },
    palette: {
      ...DEFAULT_PALETTE,
    },
    format: defaultFormat('en'),
    lanes: Array.from({ length: laneCount }, (_, index) => {
      const number = index + 1;
      return {
        ...newLaneElement(
          number,
          {
            minX: 480,
            minY: 100 + 60 * number,
            maxX: 1440,
            maxY: 150 + 60 * number,
          },
          defaultStyle(''),
          faker.lorem.word(),
        ),
        id: String(number),
      };
    }),
    elements: [],
  };
}

/**
 * Creates a layout form inside a mounted component, optionally with an opened testLayout
 * of the given number of lanes, and runs extra composables in the same component.
 */
export function mountLayoutForm<T>(
  setup: (layoutForm: LayoutForm) => T,
  laneCount = 0,
): { layoutForm: LayoutForm; result: T; unmount: () => void } {
  const form = {
    setErrors: vi.fn<FormErrorTarget['setErrors']>(),
    clear: vi.fn<() => void>(),
  };
  let layoutForm: LayoutForm | undefined;

  const { result, unmount } = withSetup(() => {
    layoutForm = provideLayoutForm(form);
    if (laneCount > 0) {
      Object.assign(layoutForm.layout, testLayout(laneCount));
      layoutForm.loaded.value = true;
      layoutForm.savedName.value = TEST_LAYOUT_NAME;
      layoutForm.dirtyForm.capture();
      layoutForm.editor.history.reset();
    }
    return setup(layoutForm);
  });

  return {
    layoutForm: layoutForm!,
    result,
    unmount,
  };
}

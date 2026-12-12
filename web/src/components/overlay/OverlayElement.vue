<script setup lang="ts">
import { computed } from 'vue';

import type { FontResponse } from '@/api/types/font';
import type {
  LayoutElementRequest,
  LayoutFormatRequest,
  LayoutPaletteRequest,
} from '@/api/types/layout';
import ElementContent from '@/components/overlay/ElementContent.vue';
import type { FontFaces } from '@/composables/editor/useFontFaces';
import { elementLane, isShown, usesLane, type OverlayData } from '@/lib/overlay/data';

// One element of a layout in the overlay, placed in pixels of the window, turned around its center,
// and shown with its animation in the states its visibility names. A group shows its children
// while it is shown itself, each by its own visibility.
const props = defineProps<{
  element: LayoutElementRequest;
  // The size of the window in pixels
  width: number;
  height: number;
  // The pixels of the window per pixel of the reference resolution
  scale: number;
  data: OverlayData;
  palette: LayoutPaletteRequest;
  format: LayoutFormatRequest;
  faces: FontFaces;
  fonts: readonly FontResponse[];
}>();

const visibility = computed(() => props.element.visibility);

// A text with a placeholder of a lane only appears with its lane
const shown = computed(() => {
  const text = props.element.text;
  const lane =
    text && usesLane(text.template)
      ? elementLane(props.data, visibility.value.show, text.lane)
      : undefined;
  return isShown(visibility.value.show, props.data, lane);
});

// Every announced record plays the animation again, so one record follows the other visibly
const key = computed(() =>
  visibility.value.show.startsWith('record') ? props.data.record?.key : '',
);

const boxStyle = computed(() => ({
  left: `${props.element.x * props.width}px`,
  top: `${props.element.y * props.height}px`,
  width: `${props.element.w * props.width}px`,
  height: `${props.element.h * props.height}px`,
}));

// The rotation sits on an inner element, since the transform of an animation on the box would replace it
const turnStyle = computed(() =>
  props.element.rotationDeg
    ? {
        transform: `rotate(${props.element.rotationDeg}deg)`,
      }
    : undefined,
);
</script>

<template>
  <Transition :name="`overlay-${visibility.animation}`" mode="out-in">
    <div v-if="shown && element.group" :key="key" class="group">
      <OverlayElement
        v-for="child in element.group.children"
        :key="child.id"
        :element="child"
        :width="width"
        :height="height"
        :scale="scale"
        :data="data"
        :palette="palette"
        :format="format"
        :faces="faces"
        :fonts="fonts"
      />
    </div>
    <div v-else-if="shown" :key="key" class="box" :style="boxStyle">
      <div class="turn" :style="turnStyle">
        <ElementContent
          :element="element"
          :width="element.w * width"
          :height="element.h * height"
          :scale="scale"
          :data="data"
          :palette="palette"
          :format="format"
          :faces="faces"
          :fonts="fonts"
          :preview="false"
        />
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.group {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
}

.box {
  position: absolute;
}

.turn {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
}
</style>

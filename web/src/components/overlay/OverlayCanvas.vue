<script setup lang="ts">
import { computed, watchEffect } from 'vue';

import type { FontResponse } from '@/api/types/font';
import type { LayoutDetailResponse } from '@/api/types/layout';
import LaneContent from '@/components/overlay/LaneContent.vue';
import OverlayElement from '@/components/overlay/OverlayElement.vue';
import type { FontFaces } from '@/composables/editor/useFontFaces';
import { heatLaneNumber, laneStyle, liveFirstLane, toPixelElement } from '@/lib/layout/lanes';
import { colorVariables, resolveColor, widgetColors, withOpacity } from '@/lib/overlay/colors';
import { isShown, type OverlayData } from '@/lib/overlay/data';

// A layout as the overlay shows it over the whole window: its background,
// the lanes of the heat in perspective below, and the elements above them in stacking order.
const props = defineProps<{
  layout: LayoutDetailResponse;
  // The size of the window in pixels
  width: number;
  height: number;
  data: OverlayData;
  faces: FontFaces;
  fonts: readonly FontResponse[];
}>();

const scale = computed(() => props.width / Math.max(props.layout.frame.width, 1));

const background = computed(() => {
  const { enabled, color, opacity } = props.layout.background;
  return enabled ? withOpacity(resolveColor(color, props.layout.palette), opacity) : 'transparent';
});

watchEffect(() => {
  for (const element of props.layout.lanes) {
    if (element.lane.style.font) void props.faces.ensureFont(element.lane.style.font);
  }
});

// Maps each lane drawn in the editor to its lane of the heat, see heatLaneNumber
const lanes = computed(() => {
  const heat = props.data.heat;
  const firstLane = liveFirstLane(heat);
  return props.layout.lanes.map((element) => {
    const lane = heat?.lanes[String(heatLaneNumber(element.lane.number, firstLane))] ?? null;
    const font = element.lane.style.font;
    return {
      element,
      lane,
      shown: isShown(element.visibility.show, props.data, lane),
      family: font ? props.faces.familyOf(font) : '',
      style: {
        ...laneStyle(
          toPixelElement(element, {
            width: props.width,
            height: props.height,
          }),
        ),
        ...colorVariables(widgetColors(element.lane.style.colors, props.layout.palette)),
      },
    };
  });
});
</script>

<template>
  <div class="layout" :style="{ background }">
    <div v-for="item in lanes" :key="item.element.id" :style="item.style">
      <Transition :name="`overlay-${item.element.visibility.animation}`">
        <LaneContent
          v-if="item.shown && item.lane"
          :lane="item.lane"
          :config="item.element.lane"
          :format="layout.format"
          :family="item.family"
        />
      </Transition>
    </div>

    <OverlayElement
      v-for="element in layout.elements"
      :key="element.id"
      :element="element"
      :width="width"
      :height="height"
      :scale="scale"
      :data="data"
      :palette="layout.palette"
      :format="layout.format"
      :faces="faces"
      :fonts="fonts"
    />
  </div>
</template>

<style scoped>
/* The layout covers the whole window, whose size the parent passes in. */
.layout {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
}
</style>

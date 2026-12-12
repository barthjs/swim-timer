<script setup lang="ts">
import { computed, watchEffect } from 'vue';

import LaneContent from '@/components/overlay/LaneContent.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';
import { heatLaneNumber, laneStyle } from '@/lib/layout/lanes';
import { colorVariables, widgetColors } from '@/lib/overlay/colors';

// Shows every lane as the overlay draws it with the sample heat, so the result can be judged while editing.
// Each lane shows the lane of the heat the overlay maps to it.
const props = defineProps<{
  firstLane: number;
}>();

const { layout, lanes, files, sample } = useLayoutForm();

watchEffect(() => {
  for (const element of lanes.value) {
    if (element.lane.style.font) void files.ensureFont(element.lane.style.font);
  }
});

const items = computed(() =>
  lanes.value.flatMap((element) => {
    // The sample heat numbers its lanes from 1, whatever the pool numbering
    const lane = sample.value.heat?.lanes[String(element.lane.number)];
    if (!lane) return [];
    const font = element.lane.style.font;
    return [
      {
        element,
        lane: {
          ...lane,
          number: heatLaneNumber(element.lane.number, props.firstLane),
        },
        family: font ? files.familyOf(font) : '',
        style: {
          ...laneStyle(element),
          ...colorVariables(widgetColors(element.lane.style.colors, layout.palette)),
        },
      },
    ];
  }),
);
</script>

<template>
  <div class="pointer-events-none absolute inset-0 overflow-hidden">
    <div v-for="item in items" :key="item.element.id" :style="item.style">
      <LaneContent
        :lane="item.lane"
        :config="item.element.lane"
        :format="layout.format"
        :family="item.family"
      />
    </div>
  </div>
</template>

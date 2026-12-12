<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue';

import { assetRepository } from '@/api/repositories/asset';
import type { FontResponse } from '@/api/types/font';
import type {
  LayoutElementRequest,
  LayoutFormatRequest,
  LayoutPaletteRequest,
} from '@/api/types/layout';
import EditorTextView from '@/components/editor/EditorTextView.vue';
import HeadingContent from '@/components/overlay/HeadingContent.vue';
import LaneRowContent from '@/components/overlay/LaneRowContent.vue';
import SplitsContent from '@/components/overlay/SplitsContent.vue';
import StartListContent from '@/components/overlay/StartListContent.vue';
import type { FontFaces } from '@/composables/editor/useFontFaces';
import type { EditorText } from '@/lib/editor/texts';
import { colorVariables, resolveColor, widgetColors } from '@/lib/overlay/colors';
import { elementLane, fillTemplate, usesLane, type OverlayData } from '@/lib/overlay/data';
import { applyCase } from '@/lib/overlay/format';

// The content of an element that is no group, drawn into its box of the given size,
// the same in the editor and in the overlay. Its position and its rotation are up to the parent.
const props = defineProps<{
  element: LayoutElementRequest;
  // The size of the box in pixels
  width: number;
  height: number;
  // The pixels per pixel of the reference resolution
  scale: number;
  data: OverlayData;
  palette: LayoutPaletteRequest;
  format: LayoutFormatRequest;
  faces: FontFaces;
  fonts: readonly FontResponse[];
  // Shows the data at once and keeps it, as the editor does
  preview: boolean;
}>();

// The pixels of the reference resolution per millimeter, at 96 of them per inch like CSS
const FRAME_PX_PER_MM = 96 / 25.4;

// The font of the text or of the widget, empty for the default font of the browser
const font = computed(
  () =>
    props.element.text?.font ??
    props.element.splits?.style.font ??
    props.element.startList?.style.font ??
    props.element.heading?.style.font ??
    props.element.laneRow?.style.font ??
    '',
);

watchEffect(() => {
  if (font.value) void props.faces.ensureFont(font.value);
});

const family = computed(() => (font.value ? props.faces.familyOf(font.value) : ''));
const fontInfo = computed(() => props.fonts.find((candidate) => candidate.name === font.value));

// The text with its colors taken from the palette, as the view of a text draws it
const resolvedText = computed<EditorText | null>(() => {
  const text = props.element.text;
  if (!text) return null;
  return {
    ...text,
    color: resolveColor(text.color, props.palette),
    background: {
      ...text.background,
      color: resolveColor(text.background.color, props.palette),
    },
  };
});

const content = computed(() => {
  const text = props.element.text;
  if (!text) return '';
  const lane = usesLane(text.template)
    ? elementLane(props.data, props.element.visibility.show, text.lane)
    : null;
  return applyCase(fillTemplate(text.template, props.data, lane, props.format), text.textCase);
});

// The lane a lane row shows, see elementLane
const rowLane = computed(() =>
  props.element.laneRow
    ? elementLane(props.data, props.element.visibility.show, props.element.laneRow.lane)
    : null,
);

const style = computed(
  () =>
    props.element.splits?.style ??
    props.element.startList?.style ??
    props.element.heading?.style ??
    props.element.laneRow?.style,
);
const variables = computed(() =>
  style.value ? colorVariables(widgetColors(style.value.colors, props.palette)) : undefined,
);

// Whether the file of an image could not load, which then shows nothing
const imageFailed = ref(false);
watch(
  () => props.element.image?.asset,
  () => {
    imageFailed.value = false;
  },
);
</script>

<template>
  <div class="element" :class="{ shadowed: element.splits || element.laneRow }" :style="variables">
    <EditorTextView
      v-if="resolvedText"
      :text="resolvedText"
      :content="content"
      :width="width"
      :height="height"
      :px-per-mm="scale * FRAME_PX_PER_MM"
      :family="family"
      :measure="font ? faces.measureOf(font) : null"
      :ascent="fontInfo?.ascent"
      :descent="fontInfo?.descent"
      :background-radius="(element.text?.cornerRadius ?? 0) * scale"
      tabular-figures
    />

    <img
      v-else-if="element.image && !imageFailed"
      :src="assetRepository.fileUrl(element.image.asset)"
      alt=""
      class="image"
      :class="element.image.fit"
      :style="{ opacity: element.image.opacity }"
      @error="imageFailed = true"
    />

    <SplitsContent
      v-else-if="element.splits"
      :config="element.splits"
      :heat="data.heat"
      :format="format"
      :family="family"
      :height="height"
      :preview="preview"
    />

    <StartListContent
      v-else-if="element.startList"
      :config="element.startList"
      :heat="data.heat"
      :format="format"
      :family="family"
      :height="height"
    />

    <HeadingContent
      v-else-if="element.heading"
      :config="element.heading"
      :heat="data.heat"
      :family="family"
      :height="height"
    />

    <LaneRowContent
      v-else-if="element.laneRow"
      :config="element.laneRow"
      :lane="rowLane"
      :format="format"
      :family="family"
      :height="height"
    />
  </div>
</template>

<style scoped>
.element {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

/* The rows of the splits and the name of a lane row cast their shadow below the box */
.element.shadowed {
  overflow: visible;
}

.image {
  display: block;
  width: 100%;
  height: 100%;
}

.image.contain {
  object-fit: contain;
}

.image.cover {
  object-fit: cover;
}
</style>

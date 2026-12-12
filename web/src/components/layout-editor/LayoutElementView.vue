<script setup lang="ts">
import { computed } from 'vue';

import type { LayoutElementRequest } from '@/api/types/layout';
import ElementContent from '@/components/overlay/ElementContent.vue';
import { useLayoutForm } from '@/composables/layout/useLayoutForm';

// One element on the canvas in pixels of the reference resolution, turned around its center,
// with the content the overlay shows for the sample heat, and the children of a group in their stacking order.
// Presses go to the canvas with the ID of the element that was hit, which decides what they select.
const props = defineProps<{
  element: LayoutElementRequest;
  // Shows the element as the overlay does, without its outline
  preview: boolean;
  // Takes presses, which only the view mode turns off
  interactive: boolean;
}>();

const emit = defineEmits<{
  down: [event: PointerEvent, id: string];
  dblclick: [id: string];
  context: [id: string];
}>();

const { layout, editor, files, sample, isHidden, isLocked } = useLayoutForm();
const { selection } = editor;

const width = computed(() => props.element.w * layout.frame.width);
const height = computed(() => props.element.h * layout.frame.height);

const boxStyle = computed(() => ({
  left: `${props.element.x * layout.frame.width}px`,
  top: `${props.element.y * layout.frame.height}px`,
  width: `${width.value}px`,
  height: `${height.value}px`,
  transform: props.element.rotationDeg ? `rotate(${props.element.rotationDeg}deg)` : undefined,
}));

const locked = computed(() => isLocked(props.element.id));

// The outline keeps one screen pixel at every zoom, see --editor-px of the canvas
const OUTLINE_STYLE = {
  borderWidth: 'var(--editor-px)',
};
</script>

<template>
  <template v-if="!isHidden(element.id)">
    <template v-if="element.group">
      <LayoutElementView
        v-for="child in element.group.children"
        :key="child.id"
        :element="child"
        :preview="preview"
        :interactive="interactive"
        @down="(event, id) => emit('down', event, id)"
        @dblclick="(id) => emit('dblclick', id)"
        @context="(id) => emit('context', id)"
      />
    </template>

    <!-- touch-none keeps a finger on an element from scrolling the page instead of dragging. -->
    <div
      v-else
      class="absolute touch-none select-none"
      :class="[
        !interactive
          ? 'pointer-events-none'
          : locked
            ? 'cursor-not-allowed'
            : 'cursor-grab active:cursor-grabbing',
      ]"
      :style="boxStyle"
      @pointerdown.left="emit('down', $event, element.id)"
      @dblclick="emit('dblclick', element.id)"
      @contextmenu="emit('context', element.id)"
    >
      <ElementContent
        :element="element"
        :width="width"
        :height="height"
        :scale="1"
        :data="sample"
        :palette="layout.palette"
        :format="layout.format"
        :faces="files"
        :fonts="files.fonts.value"
        preview
      />
      <!-- Elements may be empty or transparent, so a faint outline shows where their box lies. -->
      <div
        v-if="!preview"
        class="pointer-events-none absolute inset-0 border-dashed"
        :class="selection.has(element.id) ? 'border-primary' : 'border-default'"
        :style="OUTLINE_STYLE"
      ></div>
    </div>
  </template>
</template>

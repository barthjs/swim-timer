<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import type { LayoutTextCase } from '@/api/types/layout';
import type { LiveHeat } from '@/api/types/live';
import { useHeatLabel } from '@/composables/live/useHeatLabel';
import { finalPhaseName } from '@/lib/live/heat';
import { applyCase } from '@/lib/overlay/format';

// Names the heat in one line as wide as its content: the event in the accent color, then its name,
// with showPhase the phase of a final, and the heat, each after a divider.
// Its sizes follow the font size of the parent, and its colors the CSS variables of the parent, see colorVariables.
const props = defineProps<{
  heat: Pick<LiveHeat, 'event' | 'name' | 'phase' | 'phaseName' | 'heat' | 'heatCount'>;
  textCase: LayoutTextCase;
  showPhase: boolean;
  // Draws the dividers wider and taller, for a heading set larger than the text around it
  largeDividers?: boolean;
}>();

const { t } = useI18n();
const { heatLabel } = useHeatLabel();

const event = computed(() =>
  applyCase(
    t('overlays.event', {
      number: props.heat.event,
    }),
    props.textCase,
  ),
);

// An event missing from the meet data has no name, which is left out together with its divider
const parts = computed(() =>
  [
    props.heat.name.trim(),
    props.showPhase ? finalPhaseName(props.heat) : '',
    heatLabel(props.heat.heat, props.heat.heatCount),
  ]
    .filter(Boolean)
    .map((part) => applyCase(part, props.textCase)),
);
</script>

<template>
  <div class="heading">
    <span class="event">{{ event }}</span>
    <template v-for="(part, index) in parts" :key="index">
      <span class="divider" :class="{ large: largeDividers }"></span>
      <span class="part">{{ part }}</span>
    </template>
  </div>
</template>

<style scoped>
.heading {
  display: flex;
  align-items: center;
  gap: 0.67em;
  min-width: 0;
  overflow: hidden;
  color: var(--color-text);
  white-space: nowrap;
}

.event {
  flex-shrink: 0;
  color: var(--color-accent);
}

.divider {
  flex-shrink: 0;
  width: 0.083em;
  height: 0.83em;
  background: var(--color-text);
  opacity: 0.5;
}

.divider.large {
  width: 0.13em;
  height: 0.93em;
}

.part {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>

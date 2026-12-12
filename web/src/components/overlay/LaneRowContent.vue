<script setup lang="ts">
import { computed } from 'vue';

import type { LayoutFormatRequest, LayoutLaneRowRequest } from '@/api/types/layout';
import type { Lane } from '@/api/types/live';
import { applyCase, formatCompetitor } from '@/lib/overlay/format';

// One lane in one line placed by the alignment: its number on the accent color, the name of the swimmer
// with the year of birth on the text color, and the club on the primary color, each part as wide as its content.
// A part without a value is left out, and the name gives way first when the box is too narrow.
// The text size and the radius of the outer corners are shares of the height of the box,
// and the colors come from the CSS variables of the parent, see colorVariables.
const props = defineProps<{
  config: LayoutLaneRowRequest;
  lane: Pick<Lane, 'number' | 'firstName' | 'lastName' | 'birthYear' | 'club'> | null;
  format: LayoutFormatRequest;
  // The family the font of the row is loaded under, or empty for the default font of the browser
  family: string;
  // The height of the box in pixels
  height: number;
}>();

const boxStyle = computed(() => ({
  justifyContent: {
    left: 'flex-start',
    center: 'center',
    right: 'flex-end',
  }[props.config.align],
  fontSize: `${(props.height * props.config.style.textSize) / 100}px`,
  fontFamily: props.family ? `'${props.family}', sans-serif` : undefined,
  '--row-radius': `${(props.height * props.config.style.cornerRadius) / 100}px`,
}));

const name = computed(() =>
  props.lane
    ? text(formatCompetitor(props.lane.firstName, props.lane.lastName, props.format.name))
    : '',
);
const birthYear = computed(() =>
  props.config.showBirthYear && props.lane?.birthYear ? `(${props.lane.birthYear})` : '',
);
const club = computed(() =>
  props.config.showClub && props.lane ? text(props.lane.club.trim()) : '',
);

/** Applies the case of the row to a text. */
function text(value: string): string {
  return applyCase(value, props.config.style.textCase);
}
</script>

<template>
  <div class="box" :style="boxStyle">
    <div v-if="lane" class="row">
      <div class="number">{{ lane.number }}</div>
      <div v-if="name" class="name">
        <span class="truncate">{{ name }}</span>
        <span v-if="birthYear" class="year">{{ birthYear }}</span>
      </div>
      <div v-if="club" class="club">{{ club }}</div>
    </div>
  </div>
</template>

<style scoped>
.box {
  display: flex;
  width: 100%;
  height: 100%;
  line-height: 1;
}

.row {
  display: flex;
  min-width: 0;
  height: 100%;
}

.row > :first-child {
  border-top-left-radius: var(--row-radius);
  border-bottom-left-radius: var(--row-radius);
}

.row > :last-child {
  border-top-right-radius: var(--row-radius);
  border-bottom-right-radius: var(--row-radius);
}

.number {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-width: 1.33em;
  padding: 0 0.8em;
  background: var(--color-accent);
  color: var(--color-ink);
  font-variant-numeric: tabular-nums;
}

.name {
  display: flex;
  align-items: center;
  gap: 0.27em;
  min-width: 0;
  padding: 0 0.8em;
  background: var(--color-text);
  color: var(--color-ink);
  box-shadow: 0 0.33em 0.5em -0.1em rgba(0, 0, 0, 0.3);
}

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.year {
  flex-shrink: 0;
}

.club {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  padding: 0 0.8em;
  background: var(--color-primary);
  color: var(--color-text);
  white-space: nowrap;
}
</style>

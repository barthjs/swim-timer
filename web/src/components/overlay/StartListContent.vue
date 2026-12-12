<script setup lang="ts">
import { computed } from 'vue';

import { HeatStatus, type LiveHeat } from '@/api/types/live';
import type { LayoutFormatRequest, LayoutStartListRequest } from '@/api/types/layout';
import HeatHeading from '@/components/overlay/HeatHeading.vue';
import { compareResults, isResultRanked } from '@/lib/live/heat';
import { applyCase, formatCompetitor, formatTime } from '@/lib/overlay/format';
import { rowMetrics } from '@/lib/overlay/rows';

// The lanes of the heat below each other, ordered by lane until the result is official and by rank after,
// with the time and the badge of a record once it is official, and the heading above them in a row of its own.
// The rows fill the box, see rowMetrics.
// The colors come from the CSS variables of the parent, see colorVariables.
const props = defineProps<{
  config: LayoutStartListRequest;
  heat: LiveHeat | null;
  format: LayoutFormatRequest;
  // The family the font of the list is loaded under, or empty for the default font of the browser
  family: string;
  // The height of the box in pixels
  height: number;
}>();

// The heading is set larger than the rows, by this factor
const HEADING_SCALE = 1.25;

const official = computed(() => props.heat?.status === HeatStatus.Official);

const metrics = computed(() =>
  rowMetrics(
    props.height,
    props.config.rows + (props.config.showHeading ? 1 : 0),
    props.config.gap,
    props.config.style.textSize,
  ),
);

// The column of the records only appears in a heat where a lane set one, so other results keep their columns
const hasRecords = computed(
  () =>
    official.value &&
    props.config.recordBadge !== '' &&
    Object.values(props.heat?.lanes ?? {}).some((lane) => (lane.records?.length ?? 0) > 0),
);

const rows = computed(() => {
  const lanes = Object.values(props.heat?.lanes ?? {});
  lanes.sort(official.value ? compareResults : (a, b) => a.number - b.number);
  return lanes.slice(0, props.config.rows).map((lane) => ({
    lane,
    rank: official.value && isResultRanked(lane) ? String(lane.rank) : '',
    name: text(formatCompetitor(lane.firstName, lane.lastName, props.format.name)),
    club: text(lane.club),
    time: official.value && lane.finished ? formatTime(lane.time, props.format) : '',
    record: (lane.records?.length ?? 0) > 0,
  }));
});

const listStyle = computed(() => ({
  '--row-height': `${metrics.value.rowHeight}px`,
  '--row-radius': `${(metrics.value.rowHeight * props.config.style.cornerRadius) / 100}px`,
  gap: `${metrics.value.gap}px`,
  fontSize: `${metrics.value.fontSize}px`,
  fontFamily: props.family ? `'${props.family}', sans-serif` : undefined,
}));

const badge = computed(() => text(props.config.recordBadge));

/** Applies the case of the list to a text. */
function text(value: string): string {
  return applyCase(value, props.config.style.textCase);
}
</script>

<template>
  <div class="list" :style="listStyle">
    <div
      v-if="config.showHeading"
      class="heading-row"
      :style="{
        height: `${metrics.rowHeight}px`,
        fontSize: `${metrics.fontSize * HEADING_SCALE}px`,
      }"
    >
      <HeatHeading
        v-if="heat"
        :heat="heat"
        :text-case="config.style.textCase"
        show-phase
        large-dividers
      />
    </div>
    <div
      v-for="row in rows"
      :key="row.lane.number"
      class="row"
      :style="{ height: `${metrics.rowHeight}px` }"
    >
      <div class="number">
        <template v-if="row.rank">{{ row.rank }}</template>
        <template v-else>{{ row.lane.number }}</template>
      </div>
      <div class="name">
        <span class="truncate">{{ row.name }}</span>
        <span v-if="config.showBirthYear && row.lane.birthYear" class="year">
          ({{ row.lane.birthYear }})
        </span>
      </div>
      <div v-if="config.showClub" class="club truncate">{{ row.club }}</div>
      <div v-if="official" class="time">{{ row.time }}</div>
      <div v-if="hasRecords" class="record">
        <span v-if="row.record" class="badge">{{ badge }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.list {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  line-height: 1;
}

.heading-row {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
}

.row {
  display: flex;
  flex-shrink: 0;
  border-radius: var(--row-radius);
  align-items: center;
  overflow: hidden;
  background: var(--color-row);
  color: var(--color-text);
}

.number {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-width: calc(var(--row-height) * 1.25);
  height: 100%;
  padding: 0 0.5em;
  background: var(--color-primary);
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}

.name {
  display: flex;
  flex: 1;
  align-items: center;
  gap: calc(var(--row-height) * 0.125);
  min-width: 0;
  padding: 0 calc(var(--row-height) * 0.5);
}

.year {
  flex-shrink: 0;
}

.club {
  flex: 0 1 40%;
  padding-right: calc(var(--row-height) * 0.5);
  text-align: right;
}

.time {
  flex-shrink: 0;
  min-width: calc(var(--row-height) * 2.5);
  padding-right: calc(var(--row-height) * 0.25);
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.record {
  display: flex;
  flex-shrink: 0;
  justify-content: flex-start;
  min-width: calc(var(--row-height) * 2);
  padding-right: calc(var(--row-height) * 0.25);
}

.badge {
  padding: 0.11em 0.44em;
  border-radius: var(--row-radius);
  font-size: 0.75em;
  background: var(--color-accent);
  color: var(--color-ink);
}

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';

import type { Lane, LiveHeat } from '@/api/types/live';
import type { LayoutFormatRequest, LayoutSplitsRequest } from '@/api/types/layout';
import { createSplitTracker, heatRun, type HeatRun } from '@/lib/live/splits';
import { applyCase, formatCompetitor, formatTime } from '@/lib/overlay/format';
import { rowMetrics } from '@/lib/overlay/rows';

type ShownLane = Lane & {
  shownId: string;
  removeTimeout: ReturnType<typeof setTimeout> | null;
};

// The newest time of every lane that touches, each for durationS seconds, appended below the others
// and dropping the oldest once the rows are full. The preview of the editor shows the timed lanes of the heat
// at once and keeps them. The colors come from the CSS variables of the parent, see colorVariables.
const props = defineProps<{
  config: LayoutSplitsRequest;
  heat: LiveHeat | null;
  format: LayoutFormatRequest;
  // The family the font of the list is loaded under, or empty for the default font of the browser
  family: string;
  // The height of the box in pixels
  height: number;
  preview: boolean;
}>();

const tracker = createSplitTracker();
const shown = ref<ShownLane[]>([]);

const timedLanes = computed<Lane[]>(() =>
  Object.values(props.heat?.status ? props.heat.lanes : {})
    .filter((lane) => lane.time > 0)
    .sort((a, b) => a.time - b.time),
);

const currentRun = computed<HeatRun | null>(() =>
  props.heat?.status ? heatRun(props.heat.event, props.heat.heat, props.heat.startTime) : null,
);

const lanesSignature = computed(() =>
  timedLanes.value.map((lane) => `${lane.number}:${lane.time}:${lane.meter}`).join('|'),
);

/** Appends a lane at the bottom for durationS, replacing it if it is still shown. */
function show(lane: Lane): void {
  remove((item) => item.number === lane.number);

  const shownId = `${lane.number}-${Date.now()}`;
  const removeTimeout = setTimeout(() => {
    remove((item) => item.shownId === shownId);
  }, props.config.durationS * 1000);
  shown.value.push({
    ...lane,
    shownId,
    removeTimeout,
  });
  while (shown.value.length > props.config.rows) {
    const [oldest] = shown.value.splice(0, 1);
    if (oldest?.removeTimeout) clearTimeout(oldest.removeTimeout);
  }
}

/** Removes the shown lanes that match and stops their timeouts. */
function remove(match: (lane: ShownLane) => boolean): void {
  for (const lane of shown.value.filter(match)) {
    if (lane.removeTimeout) clearTimeout(lane.removeTimeout);
  }
  shown.value = shown.value.filter((lane) => !match(lane));
}

// Every new time of a lane is shown, see createSplitTracker.
// The times already there when the list receives its first heat are only recorded,
// so opening the overlay during a heat shows no old times.
watch(
  [currentRun, lanesSignature],
  () => {
    if (props.preview || currentRun.value === null) return;
    for (const lane of tracker.update(currentRun.value, timedLanes.value)) {
      show(lane);
    }
  },
  {
    immediate: true,
  },
);

onBeforeUnmount(() => {
  remove(() => true);
});

const rows = computed(() =>
  (props.preview
    ? timedLanes.value.slice(0, props.config.rows).map((lane) => ({
        ...lane,
        shownId: String(lane.number),
      }))
    : shown.value
  ).map((lane) => ({
    id: lane.shownId,
    number: lane.number,
    name: applyCase(
      formatCompetitor(lane.firstName, lane.lastName, props.format.name),
      props.config.style.textCase,
    ),
    meter: lane.meter,
    time: formatTime(lane.time, props.format),
  })),
);

const metrics = computed(() =>
  rowMetrics(props.height, props.config.rows, props.config.gap, props.config.style.textSize),
);

const listStyle = computed(() => ({
  '--row-height': `${metrics.value.rowHeight}px`,
  '--row-radius': `${(metrics.value.rowHeight * props.config.style.cornerRadius) / 100}px`,
  gap: `${metrics.value.gap}px`,
  fontSize: `${metrics.value.fontSize}px`,
  fontFamily: props.family ? `'${props.family}', sans-serif` : undefined,
}));
</script>

<template>
  <TransitionGroup name="split" tag="div" class="list" :style="listStyle">
    <div
      v-for="row in rows"
      :key="row.id"
      class="row"
      :style="{ height: `${metrics.rowHeight}px` }"
    >
      <div class="number">
        {{ row.number }}
      </div>
      <div class="name">
        <span class="truncate">{{ row.name }}</span>
        <span class="meter">{{ row.meter }}m</span>
      </div>
      <div class="time">{{ row.time }}</div>
    </div>
  </TransitionGroup>
</template>

<style scoped>
.list {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  line-height: 1;
}

.row {
  display: flex;
  flex-shrink: 0;
  align-items: stretch;
}

.number {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-width: var(--row-height);
  padding: 0 1em;
  border-radius: var(--row-radius) 0 0 var(--row-radius);
  background: var(--color-accent);
  color: var(--color-ink);
  font-variant-numeric: tabular-nums;
}

.name {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  gap: calc(var(--row-height) * 0.1);
  min-width: 0;
  padding: 0 1em;
  background: var(--color-text);
  color: var(--color-ink);
  box-shadow: 0 0.42em 0.63em -0.13em rgba(0, 0, 0, 0.3);
}

.meter {
  flex-shrink: 0;
}

.time {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-width: calc(var(--row-height) * 4);
  padding: 0 1em;
  border-radius: 0 var(--row-radius) var(--row-radius) 0;
  background: var(--color-primary);
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.split-leave-active {
  transition: all 0.4s ease;
}

.split-leave-to {
  opacity: 0;
  transform: translateY(-100%);
}

.split-move {
  transition: all 0.3s ease;
}
</style>

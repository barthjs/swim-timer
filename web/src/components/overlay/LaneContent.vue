<script setup lang="ts">
import { computed } from 'vue';

import type { Lane } from '@/api/types/live';
import { TextAnchor, type LayoutFormatRequest, type LayoutLaneRequest } from '@/api/types/layout';
import { isResultRanked } from '@/lib/live/heat';
import { LANE_CONTENT_HEIGHT } from '@/lib/layout/lanes';
import { applyCase, formatCompetitor, formatTime } from '@/lib/overlay/format';

// The content of one lane: its number or rank, the competitor, the time once it touched, and a record.
// It fills the content box of the lane, which the lane transform projects into the image, see LANE_CONTENT_WIDTH.
// All sizes follow the height of the box, so the text size is a share of the height of the lane.
// The colors come from the CSS variables of the parent, see colorVariables.
const props = defineProps<{
  lane: Pick<Lane, 'number' | 'rank' | 'firstName' | 'lastName' | 'time' | 'finished' | 'records'>;
  config: LayoutLaneRequest;
  format: LayoutFormatRequest;
  // The family the font of the lane is loaded under, or empty for the default font of the browser
  family: string;
}>();

const sizes = computed(() => ({
  '--lane-height': `${LANE_CONTENT_HEIGHT}px`,
  '--lane-text-size': `${(LANE_CONTENT_HEIGHT * props.config.style.textSize) / 100}px`,
  '--lane-radius': `${(LANE_CONTENT_HEIGHT * props.config.style.cornerRadius) / 100}px`,
  fontFamily: props.family ? `'${props.family}', sans-serif` : undefined,
}));

const name = computed(() =>
  applyCase(
    formatCompetitor(props.lane.firstName, props.lane.lastName, props.format.name),
    props.config.style.textCase,
  ),
);
const badge = computed(() => applyCase(props.config.recordBadge, props.config.style.textCase));
</script>

<template>
  <div
    class="content"
    :class="config.textAnchor === TextAnchor.Right ? 'anchor-right' : 'anchor-left'"
    :style="sizes"
  >
    <div class="badge">
      {{ isResultRanked(lane) ? lane.rank : lane.number }}
    </div>

    <div class="name">
      {{ name }}
    </div>

    <div v-if="lane.finished" class="time">
      {{ formatTime(lane.time, format) }}
    </div>

    <div v-if="lane.records?.length && badge" class="badge record">
      {{ badge }}
    </div>
  </div>
</template>

<style scoped>
.content {
  display: flex;
  align-items: center;
  gap: calc(var(--lane-height) * 0.2);
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: var(--lane-radius);
  background: var(--color-row);
  color: var(--color-text);
  font-size: var(--lane-text-size);
  line-height: 1;
}

/* The badges reach the edges, the name and the time keep their distance to them */
.content.anchor-left {
  transform-origin: left;
}

.content.anchor-right {
  flex-direction: row-reverse;
  transform-origin: right;
}

.badge {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  min-width: calc(var(--lane-height) * 0.8);
  height: 100%;
  background: var(--color-accent);
  color: var(--color-ink);
}

.badge.record {
  padding: 0 calc(var(--lane-height) * 0.15);
}

.name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.anchor-left .name {
  padding-right: calc(var(--lane-height) * 0.2);
}

.anchor-right .name {
  padding-left: calc(var(--lane-height) * 0.2);
}

.time {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.anchor-left .time {
  margin-left: auto;
  padding-right: calc(var(--lane-height) * 0.2);
}

.anchor-right .time {
  margin-right: auto;
  padding-left: calc(var(--lane-height) * 0.2);
}
</style>

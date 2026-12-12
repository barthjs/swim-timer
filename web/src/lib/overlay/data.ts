import { HeatStatus, type Lane, type LiveHeat } from '@/api/types/live';
import type { LayoutFormatRequest, LayoutShow } from '@/api/types/layout';
import type { RecordBanner } from '@/lib/record/recordBanner';
import { formatCompetitor, formatTime } from '@/lib/overlay/format';

/**
 * Fills the placeholders of the texts of a layout and decides when its elements appear,
 * both from the live heat, the editor passing sample data instead.
 * The placeholders and the states are described on the Texts and Layouts pages of the reference.
 */

/** The data the elements of an overlay show. */
export type OverlayData = {
  heat: LiveHeat | null;
  // The heat time the timer shows, in milliseconds
  time: number;
  // The record the overlay announces, or null
  record: RecordBanner | null;
  // The lane the address of the overlay names, or null
  lane: number | null;
};

/** The names of the placeholders, which a template holds in double braces, such as {{time}}. */
export const PLACEHOLDER_KEYS = [
  'time',
  'event',
  'eventName',
  'phase',
  'heat',
  'heats',
  'lane',
  'name',
  'firstName',
  'lastName',
  'birthYear',
  'club',
  'rank',
  'laneTime',
  'recordTable',
  'recordPrevious',
  'recordPreviousName',
] as const;
export type PlaceholderKey = (typeof PLACEHOLDER_KEYS)[number];

// The placeholders that show a lane, which make a text depend on the lane it is bound to
const LANE_KEYS: ReadonlySet<PlaceholderKey> = new Set([
  'lane',
  'name',
  'firstName',
  'lastName',
  'birthYear',
  'club',
  'rank',
  'laneTime',
]);

// The states in which an element shows the lane of the record the overlay announces
const RECORD_STATES: ReadonlySet<LayoutShow> = new Set(['record', 'recordNew', 'recordEqualled']);

const PLACEHOLDER_PATTERN = /\{\{(\w+)\}\}/g;

/** Returns the placeholder of a name as a template holds it. */
export function placeholderToken(key: PlaceholderKey): string {
  return `{{${key}}}`;
}

/** Reports whether a template holds a placeholder of a lane, which binds its text to a lane. */
export function usesLane(template: string): boolean {
  for (const match of template.matchAll(PLACEHOLDER_PATTERN)) {
    if (isPlaceholderKey(match[1]) && LANE_KEYS.has(match[1])) return true;
  }
  return false;
}

/**
 * Returns the lane an element shows: during a record the lane of the record,
 * else the lane the address names, else the fallback of the element, or null if the heat lacks it.
 */
export function elementLane(data: OverlayData, show: LayoutShow, fallback: number): Lane | null {
  if (RECORD_STATES.has(show)) return data.record?.lane ?? null;
  if (!data.heat) return null;
  return data.heat.lanes[String(data.lane ?? fallback)] ?? null;
}

/**
 * Fills the placeholders of a template, a placeholder of a lane with the given lane and unknown ones not at all.
 * A placeholder without a value becomes empty.
 */
export function fillTemplate(
  template: string,
  data: OverlayData,
  lane: Lane | null,
  format: LayoutFormatRequest,
): string {
  return template.replace(PLACEHOLDER_PATTERN, (token, key: string) =>
    isPlaceholderKey(key) ? placeholderValue(key, data, lane, format) : token,
  );
}

/**
 * Reports whether an element appears in the state of the data. An element bound to a lane,
 * whose lane is given as null for a lane the heat lacks, appears only with its lane, except always,
 * and notRunning and finished follow its lane instead of the heat.
 */
export function isShown(show: LayoutShow, data: OverlayData, lane?: Lane | null): boolean {
  const status = data.heat?.status ?? '';
  // Every state but always and those of a record needs a heat, and an element bound to a lane also needs its lane
  const loaded = status !== '' && lane !== null;
  switch (show) {
    case 'always':
      return true;
    case 'heat':
      return loaded;
    case 'beforeStart':
      return loaded && status === HeatStatus.Load;
    case 'running':
      return loaded && status === HeatStatus.Start;
    case 'notRunning':
      return loaded && (status !== HeatStatus.Start || (lane?.finished ?? false));
    case 'finished':
      return loaded && (lane ? lane.finished : finishedHeat(data));
    case 'official':
      return loaded && status === HeatStatus.Official;
    case 'record':
      return data.record !== null;
    case 'recordNew':
      return data.record?.record.equalled === false;
    case 'recordEqualled':
      return data.record?.record.equalled === true;
  }
}

/** Returns the value of a placeholder, see fillTemplate. */
function placeholderValue(
  key: PlaceholderKey,
  data: OverlayData,
  lane: Lane | null,
  format: LayoutFormatRequest,
): string {
  const heat = data.heat;
  const record = data.record?.record;
  switch (key) {
    case 'time':
      return formatTime(data.time, format);
    case 'event':
      return heat ? String(heat.event) : '';
    case 'eventName':
      return heat?.name.trim() ?? '';
    case 'phase':
      return heat?.phaseName.trim() ?? '';
    case 'heat':
      return heat ? String(heat.heat) : '';
    case 'heats':
      return (heat?.heatCount ?? 0) > 0 ? String(heat?.heatCount) : '';
    case 'lane':
      return lane ? String(lane.number) : '';
    case 'name':
      return lane ? formatCompetitor(lane.firstName, lane.lastName, format.name) : '';
    case 'firstName':
      return lane?.firstName.trim() ?? '';
    case 'lastName':
      return lane?.lastName.trim() ?? '';
    case 'birthYear':
      return lane?.birthYear ?? '';
    case 'club':
      return lane?.club ?? '';
    case 'rank':
      return lane && lane.rank > 0 ? String(lane.rank) : '';
    case 'laneTime':
      return lane && lane.time > 0 ? formatTime(lane.time, format) : '';
    case 'recordTable':
      return record?.tableName ?? '';
    case 'recordPrevious':
      return record && record.previousTime > 0 ? formatTime(record.previousTime, format) : '';
    case 'recordPreviousName':
      return record?.previousName ?? '';
  }
}

/** Reports whether every lane in use of the heat has finished, which the stop time or an official result tell. */
function finishedHeat(data: OverlayData): boolean {
  return data.heat?.status === HeatStatus.Official || (data.heat?.stopTime ?? 0) > 0;
}

/** Reports whether a name is that of a placeholder. */
function isPlaceholderKey(key: string | undefined): key is PlaceholderKey {
  return (PLACEHOLDER_KEYS as readonly (string | undefined)[]).includes(key);
}

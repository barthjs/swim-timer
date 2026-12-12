import { onBeforeUnmount, ref, watch } from 'vue';

import { HeatStatus } from '@/api/types/live';
import { useLiveStore } from '@/stores/live';

/**
 * Returns the heat time in milliseconds the timers show: while the heat runs, the time since its start
 * on every animation frame, then the stop time, and otherwise the highest time of a lane.
 * The start comes on the clock of the server, which the live store converts to the monotonic clock of this client.
 */
export function useHeatTime() {
  const liveStore = useLiveStore();
  const time = ref(0);
  let start: number | null = null;
  let frame: number | null = null;

  /** Stores the elapsed heat time and asks for the next frame while the heat runs. */
  function tick(): void {
    if (start === null) {
      frame = null;
      return;
    }
    time.value = Math.max(0, performance.now() - start);
    frame = requestAnimationFrame(tick);
  }

  /** Stops asking for frames. */
  function stop(): void {
    start = null;
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  }

  // The timer stops at the stop time once every lane in use has finished, before the heat is official
  watch(
    () => liveStore.state,
    (state) => {
      const startTime = liveStore.startTimeLocal();
      const stopTime = state?.stopTime ?? 0;
      if (state?.status === HeatStatus.Start && startTime !== null && stopTime === 0) {
        start = startTime;
        frame ??= requestAnimationFrame(tick);
        return;
      }

      stop();
      time.value =
        stopTime > 0
          ? stopTime
          : Math.max(0, ...Object.values(state?.lanes ?? {}).map((lane) => lane.time));
    },
    {
      immediate: true,
    },
  );

  onBeforeUnmount(stop);

  return time;
}

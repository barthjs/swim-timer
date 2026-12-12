import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createPinia, setActivePinia } from 'pinia';

import { HeatStatus, type LiveHeat } from '@/api/types/live';
import { useHeatTime } from '@/composables/live/useHeatTime';
import { sampleHeat } from '@/lib/overlay/sample';
import { useLiveStore } from '@/stores/live';
import { withSetup } from '@/test/withSetup';

describe('useHeatTime', () => {
  let unmount = () => {};

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useFakeTimers();
  });
  afterEach(() => {
    unmount();
    vi.useRealTimers();
  });

  /** Creates the heat time inside a mounted component. */
  function mount() {
    const mounted = withSetup(() => useHeatTime());
    unmount = mounted.unmount;
    return mounted.result;
  }

  /** Returns the sample heat in a status with the given changes. */
  function heat(status: LiveHeat['status'], change: Partial<LiveHeat> = {}): LiveHeat {
    return {
      ...sampleHeat('', ''),
      status,
      ...change,
    };
  }

  it('shows the highest time of a lane while the heat does not run', async () => {
    const time = mount();

    useLiveStore().state = heat(HeatStatus.Official);
    await nextTick();

    expect(time.value).toBe(Math.max(...Object.values(heat('').lanes).map((lane) => lane.time)));
  });

  it('shows the stop time once every lane in use has finished', async () => {
    const time = mount();

    useLiveStore().state = heat(HeatStatus.Start, {
      startTime: new Date().toISOString(),
      stopTime: 63_210,
    });
    await nextTick();

    expect(time.value).toBe(63_210);
  });

  it('counts up from the start while the heat runs', async () => {
    const store = useLiveStore();
    const start = performance.now();
    vi.spyOn(store, 'startTimeLocal').mockReturnValue(start);
    const time = mount();

    store.state = heat(HeatStatus.Start, {
      startTime: new Date().toISOString(),
    });
    await nextTick();
    vi.advanceTimersByTime(1_000);

    expect(time.value).toBeGreaterThanOrEqual(900);
  });
});

import { ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';

import { configureDates, useDates } from '@/composables/ui/useDates';
import {
  formatDateTime,
  formatDateTimeNumeric,
  localInputToUtc,
  utcToLocalInput,
} from '@/lib/ui/datetime';

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    locale: ref('de'),
  }),
}));

const instant = faker.date.recent().toISOString();

describe('configureDates', () => {
  it('reads the time zone on every use', () => {
    const zone = ref('America/New_York');
    configureDates({
      timeZone: () => zone.value,
    });
    const { formatDateTime: format } = useDates();
    zone.value = 'Asia/Tokyo';

    const rendered = format(instant);

    expect(rendered).toBe(formatDateTime(instant, 'de', 'Asia/Tokyo'));
  });
});

describe('useDates', () => {
  beforeEach(() => {
    useZone(undefined);
  });

  describe('formatDateTime', () => {
    it('falls back to the time zone of the browser without a configured zone', () => {
      useZone(undefined);
      const { formatDateTime: format } = useDates();

      const rendered = format(instant);

      expect(rendered).toBe(formatDateTime(instant, 'de', undefined));
    });
  });

  describe('formatDateTimeNumeric', () => {
    it('formats in the configured time zone and the active locale', () => {
      useZone('America/New_York');
      const { formatDateTimeNumeric: format } = useDates();

      const rendered = format(instant);

      expect(rendered).toBe(formatDateTimeNumeric(instant, 'de', 'America/New_York'));
    });
  });

  describe('utcToLocalInput', () => {
    it('falls back to the time zone of the browser without a configured zone', () => {
      useZone(undefined);
      const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const { utcToLocalInput: convert } = useDates();

      const local = convert(instant);

      expect(local).toBe(utcToLocalInput(instant, browserZone));
    });
  });

  describe('localInputToUtc', () => {
    it('converts in the configured time zone', () => {
      useZone('Asia/Tokyo');
      const local = utcToLocalInput(instant, 'Asia/Tokyo');
      const { localInputToUtc: convert } = useDates();

      const utc = convert(local);

      expect(utc).toBe(localInputToUtc(local, 'Asia/Tokyo'));
    });
  });
});

/** Configures the time zone that the dates are shown in. */
function useZone(timeZone: string | undefined): void {
  configureDates({
    timeZone: () => timeZone,
  });
}

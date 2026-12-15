import { nextTick, ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';

import { useSavedFilters } from '@/composables/table/useSavedFilters';
import {
  tableSavedFilter,
  type TableQueryState,
  type TableSavedFilter,
} from '@/lib/table/savedFilters';
import { fakeDistinct } from '@/test/fake';
import { withSetup } from '@/test/withSetup';

/** Returns a query with random values. */
function query(): TableQueryState {
  return {
    search: faker.lorem.word(),
    filters: {
      status: faker.lorem.word(),
    },
    sort: faker.database.column(),
  };
}

/** Mounts the saved filters under the key for a list with the query. */
function setup(key: string | undefined, initial: TableQueryState = query()) {
  const state = ref(initial);
  const apply = vi.fn<(savedFilter: TableSavedFilter) => void>();
  const { result } = withSetup(() =>
    useSavedFilters(key, () => ({
      keys: ['status'],
      query: state.value,
      apply,
    })),
  );
  return {
    savedFilters: result,
    state,
    apply,
  };
}

describe('useSavedFilters', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('keeps the saved filters per list in the browser', async () => {
    const [key, otherKey] = fakeDistinct(() => faker.lorem.slug(), 2);
    const name = faker.lorem.words();
    const saved = setup(key).savedFilters.save(name);
    await nextTick();

    const restored = setup(key).savedFilters;
    const other = setup(otherKey).savedFilters;

    expect(restored.items.value).toEqual([saved]);
    expect(other.items.value).toEqual([]);
  });

  describe('canSave', () => {
    it.each([
      {
        name: 'accepts a query with a search',
        state: {
          search: faker.lorem.word(),
          filters: {},
          sort: faker.database.column(),
        },
        expected: true,
      },
      {
        name: 'accepts a query with a filter',
        state: {
          search: '',
          filters: {
            status: faker.lorem.word(),
          },
          sort: faker.database.column(),
        },
        expected: true,
      },
      {
        name: 'rejects a query without a search and a filter',
        state: {
          search: '',
          filters: {
            status: undefined,
          },
          sort: faker.database.column(),
        },
        expected: false,
      },
    ])('$name', ({ state, expected }) => {
      const { savedFilters } = setup(undefined, state);

      expect(savedFilters.canSave.value).toBe(expected);
    });
  });

  describe('isActive', () => {
    it('follows the query of the list', () => {
      const { savedFilters, state } = setup(undefined);
      const entry = savedFilters.save(faker.lorem.words());

      const before = savedFilters.isActive(entry);
      state.value = query();

      expect(before).toBe(true);
      expect(savedFilters.isActive(entry)).toBe(false);
    });
  });

  describe('has', () => {
    it('reports whether a saved filter has the name', () => {
      const [name, otherName] = fakeDistinct(() => faker.lorem.words(), 2);
      const { savedFilters } = setup(undefined);

      savedFilters.save(name);

      expect(savedFilters.has(name)).toBe(true);
      expect(savedFilters.has(otherName)).toBe(false);
    });
  });

  describe('save', () => {
    it('replaces the saved filter with the same name and returns it', () => {
      const name = faker.lorem.words();
      const { savedFilters, state } = setup(undefined);
      savedFilters.save(name);
      state.value = query();

      const result = savedFilters.save(name);

      expect(result).toEqual(tableSavedFilter(name, state.value));
      expect(savedFilters.items.value).toEqual([result]);
    });
  });

  describe('remove', () => {
    it('drops the saved filter with the name', () => {
      const [name, otherName] = fakeDistinct(() => faker.lorem.words(), 2);
      const { savedFilters, state } = setup(undefined);
      savedFilters.save(name);
      savedFilters.save(otherName);

      savedFilters.remove(name);

      expect(savedFilters.items.value).toEqual([tableSavedFilter(otherName, state.value)]);
    });
  });

  describe('apply', () => {
    it('sets the saved filter on the list', () => {
      const { savedFilters, apply } = setup(undefined);
      const entry = savedFilters.save(faker.lorem.words());

      savedFilters.apply(entry);

      expect(apply).toHaveBeenCalledExactlyOnceWith(entry);
    });
  });
});

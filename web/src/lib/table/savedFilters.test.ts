import { describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';

import {
  matchesTableSavedFilter,
  parseTableSavedFilters,
  tableSavedFilter,
  withTableSavedFilter,
  type TableQueryState,
  type TableSavedFilter,
} from '@/lib/table/savedFilters';
import { fakeDistinct } from '@/test/fake';

/** Returns a query with random values. */
function query(): TableQueryState {
  return {
    search: faker.lorem.word(),
    filters: {
      status: faker.lorem.word(),
      user: faker.number.int(),
    },
    sort: faker.database.column(),
  };
}

/** Returns a saved filter with random values under the name. */
function savedFilter(name = faker.lorem.words()): TableSavedFilter {
  return tableSavedFilter(name, query());
}

describe('tableSavedFilter', () => {
  it('keeps the set filters as the text the URL holds', () => {
    const name = faker.lorem.words();
    const search = faker.lorem.word();
    const status = faker.lorem.word();
    const user = faker.number.int();
    const sort = faker.database.column();

    const result = tableSavedFilter(name, {
      search,
      filters: {
        status,
        user,
        active: undefined,
      },
      sort,
    });

    expect(result).toEqual({
      name,
      search,
      filters: {
        status,
        user: String(user),
      },
      sort,
    });
  });
});

describe('matchesTableSavedFilter', () => {
  it.each([
    {
      name: 'accepts the query it was saved from',
      change: (state: TableQueryState) => state,
      expected: true,
    },
    {
      name: 'rejects another search',
      change: (state: TableQueryState) => ({
        ...state,
        search: `${state.search} ${faker.lorem.word()}`,
      }),
      expected: false,
    },
    {
      name: 'rejects another sort',
      change: (state: TableQueryState) => ({
        ...state,
        sort: `-${state.sort}`,
      }),
      expected: false,
    },
    {
      name: 'rejects a further set filter',
      change: (state: TableQueryState) => ({
        ...state,
        filters: {
          ...state.filters,
          active: true,
        },
      }),
      expected: false,
    },
  ])('$name', ({ change, expected }) => {
    const state = query();
    const saved = tableSavedFilter(faker.lorem.words(), state);

    expect(matchesTableSavedFilter(saved, change(state))).toBe(expected);
  });
});

describe('withTableSavedFilter', () => {
  it('adds a saved filter in the order of the names', () => {
    const [first, second, third] = fakeDistinct(() => faker.lorem.words(), 3).sort((a, b) =>
      a.localeCompare(b),
    );
    const entries = [savedFilter(first), savedFilter(third)];
    const added = savedFilter(second);

    const result = withTableSavedFilter(entries, added);

    expect(result).toEqual([entries[0], added, entries[1]]);
  });

  it('replaces the saved filter with the same name', () => {
    const name = faker.lorem.words();
    const replaced = savedFilter(name);

    const result = withTableSavedFilter([savedFilter(name)], replaced);

    expect(result).toEqual([replaced]);
  });
});

describe('parseTableSavedFilters', () => {
  it('reads the stored saved filters', () => {
    const entries = [savedFilter(), savedFilter()];

    const result = parseTableSavedFilters(JSON.parse(JSON.stringify(entries)), ['status', 'user']);

    expect(result).toEqual(entries);
  });

  it('rejects a value that is no list', () => {
    expect(parseTableSavedFilters(savedFilter(), ['status'])).toBeUndefined();
  });

  it('drops entries that do not match and later entries with the same name', () => {
    const kept = savedFilter();

    const result = parseTableSavedFilters(
      [
        kept,
        savedFilter(kept.name),
        {
          ...savedFilter(),
          name: '',
        },
        {
          ...savedFilter(),
          sort: faker.number.int(),
        },
        faker.lorem.word(),
      ],
      ['status', 'user'],
    );

    expect(result).toEqual([kept]);
  });

  it('drops the filters the list no longer shows and keeps the rest', () => {
    const entry = savedFilter();

    const result = parseTableSavedFilters([entry], ['status']);

    expect(result).toEqual([
      {
        ...entry,
        filters: {
          status: entry.filters.status,
        },
      },
    ]);
  });
});

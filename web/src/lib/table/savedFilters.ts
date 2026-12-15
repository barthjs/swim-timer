import {
  sameTableFilters,
  tableFilterText,
  type TableFilterValues,
} from '@/lib/table/quickFilters';
import { isRecord } from '@/lib/types/guards';

/** The longest name of a saved filter, in characters. */
export const TABLE_SAVED_FILTER_NAME_MAX = 80;

/** The search, the filters, and the sort of a list, as a saved filter keeps them. */
export type TableQueryState = {
  search: string;
  filters: TableFilterValues;
  // The sort as the server reads it
  sort: string;
};

/**
 * A query of a list that a viewer saved under a name, with its filters as the text the URL holds,
 * so they read back through the filter types of the list.
 */
export type TableSavedFilter = {
  name: string;
  search: string;
  filters: Record<string, string>;
  sort: string;
};

/** Connects the saved filters of TableToolbar with the query of a list, see useListQuery. */
export type TableSavedFilterTarget = {
  // Every filter the list knows, also those an embedding hides, the only ones a saved filter keeps
  keys: readonly string[];
  query: TableQueryState;
  apply: (savedFilter: TableSavedFilter) => void;
};

/** Returns the query of a list as a saved filter under a name. */
export function tableSavedFilter(name: string, query: TableQueryState): TableSavedFilter {
  return {
    name,
    search: query.search,
    filters: tableFilterText(query.filters),
    sort: query.sort,
  };
}

/** Reports whether a saved filter sets the same search, filters, and sort as the query of a list. */
export function matchesTableSavedFilter(
  savedFilter: TableSavedFilter,
  query: TableQueryState,
): boolean {
  return (
    savedFilter.search === query.search &&
    savedFilter.sort === query.sort &&
    sameTableFilters(savedFilter.filters, query.filters)
  );
}

/** Adds a saved filter in the order of the names and replaces the one with the same name. */
export function withTableSavedFilter(
  savedFilters: readonly TableSavedFilter[],
  savedFilter: TableSavedFilter,
): TableSavedFilter[] {
  return [...savedFilters.filter((entry) => entry.name !== savedFilter.name), savedFilter].sort(
    (a, b) => a.name.localeCompare(b.name),
  );
}

/**
 * Returns the saved filters of a stored value, or undefined for a value that is no list.
 * Entries that do not match or repeat a name fall out, and so do the filters the list no longer knows.
 */
export function parseTableSavedFilters(
  raw: unknown,
  keys: readonly string[],
): TableSavedFilter[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const result: TableSavedFilter[] = [];
  for (const value of raw) {
    const savedFilter = parseSavedFilter(value, keys);
    if (!savedFilter || result.some((entry) => entry.name === savedFilter.name)) continue;
    result.push(savedFilter);
  }
  return result;
}

/** Returns a stored saved filter with the filters the list knows, or undefined without a match. */
function parseSavedFilter(raw: unknown, keys: readonly string[]): TableSavedFilter | undefined {
  if (!isRecord(raw)) return undefined;
  const { name, search, filters, sort } = raw;
  if (typeof name !== 'string' || name === '' || typeof search !== 'string') return undefined;
  if (typeof sort !== 'string' || !isRecord(filters)) return undefined;
  const shown: Record<string, string> = {};
  for (const key of keys) {
    const value = filters[key];
    if (typeof value === 'string' && value !== '') shown[key] = value;
  }
  return {
    name,
    search,
    filters: shown,
    sort,
  };
}

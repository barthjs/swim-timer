import { computed, type ComputedRef } from 'vue';

import { useStoredState } from '@/composables/ui/useStoredState';
import { tableFilterText } from '@/lib/table/quickFilters';
import {
  matchesTableSavedFilter,
  parseTableSavedFilters,
  tableSavedFilter,
  withTableSavedFilter,
  type TableSavedFilter,
  type TableSavedFilterTarget,
} from '@/lib/table/savedFilters';

/**
 * Keeps the saved filters of a list in the browser under a key, or as long as the component without one,
 * in the order of their names.
 */
export function useSavedFilters(
  storageKey: string | undefined,
  target: () => TableSavedFilterTarget,
) {
  const stored = useStoredState<TableSavedFilter[]>(
    storageKey,
    () => [],
    (raw) => parseTableSavedFilters(raw, target().keys),
  );

  const items: ComputedRef<TableSavedFilter[]> = computed(() => stored.value);

  // A query without a search and a filter is what the list shows anyway, so it is not worth a name
  const canSave = computed(() => {
    const { query } = target();
    return query.search !== '' || Object.keys(tableFilterText(query.filters)).length > 0;
  });

  /** Reports whether a saved filter sets the current query of the list. */
  function isActive(savedFilter: TableSavedFilter): boolean {
    return matchesTableSavedFilter(savedFilter, target().query);
  }

  /** Reports whether a saved filter has the name. */
  function has(name: string): boolean {
    return stored.value.some((entry) => entry.name === name);
  }

  /** Saves the current query of the list under the name, in place of a saved filter with that name, and returns it. */
  function save(name: string): TableSavedFilter {
    const savedFilter = tableSavedFilter(name, target().query);
    stored.value = withTableSavedFilter(stored.value, savedFilter);
    return savedFilter;
  }

  /** Drops the saved filter with the name. */
  function remove(name: string): void {
    stored.value = stored.value.filter((entry) => entry.name !== name);
  }

  /** Sets the query of a saved filter on the list. */
  function apply(savedFilter: TableSavedFilter): void {
    target().apply(savedFilter);
  }

  return {
    items,
    canSave,
    isActive,
    has,
    save,
    remove,
    apply,
  };
}

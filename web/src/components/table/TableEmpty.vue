<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ButtonProps } from '@nuxt/ui';

// The empty state of a table. A list without entries shows its own icon and text,
// a list whose search or filters match nothing says so and offers a way out.
// While filters are set, it resets them and keeps the search. With only a search set, it clears the search.
const props = defineProps<{
  icon: string;
  // Shown while no search or filter is set
  text: string;
  searched?: boolean;
  // Whether filters other than the default ones are set
  filtered?: boolean;
}>();

const emit = defineEmits<{
  resetFilters: [];
  clearSearch: [];
}>();

const { t } = useI18n();

const hasNoResults = computed(() => props.searched || props.filtered);

const actions = computed<ButtonProps[]>(() => {
  if (props.filtered) {
    return [
      {
        label: t('table.resetFilters'),
        icon: 'i-lucide-funnel-x',
        color: 'neutral',
        variant: 'outline',
        onClick: () => emit('resetFilters'),
      },
    ];
  }
  if (props.searched) {
    return [
      {
        label: t('table.clearSearch'),
        icon: 'i-lucide-search-x',
        color: 'neutral',
        variant: 'outline',
        onClick: () => emit('clearSearch'),
      },
    ];
  }
  return [];
});
</script>

<template>
  <UEmpty
    :icon="hasNoResults ? 'i-lucide-search-x' : icon"
    :title="hasNoResults ? t('table.noResults') : text"
    :actions="actions"
    variant="naked"
    size="sm"
    class="sticky left-0 w-(--table-viewport-width) max-w-full py-6"
  />
</template>

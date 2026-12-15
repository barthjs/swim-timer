<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';

import FormModal from '@/components/form/FormModal.vue';
import { useEditDialog } from '@/composables/form/useEditDialog';
import { type FormErrorTarget, useFormValidation } from '@/composables/form/useFormValidation';
import { useSavedFilters } from '@/composables/table/useSavedFilters';
import { useConfirm } from '@/composables/ui/useConfirm';
import { FORM_VALIDATE_ON } from '@/lib/form/validation';
import {
  TABLE_SAVED_FILTER_NAME_MAX,
  type TableSavedFilter,
  type TableSavedFilterTarget,
} from '@/lib/table/savedFilters';

// The saved filters of a list behind a button. A click sets one, and its remove button drops it without asking,
// since saving it again takes a moment. A small dialog saves the current query under a name
// and asks before it replaces a saved filter with the same name.
const props = defineProps<{
  // Keeps the saved filters in the browser
  storageKey: string;
  target: TableSavedFilterTarget;
}>();

const { t } = useI18n();
const { confirm } = useConfirm();

const { items, canSave, isActive, has, save, remove, apply } = useSavedFilters(
  props.storageKey,
  () => props.target,
);

const menuOpen = ref(false);

/** Sets a saved filter on the list and closes the menu. */
function choose(savedFilter: TableSavedFilter): void {
  menuOpen.value = false;
  apply(savedFilter);
}

type FormState = { name: string };

const form = useTemplateRef<FormErrorTarget>('form');

const {
  open: dialogOpen,
  state,
  openCreate,
  save: saveName,
  saving,
} = useEditDialog<never, FormState, TableSavedFilter>({
  initial: () => ({
    name: '',
  }),
  create: async (current) => Promise.resolve(save(current.name)),
  form,
});

const { validate } = useFormValidation<FormState>(() => ({
  name: {
    required: 'required',
    max: TABLE_SAVED_FILTER_NAME_MAX,
  },
}));

/** Closes the menu and opens the dialog for the name. */
function openSave(): void {
  menuOpen.value = false;
  openCreate();
}

/** Saves the current query under the name, after asking when a saved filter already has it. */
async function submit(): Promise<void> {
  if (
    has(state.name) &&
    !(await confirm({
      title: t('table.savedFilters.replaceTitle'),
      description: t('table.savedFilters.replaceHint', {
        name: state.name,
      }),
      confirmLabel: t('table.savedFilters.replace'),
      color: 'warning',
    }))
  ) {
    return;
  }
  await saveName();
}
</script>

<template>
  <UPopover v-model:open="menuOpen">
    <UTooltip :text="t('table.savedFilters.title')">
      <UButton
        icon="i-lucide-bookmark"
        color="neutral"
        variant="outline"
        :aria-label="t('table.savedFilters.title')"
      />
    </UTooltip>

    <template #content>
      <div class="flex w-64 flex-col gap-1 p-1">
        <p v-if="items.length === 0" class="text-muted px-2 py-1.5 text-sm">
          {{ t('table.savedFilters.empty') }}
        </p>
        <ul v-else class="flex flex-col">
          <li v-for="entry in items" :key="entry.name" class="flex items-center gap-1">
            <UButton
              :label="entry.name"
              :trailing-icon="isActive(entry) ? 'i-lucide-check' : undefined"
              color="neutral"
              variant="ghost"
              :aria-pressed="isActive(entry)"
              class="min-w-0 flex-1"
              :ui="{
                label: 'truncate',
                trailingIcon: 'ms-auto',
              }"
              @click="choose(entry)"
            />
            <UTooltip :text="t('common.delete')">
              <UButton
                icon="i-lucide-trash-2"
                color="neutral"
                variant="ghost"
                :aria-label="
                  t('table.savedFilters.remove', {
                    name: entry.name,
                  })
                "
                @click="remove(entry.name)"
              />
            </UTooltip>
          </li>
        </ul>
        <USeparator />
        <UButton
          icon="i-lucide-bookmark-plus"
          :label="t('table.savedFilters.save')"
          color="neutral"
          variant="ghost"
          :disabled="!canSave"
          @click="openSave"
        />
      </div>
    </template>
  </UPopover>

  <FormModal
    v-model:open="dialogOpen"
    :title="t('table.savedFilters.saveTitle')"
    form-id="table-saved-filter-form"
    :submit-label="t('common.save')"
    :loading="saving"
  >
    <UForm
      id="table-saved-filter-form"
      ref="form"
      :validate-on="FORM_VALIDATE_ON"
      :state="state"
      :validate="validate"
      @submit="submit()"
    >
      <UFormField :label="t('fields.name')" name="name" required>
        <UInput v-model.trim="state.name" :maxlength="TABLE_SAVED_FILTER_NAME_MAX" class="w-full" />
      </UFormField>
    </UForm>
  </FormModal>
</template>

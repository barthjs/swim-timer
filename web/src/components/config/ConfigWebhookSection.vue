<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { WebhookEvent } from '@/api/types/webhook';
import ConfigFieldHint from '@/components/config/ConfigFieldHint.vue';
import ListField from '@/components/form/ListField.vue';
import WebhookTable from '@/components/webhook/WebhookTable.vue';
import { useConfigForm } from '@/composables/config/useConfigForm';
import { joinList, splitList } from '@/lib/form/list';
import type { WebhookEventOption } from '@/lib/webhook/webhook';

// The networks of the local network webhooks may reach, and the webhooks the live data is delivered to.
// The networks belong to the configuration and are saved with it, the webhooks are saved on their own.
const { t } = useI18n();
const { state, fieldProps } = useConfigForm();

// The configuration keeps the networks as a comma-separated list
const allowedNetworks = computed({
  get: () => splitList(state.webhook.allowedNetworks),
  set: (values: string[]) => {
    state.webhook.allowedNetworks = joinList(values);
  },
});

const webhookEvents = computed<WebhookEventOption[]>(() => [
  {
    value: WebhookEvent.HeatUpdated,
    label: t('pages.config.webhook.events.heatUpdated'),
    description: t('pages.config.webhook.events.heatUpdatedHint'),
  },
  {
    value: WebhookEvent.MeetReloaded,
    label: t('pages.config.webhook.events.meetReloaded'),
    description: t('pages.config.webhook.events.meetReloadedHint'),
  },
  {
    value: WebhookEvent.RecordSet,
    label: t('pages.config.webhook.events.recordSet'),
    description: t('pages.config.webhook.events.recordSetHint'),
  },
]);

/** Stops Enter in a field of the webhook table, which would submit the form of the configuration around it. */
function keepEnterInTable(event: KeyboardEvent): void {
  if (event.target instanceof HTMLInputElement) event.preventDefault();
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <UCard variant="subtle" class="shrink-0">
      <UFormField :label="t('fields.webhook.allowedNetworks')" name="webhook.allowedNetworks">
        <template #hint>
          <ConfigFieldHint
            path="webhook.allowedNetworks"
            :help="t('pages.config.webhook.allowedNetworksHint')"
          />
        </template>
        <ListField v-model="allowedNetworks" v-bind="fieldProps('webhook.allowedNetworks')" />
      </UFormField>
    </UCard>

    <div @keydown.enter="keepEnterInTable">
      <WebhookTable :events="webhookEvents" />
    </div>
  </div>
</template>

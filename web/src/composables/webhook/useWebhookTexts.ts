import { toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';

import type { WebhookDeliveryErrorCode } from '@/api/types/webhookDelivery';
import type { WebhookEventOption } from '@/lib/webhook/webhook';

const TEST_EVENT = 'webhook.test';

/** Translates the event names and the reasons of failed deliveries the server reports as codes. */
export function useWebhookTexts(events: MaybeRefOrGetter<WebhookEventOption[]>) {
  const { t } = useI18n();

  /** Returns the name of an event and fails for an event the interface does not know. */
  function eventLabel(event: string): string {
    if (event === TEST_EVENT) return t('webhook.test');
    const option = toValue(events).find((candidate) => candidate.value === event);
    if (!option) throw new Error(`webhooks: unknown event ${event}`);
    return option.label;
  }

  /** Describes a failed delivery by the reason it got no response, or by the status of the response. */
  function problem(
    errorCode: WebhookDeliveryErrorCode | '' | undefined,
    statusCode: number | undefined,
  ): string {
    if (errorCode) return t(`webhook.errors.${errorCode}`);
    return t('webhook.errors.status', {
      status: statusCode ?? 0,
    });
  }

  return {
    eventLabel,
    problem,
  };
}

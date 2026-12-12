<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';

import { useCopy } from '@/composables/ui/useCopy';

export type OverlayLink = {
  label: string;
  path: string;
  // The page that edits the overlay, if it has one
  editTo?: RouteLocationRaw;
};

// Lists overlay pages with their absolute URL for the browser source of the streaming software to copy, open, and edit.
// The overlays are a separate app (see overlay.ts), so they are linked by path instead of through the admin router.
const props = defineProps<{
  links: OverlayLink[];
}>();

const { t } = useI18n();
const { copy } = useCopy();

const rows = computed(() =>
  props.links.map((link) => ({
    label: link.label,
    url: new URL(link.path, window.location.origin).href,
    editTo: link.editTo,
  })),
);

/** Copies the URL of an overlay to the clipboard. */
async function copyUrl(url: string): Promise<void> {
  await copy(url, t('pages.dashboard.urlCopied'));
}
</script>

<template>
  <ul class="grid grid-cols-1 gap-2 sm:grid-cols-2">
    <li
      v-for="row in rows"
      :key="row.url"
      class="border-default hover:bg-elevated flex items-center gap-2 rounded-md border px-3 py-2 transition-colors"
    >
      <div class="min-w-0 flex-1">
        <p class="text-highlighted truncate text-sm font-medium">{{ row.label }}</p>
        <p class="text-muted truncate font-mono text-xs" :title="row.url">{{ row.url }}</p>
      </div>
      <UTooltip :text="t('pages.dashboard.copyUrl')">
        <UButton
          icon="i-lucide-copy"
          color="neutral"
          variant="ghost"
          size="sm"
          :aria-label="t('pages.dashboard.copyUrl')"
          @click="copyUrl(row.url)"
        />
      </UTooltip>
      <UTooltip :text="t('pages.dashboard.openUrl')">
        <UButton
          icon="i-lucide-external-link"
          color="neutral"
          variant="ghost"
          size="sm"
          :href="row.url"
          target="_blank"
          :aria-label="t('pages.dashboard.openUrl')"
        />
      </UTooltip>
      <UTooltip v-if="row.editTo" :text="t('pages.dashboard.editLayout')">
        <UButton
          icon="i-lucide-pencil"
          color="neutral"
          variant="ghost"
          size="sm"
          :to="row.editTo"
          :aria-label="t('pages.dashboard.editLayout')"
        />
      </UTooltip>
    </li>
  </ul>
</template>

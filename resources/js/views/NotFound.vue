<template>
  <div class="mt-20 flex justify-center">
    <!-- Show 404 message -->
    <Card
      style="width: 500px; max-width: 90vw"
      :pt="{ header: { class: 'flex justify-center' } }"
    >
      <template #header>
        <Badge
          severity="danger"
          class="-mt-8 flex h-16! w-16! items-center justify-center rounded-full"
        >
          <i class="fa-solid fa-unlink text-2xl text-white"></i>
        </Badge>
      </template>
      <template #content>
        <PageTitle :title="$t('app.error')" class="mb-4 text-center" />
        <p class="text-center text-lg">{{ $t("app.not_found") }}</p>
      </template>
    </Card>
  </div>
</template>
<script setup>
import { onMounted } from "vue";

import { HTTP_ERROR_NOT_FOUND } from "../constants/httpCustomErrorMessages.js";

import { useSettingsStore } from "../stores/settings";

const settingsStore = useSettingsStore();

onMounted(() => {
  if (window.opener) {
    window.opener.postMessage(
      {
        type: HTTP_ERROR_NOT_FOUND,
      },
      settingsStore.getSetting("general.base_url"),
    );
    window.opener.focus();
    window.close();
  }
});
</script>

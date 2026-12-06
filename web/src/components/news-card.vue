<template>
  <v-card>
    <v-card-title>{{ title }}</v-card-title>
    <v-fade-transition mode="out-in">
      <v-skeleton-loader v-if="loading" type="list-item-two-line@3" />
      <div v-else>
        <v-card-text class="pb-0">
          <empty-hint
            v-if="items.length === 0"
            :icon="mdiNewspaperRemove"
            class="py-2"
          >
            Keine Neuigkeiten verfügbar.
          </empty-hint>
          <div v-for="item in items" :key="item.link" class="py-1">
            <a
              :href="item.link"
              target="_blank"
              rel="noopener"
              class="text-high-emphasis text-decoration-none font-weight-medium"
            >
              {{ item.title }}
            </a>
            <div class="text-medium-emphasis">
              <v-chip
                v-for="department in item.departments"
                :key="department"
                :title="department"
                :prepend-icon="isOwn(department) ? mdiStar : undefined"
                size="x-small"
                class="mr-1"
              >
                {{ departmentLabel(department) }}
              </v-chip>
              {{ dayjs(item.date).format('DD.MM.') }} · {{ item.text }}
            </div>
          </div>
        </v-card-text>
        <v-card-actions>
          <v-btn
            :href="href"
            target="_blank"
            rel="noopener"
            :append-icon="mdiOpenInNew"
            variant="tonal"
            color="primary"
          >
            {{ hrefText }}
          </v-btn>
        </v-card-actions>
      </div>
    </v-fade-transition>
  </v-card>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { mdiNewspaperRemove, mdiOpenInNew, mdiStar } from '@mdi/js';
import dayjs from '../lib/dayjs';
import { apiGet } from '../lib/api';
import { departmentLabel, recentNews } from '../lib/news';
import { facultiesAt } from '../lib/locations';
import { useSplusStore } from '../stores/splus';
import { useUiStore } from '../stores/ui';
import type { NewsElement } from '../types';
import EmptyHint from './empty-hint.vue';

const props = defineProps<{
  title: string;
  selector: string;
  count: number;
  href: string;
  hrefText: string;
}>();

const splus = useSplusStore();
const ui = useUiStore();

const news = ref<NewsElement[]>([]);
const loading = ref(true);
const isOwn = (department: string) =>
  splus.savedFaculties.some((name) => department === `Fakultät ${name}`);

const items = computed(() =>
  recentNews(news.value, props.count, [
    ...splus.savedFaculties,
    ...facultiesAt(ui.location),
  ]),
);

onMounted(async () => {
  try {
    news.value =
      (await apiGet<NewsElement[]>(`/api/news/${props.selector}`)) ?? [];
  } catch (error) {
    console.error(
      'error during News API call',
      error instanceof Error ? error.message : error,
    );
  }
  loading.value = false;
});
</script>

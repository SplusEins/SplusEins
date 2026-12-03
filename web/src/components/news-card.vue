<template>
  <v-card>
    <v-card-title>Neuigkeiten</v-card-title>
    <v-fade-transition mode="out-in">
      <v-skeleton-loader v-if="loading" type="list-item-two-line@3" />
      <v-card-text v-else class="pb-3">
        <template v-for="(section, idx) in sections" :key="section.title">
          <v-divider v-if="idx > 0" class="my-3" />
          <div
            v-if="section.title"
            class="text-body-large font-weight-semibold"
          >
            {{ section.title }}
          </div>
          <div v-for="item in section.items" :key="item.link" class="py-1">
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
                v-for="department in item.departments?.length
                  ? item.departments
                  : section.fallbackDepartments"
                :key="department"
                :title="department"
                size="x-small"
                class="mr-1"
              >
                {{ departmentLabel(department) }}
              </v-chip>
              {{ dayjs(item.date).format('DD.MM.') }} · {{ item.text }}
            </div>
          </div>
        </template>
      </v-card-text>
    </v-fade-transition>
  </v-card>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import dayjs from '../lib/dayjs';
import { apiGet } from '../lib/api';
import { departmentLabel, recentNews } from '../lib/news';
import { useSplusStore } from '../stores/splus';
import type { NewsElement } from '../types';

/* emits the number of shown news, so that the page can hide the card */
const emit = defineEmits<{ loaded: [count: number] }>();

const splus = useSplusStore();

const ostfaliaNews = ref<NewsElement[]>([]);
const campus38News = ref<NewsElement[]>([]);
const loading = ref(true);

const sections = computed(() =>
  [
    {
      title: '',
      /* general news name no department on the Ostfalia website */
      fallbackDepartments: ['Ostfalia'],
      items: recentNews(
        ostfaliaNews.value,
        5,
        splus.savedFaculties.map((name) => `Fakultät ${name}`),
      ),
    },
    { title: 'Campus38 Magazin', items: recentNews(campus38News.value, 3) },
  ].filter(({ items }) => items.length > 0),
);

async function loadNews(selector: string): Promise<NewsElement[]> {
  try {
    return (await apiGet<NewsElement[]>(`/api/news/${selector}`)) ?? [];
  } catch (error) {
    console.error(
      'error during News API call',
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

onMounted(async () => {
  [ostfaliaNews.value, campus38News.value] = await Promise.all([
    loadNews('campus'),
    loadNews('campus38'),
  ]);
  loading.value = false;
  emit(
    'loaded',
    sections.value.reduce((count, { items }) => count + items.length, 0),
  );
});
</script>

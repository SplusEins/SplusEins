<template>
  <v-list v-model:opened="opened" :indent="16">
    <timetable-group
      v-for="group in own"
      :key="group.path"
      :path="group.path"
      :semesters="group.semesters"
      :open="rendered.has(group.path)"
    />

    <template v-if="others.length > 0">
      <v-divider class="my-2" />
      <v-list-subheader>Andere Standorte</v-list-subheader>
      <v-list-group v-for="other in others" :key="other.key" :value="other.key">
        <template #activator="{ props }">
          <v-list-item v-bind="props" :title="other.name">
            <template #prepend>
              <v-avatar
                variant="tonal"
                rounded="lg"
                class="text-label-large font-weight-bold"
              >
                {{ other.short }}
              </v-avatar>
            </template>
          </v-list-item>
        </template>
        <template v-if="rendered.has(other.key)">
          <timetable-group
            v-for="group in other.groups"
            :key="group.path"
            :path="group.path"
            :semesters="group.semesters"
            :open="rendered.has(group.path)"
          />
        </template>
      </v-list-group>
    </template>
  </v-list>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useSplusStore } from '../stores/splus';
import { useUiStore } from '../stores/ui';
import {
  LOCATIONS,
  locationOfFaculty,
  type LocationKey,
} from '../lib/locations';
import TimetableGroup from './timetable-group.vue';

const splus = useSplusStore();
const ui = useUiStore();

/* names of the opened groups */
const opened = ref<string[]>([]);
const rendered = ref(new Set<string>());
watch(opened, (paths) => paths.forEach((path) => rendered.value.add(path)));

const groups = computed(() =>
  Object.entries(splus.getTimetablesAsTree).map(([path, semesters]) => ({
    path,
    semesters,
    location: locationOfFaculty(
      Object.values(semesters)[0]?.[0]?.faculty ?? '',
    ),
  })),
);
const groupsAt = (key: LocationKey | null) =>
  groups.value.filter(({ location }) => location === key);

const own = computed(() => groupsAt(ui.location));
const others = computed(() =>
  LOCATIONS.filter(({ key }) => key !== ui.location)
    .map((location) => ({ ...location, groups: groupsAt(location.key) }))
    .filter(({ groups }) => groups.length > 0),
);
</script>

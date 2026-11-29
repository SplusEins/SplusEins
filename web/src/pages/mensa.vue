<template>
  <v-container max-width="1400">
    <v-menu v-if="mensa.selectedPlan">
      <template #activator="{ props }">
        <v-btn
          v-bind="props"
          variant="text"
          color="primary"
          rounded="xl"
          size="large"
          class="text-title-large px-2 ms-n2"
          :prepend-icon="mdiMapMarker"
          :append-icon="mdiMenuDown"
        >
          {{ mensa.selectedPlan.name }}
        </v-btn>
      </template>
      <v-list>
        <v-list-item
          v-for="plan in mensa.plans"
          :key="plan.key"
          :title="plan.name"
          :active="plan.key === mensa.selectedPlan.key"
          color="primary"
          @click="mensa.setLocation(plan.key)"
        />
      </v-list>
    </v-menu>

    <p
      v-if="mensa.selectedPlan"
      class="text-body-small text-medium-emphasis mt-3 mb-3"
    >
      Öffnungszeiten und Allergene beim
      <a
        :href="mensa.selectedPlan.url"
        target="_blank"
        class="text-primary font-weight-medium text-decoration-none text-no-wrap"
        >Studierendenwerk<v-icon
          :icon="mdiOpenInNew"
          size="x-small"
          class="ml-1"
      /></a>
    </p>

    <v-btn-toggle
      v-model="mensa.diet"
      mandatory
      divided
      variant="outlined"
      size="small"
      rounded="xl"
      color="primary"
      class="mb-6"
    >
      <v-btn v-for="option in DIETS" :key="option.value" :value="option.value">
        <template v-if="option.icon" #prepend>
          <v-icon
            :icon="option.icon.icon"
            :color="option.icon.color"
            :class="{ 'text-medium-emphasis': !option.icon.color }"
          />
        </template>
        {{ option.title }}
      </v-btn>
    </v-btn-toggle>

    <empty-hint
      v-if="mensa.plans && dayPlans.length === 0"
      :icon="mdiFoodOffOutline"
      class="py-4"
    >
      Aktuell sind keine Pläne verfügbar.
    </empty-hint>

    <div v-else class="days ga-3 pb-2" :class="{ 'days-row': mdAndUp }">
      <mensa-dayplan v-for="plan in dayPlans" :key="plan.date" :plan="plan" />
    </div>
  </v-container>
</template>

<script setup>
import { computed, onMounted } from 'vue';
import { useDisplay } from 'vuetify';
import {
  mdiFoodOffOutline,
  mdiMapMarker,
  mdiMenuDown,
  mdiOpenInNew,
} from '@mdi/js';
import { DIET_ICONS } from '../lib/mensa';
import { useMensaStore } from '../stores/mensa';
import MensaDayplan from '../components/mensa-dayplan.vue';
import EmptyHint from '../components/empty-hint.vue';

const DIETS = [
  { value: 'all', title: 'Alle' },
  { value: 'vegetarian', title: 'Vegetarisch', icon: DIET_ICONS.Vegetarisch },
  { value: 'vegan', title: 'Vegan', icon: DIET_ICONS.Vegan },
];

const mensa = useMensaStore();

onMounted(() => mensa.load());

const { mdAndUp } = useDisplay();

const dayPlans = computed(() => mensa.selectedPlan?.dayPlans ?? []);
</script>

<style scoped>
.days {
  display: grid;
  align-items: start;
}
/* desktop shows all days in one row and scrolls if they do not fit */
.days-row {
  grid-auto-flow: column;
  grid-auto-columns: minmax(220px, 1fr);
  overflow-x: auto;
}
</style>

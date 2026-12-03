<template>
  <v-container max-width="1440">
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
      v-if="dayPlans.length > 0"
      v-model="mensa.diet"
      mandatory
      divided
      variant="outlined"
      size="small"
      rounded="xl"
      color="primary"
      class="mb-6 bg-surface"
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

    <div
      v-else
      ref="row"
      class="days align-start ga-3 pb-2"
      :class="{
        'days-row overflow-x-auto': mdAndUp,
        'fade-left': mdAndUp && fade.left,
        'fade-right': mdAndUp && fade.right,
      }"
      @scroll.passive="updateFade"
    >
      <mensa-dayplan v-for="plan in dayPlans" :key="plan.date" :plan="plan" />
    </div>
  </v-container>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useDisplay } from 'vuetify';
import {
  mdiFoodOffOutline,
  mdiMapMarker,
  mdiMenuDown,
  mdiOpenInNew,
} from '@mdi/js';
import { DIET_ICONS, type Diet } from '../lib/mensa';
import { useMensaStore } from '../stores/mensa';
import MensaDayplan from '../components/mensa-dayplan.vue';
import EmptyHint from '../components/empty-hint.vue';

const DIETS: {
  value: Diet;
  title: string;
  icon?: { icon: string; color: string };
}[] = [
  { value: 'all', title: 'Alle' },
  { value: 'vegetarian', title: 'Vegetarisch', icon: DIET_ICONS.Vegetarisch },
  { value: 'vegan', title: 'Vegan', icon: DIET_ICONS.Vegan },
];

const mensa = useMensaStore();

onMounted(() => mensa.load());

const { mdAndUp } = useDisplay();

const dayPlans = computed(() => mensa.selectedPlan?.dayPlans ?? []);

/* fade the edges of the row while there are more days to scroll to */
const row = ref<HTMLElement | null>(null);
const fade = ref({ left: false, right: false });
function updateFade() {
  const el = row.value;
  fade.value = {
    left: !!el && el.scrollLeft > 1,
    right: !!el && el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
  };
}
const resizeObserver = new ResizeObserver(updateFade);
watch(row, (el, old) => {
  if (old) resizeObserver.unobserve(old);
  if (el) resizeObserver.observe(el);
});
watch([dayPlans, mdAndUp], () => nextTick(updateFade));
onUnmounted(() => resizeObserver.disconnect());
</script>

<style scoped>
.days {
  display: grid;
}
/* desktop shows all days in one row and scrolls if they do not fit */
.days-row {
  grid-auto-flow: column;
  grid-auto-columns: minmax(220px, 1fr);
  mask-image: linear-gradient(
    to right,
    transparent,
    black var(--fade-left, 0px),
    black calc(100% - var(--fade-right, 0px)),
    transparent
  );
}
.fade-left {
  --fade-left: 48px;
}
.fade-right {
  --fade-right: 48px;
}
/* a visible scrollbar, also where scrollbars are usually hidden */
.days-row::-webkit-scrollbar {
  height: 10px;
}
.days-row::-webkit-scrollbar-track {
  background: rgba(var(--v-theme-on-surface), 0.06);
  border-radius: 5px;
}
.days-row::-webkit-scrollbar-thumb {
  background: rgba(var(--v-theme-on-surface), 0.35);
  border-radius: 5px;
}
.days-row::-webkit-scrollbar-thumb:hover {
  background: rgba(var(--v-theme-on-surface), 0.5);
}
@supports not selector(::-webkit-scrollbar) {
  .days-row {
    scrollbar-color: rgba(var(--v-theme-on-surface), 0.35)
      rgba(var(--v-theme-on-surface), 0.06);
  }
}
</style>

<template>
  <v-card>
    <v-card-title class="d-flex align-center">
      <div class="text-wrap mr-1">
        {{ mensa.selectedPlan?.name ?? 'Mensa' }}
      </div>
      <v-btn
        v-if="(mensa.plans?.length ?? 0) > 1"
        v-tooltip:end="'Mensa auswählen'"
        :icon="mdiMenuDown"
        variant="text"
        density="compact"
        aria-label="Mensa auswählen"
        @click="dialogOpen = true"
      />
    </v-card-title>
    <v-fade-transition mode="out-in">
      <v-skeleton-loader
        v-if="mensa.plans === null"
        type="list-item-two-line@2"
      />
      <div v-else>
        <v-card-text class="pb-0">
          <div class="text-body-large font-weight-semibold">
            {{ mensa.nextPlanDay }}
          </div>
          <div
            v-if="DIET_NOTES[mensa.diet]"
            class="text-body-small text-medium-emphasis"
          >
            {{ DIET_NOTES[mensa.diet] }}
          </div>
          <template v-if="mensaMenus.length > 0">
            <div v-for="(item, idx) in mensaMenus" :key="idx" class="py-2">
              <div class="text-body-small text-medium-emphasis">
                {{ item.lane }}
              </div>
              <div class="d-flex ga-4">
                <div class="flex-1-1">{{ item.title }}</div>
                <div class="font-weight-medium tabular-nums">
                  {{ item.price }}
                </div>
              </div>
              <div
                v-if="item.sides"
                class="text-body-small text-medium-emphasis"
              >
                {{ item.sides }}
              </div>
            </div>
          </template>
          <empty-hint v-else :icon="mdiFoodOffOutline" class="py-2">
            Kein Menü verfügbar.
          </empty-hint>
        </v-card-text>
        <v-card-actions>
          <v-btn
            to="/mensa"
            :append-icon="mdiChevronRight"
            variant="tonal"
            color="primary"
          >
            Speiseplan
          </v-btn>
        </v-card-actions>
      </div>
    </v-fade-transition>
    <select-dialog
      v-model:open="dialogOpen"
      :selected="mensa.selectedPlan"
      :items="mensa.plans ?? []"
      :item-title="(plan) => plan.name"
      title="Standort auswählen"
      @update:selected="(plan) => plan && mensa.setLocation(plan.key)"
    />
  </v-card>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { mdiChevronRight, mdiFoodOffOutline, mdiMenuDown } from '@mdi/js';
import { useMensaStore } from '../stores/mensa';
import {
  formatPrice,
  isMainDish,
  matchesDiet,
  splitMealName,
} from '../lib/mensa';
import type { Diet } from '../lib/mensa';
import SelectDialog from './select-dialog.vue';
import EmptyHint from './empty-hint.vue';

const DIET_NOTES: Partial<Record<Diet, string>> = {
  vegetarian: 'Nur vegetarisch',
  vegan: 'Nur vegan',
};

const mensa = useMensaStore();
const dialogOpen = ref(false);

const mensaMenus = computed(() =>
  mensa.getNextAvailablePlan.meals
    .filter(
      (meal) =>
        isMainDish(meal.lane) && matchesDiet(mensa.diet, meal.categories),
    )
    .map((meal) => ({
      lane: meal.lane,
      price: formatPrice(meal.price.student),
      ...splitMealName(meal.name),
    })),
);
</script>

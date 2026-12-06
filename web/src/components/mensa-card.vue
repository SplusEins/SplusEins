<template>
  <v-card>
    <v-card-title>
      {{ mensa.selectedPlan?.name ?? 'Mensa' }}
    </v-card-title>
    <v-fade-transition mode="out-in">
      <v-skeleton-loader
        v-if="mensa.plans === null"
        type="list-item-two-line@2"
      />
      <div v-else>
        <v-card-text class="pt-1 pb-0">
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
  </v-card>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { mdiChevronRight, mdiFoodOffOutline } from '@mdi/js';
import { useMensaStore } from '../stores/mensa';
import {
  formatPrice,
  isMainDish,
  matchesDiet,
  splitMealName,
} from '../lib/mensa';
import type { Diet } from '../lib/mensa';
import EmptyHint from './empty-hint.vue';

const DIET_NOTES: Partial<Record<Diet, string>> = {
  vegetarian: 'Nur vegetarisch',
  vegan: 'Nur vegan',
};

const mensa = useMensaStore();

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

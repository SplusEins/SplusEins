import { defineStore } from 'pinia';
import { apiGet } from '../lib/api';
import { LOCATIONS, type LocationKey } from '../lib/locations';
import { useUiStore } from './ui';
import type { BusDepartures } from '../types';

export const useBusStore = defineStore('bus', {
  state: () => ({
    /**
     * departures of the user's location, null until loaded
     */
    departures: null as BusDepartures | null,
    failed: false,
  }),
  getters: {
    location(): LocationKey {
      return useUiStore().location ?? LOCATIONS[0].key;
    },
  },
  actions: {
    async load() {
      try {
        this.departures = await apiGet<BusDepartures>(
          `/api/bus/${this.location}`,
        );
        this.failed = false;
      } catch (error) {
        // keep departures which were loaded earlier, they show when they were updated
        console.error(
          'could not load Busplan',
          error instanceof Error ? error.message : error,
        );
        this.failed = true;
      }
    },
  },
});

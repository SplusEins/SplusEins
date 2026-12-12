import { defineStore } from 'pinia';
import { apiGet } from '../lib/api';
import { LOCATIONS, type LocationKey } from '../lib/locations';
import { useUiStore } from './ui';
import type { BusDepartures } from '../types';

let request: AbortController | undefined;

export const useBusStore = defineStore('bus', {
  state: () => ({
    /**
     * departures of the user's location, null until loaded
     */
    departures: null as BusDepartures | null,
    failed: false,
    /**
     * index of the stop shown on small screens
     */
    shownStop: 0,
  }),
  getters: {
    location(): LocationKey {
      return useUiStore().location ?? LOCATIONS[0].key;
    },
  },
  actions: {
    async load() {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      try {
        const departures = await apiGet<BusDepartures>(
          `/api/bus/${this.location}`,
          signal,
        );
        // e.g. the user switched the location before the response arrived
        if (signal.aborted) return;
        this.departures = departures;
        this.failed = false;
      } catch (error) {
        if (signal.aborted) return;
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

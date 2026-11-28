import { defineStore } from 'pinia';
import { apiGet } from '../lib/api';
import type { BusDepartures } from '../types';

export const useBusStore = defineStore('bus', {
  state: () => ({
    departures: null as BusDepartures['departures'] | null,
    lastUpdated: null as number | null,
    failed: false,
  }),
  actions: {
    async load() {
      try {
        const data = await apiGet<BusDepartures>('/api/bus');
        this.departures = data?.departures ?? null;
        this.lastUpdated = data?.lastUpdated ?? null;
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

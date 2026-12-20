import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useBusStore } from '../../src/stores/bus';
import { useUiStore } from '../../src/stores/ui';
import { stubFetch } from '../helpers';

/* answers like the API, with the location as the name of the stop */
const stubApi = (status = 200) =>
  stubFetch((url) =>
    status === 200
      ? Response.json({
          stops: [{ name: url.split('/').pop(), departures: [] }],
          lastUpdated: 1,
        })
      : new Response('', { status }),
  );

describe('bus store', () => {
  let bus: ReturnType<typeof useBusStore>;

  beforeEach(() => {
    setActivePinia(createPinia());
    bus = useBusStore();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('loads the departures of the user location, else of the first one', async () => {
    const fetch = stubApi();
    await bus.load();
    useUiStore().setLocation('sz');
    await bus.load();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/bus/wf',
      '/api/bus/sz',
    ]);
    expect(bus.departures?.stops[0]?.name).toBe('sz');
  });

  it('keeps the departures loaded earlier if a refresh fails', async () => {
    stubApi();
    await bus.load();
    stubApi(500);
    await bus.load();
    expect(bus.failed).toBe(true);
    expect(bus.departures?.stops[0]?.name).toBe('wf');
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../App.ts';
import type { BusDepartures } from '@spluseins/shared/api.ts';

const journeys = vi.hoisted(() => vi.fn());
vi.mock('@motis-project/motis-fptf-client', () => ({
  createClient: () => ({ journeys }),
}));

const app = createApp();

const SUDERBURG = 'de-DELFI_de:03360:88937';
const UELZEN = 'de-DELFI_de:03360:92160';

const at = (time: string) => `2026-12-01T${time}:00+01:00`;
const ride = (
  line: string,
  departure: string,
  arrival: string,
  mode = 'bus',
) => ({
  origin: { name: 'Haltestelle' },
  destination: { name: 'Ziel' },
  departure: at(departure),
  arrival: at(arrival),
  line: { name: line, mode },
});
const walk = (from: string, to: string) => ({
  origin: { name: from },
  destination: { name: to },
  departure: at('07:00'),
  arrival: at('07:05'),
  walking: true,
});
const answer = (...journeys: object[][]) => ({
  journeys: journeys.map((legs) => ({ legs })),
});

async function departuresOf(location: string) {
  const response = await request(app).get(`/api/bus/${location}`).expect(200);
  expect(response.headers['cache-control']).toBe('no-cache');
  return response.body as BusDepartures;
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  journeys.mockReset();
});

describe('bus', () => {
  it('groups the departures by the stop they leave from', async () => {
    journeys.mockImplementation((from: string, to: string) => {
      const time =
        from !== SUDERBURG ? '07:00' : to === UELZEN ? '07:40' : '07:20';
      return Promise.resolve(
        answer([ride('RE2 (82812)', time, '08:00', 'train')]),
      );
    });
    const data = await departuresOf('sud');
    expect(
      data.stops.map(({ name, departures }) => [
        name,
        departures.map(({ date, to }) => `${date.slice(11, 16)} ${to}`),
      ]),
    ).toEqual([
      ['Suderburg', ['07:20 Hannover Hbf', '07:40 Uelzen']],
      ['Uelzen', ['07:00 Suderburg']],
      ['Hannover Hbf', ['07:00 Suderburg']],
    ]);
    expect(data.stops[0]?.departures[0]).toEqual({
      date: at('07:20'),
      delay: null,
      arrival: at('08:00'),
      line: 'RE2',
      mode: 'train',
      to: 'Hannover Hbf',
    });
  });

  it('shows only direct rides', async () => {
    journeys.mockResolvedValue(
      answer(
        [ride('Bus 740', '07:31', '07:39')],
        [ride('RE3', '07:40', '07:48'), ride('7040', '07:50', '08:00')],
        [walk('Bahnhof', 'Ziel')],
        // walks longer than it rides
        [ride('421', '07:20', '07:21'), walk('Ziel', 'Exer')],
        [{ ...ride('793', '08:31', '08:39'), cancelled: true }],
        // on demand
        [ride('Flexo', '07:24', '07:44')],
      ),
    );
    const data = await departuresOf('wf');
    expect(data.stops[0]?.departures.map(({ line }) => line)).toEqual(['740']);
  });

  it('names the stops one walks to or from, but not a change of platform', async () => {
    journeys.mockResolvedValue(
      answer(
        [
          walk('Bahnhof', 'Haltestelle'),
          { ...ride('612', '07:10', '07:30'), departureDelay: 960 },
          walk('Ziel', 'Campus'),
        ],
        [
          walk('Haltestelle', 'Haltestelle'),
          ride('614', '07:40', '08:00'),
          walk('Ziel', 'Ziel'),
        ],
      ),
    );
    const data = await departuresOf('sz');
    expect(
      data.stops[0]?.departures.map(({ line, delay, stop, exitStop }) => [
        line,
        delay,
        stop,
        exitStop,
      ]),
    ).toEqual([
      ['612', 16, 'Haltestelle', 'Ziel'],
      ['614', null, undefined, undefined],
    ]);
  });

  it('answers 404 for an unknown location', async () => {
    await request(app).get('/api/bus/xyz').expect(404);
    expect(journeys).not.toHaveBeenCalled();
  });

  it('fails if Transitous is not available', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    journeys.mockRejectedValue(new Error('fetch failed'));
    await request(app).get('/api/bus/sz').expect(500);
  });
});

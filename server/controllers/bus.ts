import express from 'express';
import { config } from '../config.ts';
import { cached } from '../lib/cache.ts';
import type {
  BusDeparture,
  BusDepartures,
  BusStop,
} from '@spluseins/shared/api.ts';
import { BUS_LOCATIONS, type Stop } from '../assets/busLocations.ts';

import type { Journey, Leg } from '@motis-project/motis-fptf-client';
import { createClient } from '@motis-project/motis-fptf-client';
import { profile } from '@motis-project/motis-fptf-client/p/transitous/index.js';

// create a client with Transitous profile (disable station enrichment to avoid import/path issues with db-hafas-stations)
const motisClient = createClient(
  profile,
  'spluseins.de/team@spluseins.de/30.11.26',
  { enrichStations: false },
); // in case of changes, adjust the version date accordingly

const CACHE_SECONDS = config.busCacheSeconds;

const router = express.Router();

// e.g. 'Bus 420' => '420', 'RE2 (82812)' => 'RE2'
const lineName = (name: string) =>
  name.replace(/^Bus /, '').replace(/ \(\d+\)$/, '');

// Flexo is an on-demand bus which has to be booked
const ON_DEMAND = ['Flexo'];
const RESULTS = 5;

/* the stop of the ride if one walks there, not only to another platform */
function walkedToStop(walk: Leg | undefined, ride: Leg) {
  return walk?.walking && walk.origin?.name !== ride.origin?.name
    ? ride.origin?.name
    : undefined;
}

/* the stop to get off if one walks on from there */
function walkedFromStop(walk: Leg | undefined, ride: Leg) {
  return walk?.walking && walk.destination?.name !== ride.destination?.name
    ? ride.destination?.name
    : undefined;
}

const duration = ({ departure, arrival }: Leg) =>
  departure && arrival ? Date.parse(arrival) - Date.parse(departure) : 0;

/* only direct rides, walks between platforms or to a stop nearby are fine,
   but not if one walks longer than one rides */
function toDeparture({ legs }: Journey, to: string): BusDeparture | undefined {
  const rides = legs.filter((leg) => !leg.walking && leg.line);
  const [ride] = rides;
  const [first] = legs;
  const last = legs.at(-1);
  const arrival = last?.arrival;
  const walk = legs
    .filter((leg) => leg.walking)
    .reduce((sum, leg) => sum + duration(leg), 0);
  if (
    rides.length !== 1 ||
    !ride?.line ||
    ON_DEMAND.includes(ride.line.name) ||
    ride.cancelled ||
    !ride.departure ||
    !arrival ||
    walk > duration(ride)
  ) {
    return undefined;
  }
  return {
    date: ride.departure,
    delay:
      typeof ride.departureDelay === 'number'
        ? Math.round(ride.departureDelay / 60)
        : null,
    arrival,
    line: lineName(ride.line.name),
    mode: ride.line.mode ?? 'bus',
    to,
    stop: walkedToStop(first, ride),
    exitStop: walkedFromStop(last, ride),
  };
}

const byDate = (a: BusDeparture, b: BusDeparture) =>
  Date.parse(a.date) - Date.parse(b.date);

async function loadDepartures(from: Stop, to: Stop): Promise<BusDeparture[]> {
  const { journeys } = await motisClient.journeys(from.id, to.id, {
    // more than needed, because on-demand and cancelled rides are filtered
    results: 2 * RESULTS,
    transfers: 0,
    language: 'de',
    startWithWalking: false,
  });
  return journeys
    .flatMap((journey) => toDeparture(journey, to.name) ?? [])
    .sort(byDate)
    .slice(0, RESULTS);
}

/* departures from one stop to each destination, like the board at the stop */
async function loadStop(from: Stop, destinations: Stop[]): Promise<BusStop> {
  const departures: BusDeparture[] = [];
  // one request after the other, Transitous answers 429 to parallel ones
  for (const to of destinations) {
    departures.push(...(await loadDepartures(from, to)));
  }
  return { name: from.name, departures: departures.sort(byDate) };
}

/**
 * GET /api/bus/:location (wf, wob, sz, sud)
 * Next direct rides from the campus to each destination and back (assets/busLocations.ts).
 * Find the id of a stop with https://api.transitous.org/api/v1/geocode?text=NAME&type=STOP
 */
router.get('/:location', async (req, res, next) => {
  const location = BUS_LOCATIONS.find(({ key }) => key === req.params.location);
  if (!location) {
    res.status(404).send('Standort existiert nicht');
    return;
  }

  try {
    const data = await cached(
      `bus-v2-${location.key}`,
      CACHE_SECONDS,
      async (): Promise<BusDepartures> => {
        console.log(`bus cache miss for key bus-${location.key}`);
        const { campus, destinations } = location;
        const stops = [await loadStop(campus, destinations)];
        for (const destination of destinations) {
          stops.push(await loadStop(destination, [campus]));
        }
        return { stops, lastUpdated: Date.now() };
      },
    );

    // departures change every minute; the file cache above still applies
    res.set('Cache-Control', 'no-cache');
    res.json(data);
  } catch (error) {
    next(error);
  }
});

export default router;

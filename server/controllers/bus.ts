import express from 'express';
import { config } from '../config.ts';
import { cached } from '../lib/cache.ts';
import type { BusDepartures } from '../model/api.ts';

import type { Journey } from '@motis-project/motis-fptf-client';
import { createClient } from '@motis-project/motis-fptf-client';
import { profile } from '@motis-project/motis-fptf-client/p/transitous/index.js';

// create a client with Transitous profile (disable station enrichment to avoid import/path issues with db-hafas-stations)
const motisClient = createClient(
  profile,
  'spluseins.de/team@spluseins.de/05.11.25',
  { enrichStations: false },
); // in case of changes, adjust the version date accordingly

const CACHE_SECONDS = config.busCacheSeconds;

const router = express.Router();

router.get('/', async (req, res, next) => {
  const motisOpts = {
    results: 5,
    language: 'de',
    startWithWalking: false,
  };

  const exer = 'de-DELFI_de:03158:599:0:1'; // await motisClient.locations('Wolfenbüttel Exer Süd')
  const fh = 'de-DELFI_de:03158:598:0:1';

  try {
    const data = await cached(
      'bus',
      CACHE_SECONDS,
      async (): Promise<BusDepartures> => {
        console.log('bus cache miss for key bus');

        const [exerToFh, fhToExer] = await Promise.all([
          motisClient.journeys(exer, fh, motisOpts),
          motisClient.journeys(fh, exer, motisOpts),
        ]);
        const extractDateAndLine = (journeys: Journey[]) =>
          journeys
            .map(({ legs }) => legs)
            // only direct connections
            .flatMap((legs) => (legs.length === 1 ? legs : []))
            // walking-only journeys have no line
            .flatMap((leg) =>
              leg.line?.name
                ? [
                    {
                      date: leg.departure,
                      line: leg.line.name.replace('Bus ', ''),
                    },
                  ]
                : [],
            )
            .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

        return {
          departures: {
            exerToFh: extractDateAndLine(exerToFh.journeys),
            fhToExer: extractDateAndLine(fhToExer.journeys),
          },
          lastUpdated: Date.now(),
        };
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

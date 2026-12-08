import express from 'express';
import { BROWSER_CACHE } from '../lib/browserCache.ts';

import { getEvents } from '../lib/events.ts';
import { parseSources } from '../lib/timetables.ts';

const router = express.Router();

/**
 * Get the events of the whole semester of one or more timetables
 *
 * @param sources Comma-separated timetable ids, each optionally with
 * the courses to leave out ('id!a.b') or the only ones to show ('id:a.b')
 * @return Events
 */
router.get('/:sources', async (req, res, next) => {
  const sources = parseSources(req.params.sources);

  if (sources.length === 0) {
    res.set('Cache-Control', BROWSER_CACHE);
    res.status(404).send('Stundenplan existiert nicht');
    return;
  }

  try {
    const response = await getEvents(sources);
    res.set('Cache-Control', BROWSER_CACHE);
    res.json(response);
  } catch (error) {
    next(error);
  }
});

export default router;

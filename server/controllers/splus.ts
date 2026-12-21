import express from 'express';
import { BROWSER_CACHE } from '../lib/browserCache.ts';

import { getEvents } from '../lib/SplusApi.ts';
import { findTimetables, splitList } from '../lib/timetables.ts';

const router = express.Router();

/**
 * Get the events of the whole semester of one or more timetables
 *
 * @param timetables Comma-separated list of timetable IDs
 * @param courses Comma-separated list of course IDs, all if left out
 * @return Events
 */
router.get('/:timetables{/:courses}', async (req, res, next) => {
  const timetables = findTimetables(req.params.timetables);

  if (timetables.length === 0) {
    res.set('Cache-Control', BROWSER_CACHE);
    res.status(404).send('Stundenplan existiert nicht');
    return;
  }

  try {
    const response = await getEvents(timetables, splitList(req.params.courses));
    res.set('Cache-Control', BROWSER_CACHE);
    res.json(response);
  } catch (error) {
    next(error);
  }
});

export default router;

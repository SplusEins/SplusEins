import express from 'express';
import { BROWSER_CACHE } from '../lib/browserCache.ts';

import { getEvents, getUniqueEvents } from '../lib/SplusApi.ts';
import { findTimetables, splitList } from '../lib/timetables.ts';

const router = express.Router();

/**
 * Get unique lectures for given timetable id
 *
 * @param timetable id
 * @return Array of unique events
 */
router.get('/:timetable/lectures', async (req, res, next) => {
  const [timetable] = findTimetables(req.params.timetable);

  if (!timetable) {
    res.set('Cache-Control', BROWSER_CACHE);
    res.sendStatus(404);
    return;
  }

  try {
    const events = await getUniqueEvents(timetable);
    res.set('Cache-Control', BROWSER_CACHE);
    res.json(events);
  } catch (error) {
    next(error);
  }
});

/**
 * Get the events of the whole semester of one or more timetables
 *
 * @param timetables Comma-separated list of timetable IDs
 * @param lectures Comma-separated list of lecture title IDs, all if left out
 * @return Events
 */
router.get('/:timetables{/:lectures}', async (req, res, next) => {
  const timetables = findTimetables(req.params.timetables);

  if (timetables.length === 0) {
    res.set('Cache-Control', BROWSER_CACHE);
    res.status(404).send('Stundenplan existiert nicht');
    return;
  }

  try {
    const response = await getEvents(
      timetables,
      splitList(req.params.lectures),
    );
    res.set('Cache-Control', BROWSER_CACHE);
    res.json(response);
  } catch (error) {
    next(error);
  }
});

export default router;

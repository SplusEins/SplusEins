import express from 'express';
import { BROWSER_CACHE } from '../lib/browserCache.ts';

import { getEvents } from '../lib/events.ts';
import { parseSources } from '../lib/timetables.ts';

const router = express.Router();

/**
 * GET /api/events/:sources, e.g. /api/events/informatik-1!D123A,informatik-wpf:GA31R.KX7P2
 * Events of the whole semester of comma-separated timetable ids (shared/timetables.json), each optionally
 * with the course ids to leave out (`id!a.b`) or the only ones to show (`id:a.b`). Unknown ids are ignored.
 * An event in several plans is returned once, `sources` lists them.
 * New or moved events of the next two weeks carry `change` until they start (lib/changes.ts),
 * cancelled ones stay with `change: 'cancelled'`.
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

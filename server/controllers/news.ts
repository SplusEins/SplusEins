import express from 'express';
import { BROWSER_CACHE } from '../lib/browserCache.ts';
import RSS from 'rss';
import { getNews } from '../lib/NewsApi.ts';
import { shortHash } from '../lib/shortHash.ts';
import type { NewsElement } from '@spluseins/shared/api.ts';

const router = express.Router();

const MAX_NEWS_ITEMS = 100;

/**
 * GET /api/news/:newstypes?limit=N, or /api/news/:newstypes.rss for an RSS feed
 * Newest first, at most 100. Comma-separated sources: `campus` (central ostfalia.de news),
 * `campus38`, or a faculty letter (see FACULTIES in lib/NewsApi.ts) for the central news naming it.
 * Unknown sources answer 404.
 */
router.get('/:newstypes{.:ext}', async (req, res) => {
  const newstypes = req.params.newstypes.split(',');
  const { limit: limitParam } = req.query;
  let limit =
    (typeof limitParam === 'string' && parseInt(limitParam)) || MAX_NEWS_ITEMS;
  if (limit > MAX_NEWS_ITEMS) limit = MAX_NEWS_ITEMS;
  let news: NewsElement[];
  try {
    news = await getNews(newstypes, limit);
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    console.log(`Error while fetching news: ${error.message}`);
    return res.status(404).send(error.message);
  }
  res.set('Cache-Control', BROWSER_CACHE);
  if (req.params.ext !== 'rss') {
    // Normal request, send news as JSON
    return res.json(news);
  } else {
    // Request ends with .rss, create and send RSS feed
    const hostUrl = `${req.protocol}://${String(req.get('host'))}`;
    const feed = new RSS({
      title: `SplusEins news feed (for ${req.params.newstypes})`,
      feed_url: hostUrl + req.originalUrl,
      site_url: hostUrl,
    });
    // Map news items to rss feed items
    news
      .map((newsEl: NewsElement) => ({
        title: newsEl.title,
        description: newsEl.text,
        url: newsEl.link,
        categories: newsEl.source ? [newsEl.source] : [],
        date: newsEl.date ?? new Date(),
        // String() keeps the guids of items without a date as they were
        guid: shortHash(newsEl.title + String(newsEl.date), 8),
      }))
      .forEach((feedItem) => feed.item(feedItem));
    res.set('Content-Type', 'application/rss+xml');
    return res.send(feed.xml());
  }
});

export default router;

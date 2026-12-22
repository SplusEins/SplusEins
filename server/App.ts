import type { ErrorRequestHandler } from 'express';
import express from 'express';
import cors from 'cors';
import eventsController from './controllers/events.ts';
import mensaController from './controllers/mensa.ts';
import newsController from './controllers/news.ts';
import icsController from './controllers/ics.ts';
import busController from './controllers/bus.ts';
import { SkedError } from './lib/SkedApi.ts';
import { isRecord } from './lib/isRecord.ts';

export function createApp(): express.Application {
  const app = express();
  app.use(cors());
  app.use('/api/events', eventsController);
  app.use('/api/mensa', mensaController);
  app.use('/api/news', newsController);
  app.use('/api/ics', icsController);
  app.use('/api/bus', busController);

  // express default route handler => 404
  app.use(function (req, res) {
    return res.status(404).type('txt').send('Invalid API called');
  });
  // Any unhandled server error => 500
  // the details are only logged, they may contain internal information
  const handleError: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    } // already handled
    if (err instanceof SkedError) {
      if (err.status === 404) {
        res
          .status(404)
          .type('txt')
          .send('Stundenplan nicht bei Ostfalia verfügbar');
        return;
      }
      if (err.status === 401 || err.status === 403) {
        res
          .status(500)
          .type('txt')
          .send(
            "Server Error: Can't authenticate to Sked. Please inform the SplusEins administrator.",
          );
        return;
      }
      if (err.status >= 500) {
        res
          .status(502)
          .type('txt')
          .send(`Ostfalia-Server hat Probleme: ${err.message}`);
        return;
      }
    } else if (
      isRecord(err) &&
      typeof err.status === 'number' &&
      err.status < 500
    ) {
      // a 4xx from Express, e.g. a malformed URL from a bot: nothing to log
      res.sendStatus(err.status);
      return;
    }
    console.error(err);
    res
      .status(500)
      .type('txt')
      .send('A server error occured. Please inform team@spluseins.de.');
  };
  app.use(handleError);
  return app;
}

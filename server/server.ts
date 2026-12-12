import App from './App.ts';
import { config } from './config.ts';
import { startCacheCleanup } from './lib/cache.ts';

startCacheCleanup();

new App(config.apiPrefix).app.listen(config.port, config.host, () => {
  console.log(`listening on host ${config.host} and port ${config.port}`);
});

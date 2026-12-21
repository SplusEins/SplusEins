import { createApp } from './App.ts';
import { config } from './config.ts';
import { startCacheCleanup } from './lib/cache.ts';

startCacheCleanup();

createApp().listen(config.port, config.host, () => {
  console.log(`listening on host ${config.host} and port ${config.port}`);
});

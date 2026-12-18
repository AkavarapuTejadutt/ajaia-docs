import { createApp } from './app.js';
import { config } from './config.js';

const { app } = createApp(config.dbPath);

app.listen(config.port, () => {
  console.log(`Ajaia Docs server listening on http://localhost:${config.port}`);
});

import { createApp } from './app';
import { loadConfig, loadEnvFile } from './config/env';
import { buildContainer } from './container';
import { disconnectPrisma } from './infrastructure/db/prismaClient';

// El procesamiento de video es síncrono en esta fase: se amplía el timeout.
const REQUEST_TIMEOUT_MS = 15 * 60 * 1000;

function start(): void {
  loadEnvFile();
  const config = loadConfig();
  const app = createApp({ useCases: buildContainer(config), corsOrigin: config.corsOrigin });

  const server = app.listen(config.port, () => {
    console.log(`API escuchando en http://localhost:${config.port}/api/v1`);
    console.log(`Swagger UI en http://localhost:${config.port}/api-docs`);
  });
  server.requestTimeout = REQUEST_TIMEOUT_MS;

  const shutdown = (signal: NodeJS.Signals): void => {
    console.log(`${signal} recibido, cerrando servidor...`);
    server.close(() => {
      void disconnectPrisma().finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();

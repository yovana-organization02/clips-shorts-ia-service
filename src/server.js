'use strict';

const { loadConfig, loadEnvFile } = require('./config/env');
const { buildContainer } = require('./container');
const { createApp } = require('./app');
const { disconnectPrisma } = require('./infrastructure/db/prismaClient');

// El procesamiento de video es síncrono en esta fase: se amplía el timeout.
const REQUEST_TIMEOUT_MS = 15 * 60 * 1000;

function start() {
  loadEnvFile();
  const config = loadConfig(process.env, { strict: true });
  const app = createApp({ useCases: buildContainer(config), corsOrigin: config.corsOrigin });

  const server = app.listen(config.port, () => {
    console.log(`API escuchando en http://localhost:${config.port}/api/v1`);
    console.log(`Swagger UI en http://localhost:${config.port}/api-docs`);
  });
  server.requestTimeout = REQUEST_TIMEOUT_MS;

  const shutdown = (signal) => {
    console.log(`${signal} recibido, cerrando servidor...`);
    server.close(async () => {
      await disconnectPrisma();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();

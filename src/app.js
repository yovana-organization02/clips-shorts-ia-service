'use strict';

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yaml');

const UploadController = require('./interfaces/http/controllers/UploadController');
const ClipController = require('./interfaces/http/controllers/ClipController');
const buildUploadRoutes = require('./interfaces/http/routes/upload.routes');
const buildClipRoutes = require('./interfaces/http/routes/clip.routes');
const { errorHandler, notFoundHandler } = require('./interfaces/http/middlewares/errorHandler');

const SWAGGER_PATH = path.join(__dirname, 'interfaces/docs/swagger.yaml');
const API_PREFIX = '/api/v1';

/**
 * Crea la app de Express. Recibe los casos de uso ya construidos para
 * poder inyectar dobles de prueba en los tests de integración.
 */
function createApp({ useCases, corsOrigin = '*' }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(cors({ origin: corsOrigin === '*' ? '*' : corsOrigin.split(',').map((o) => o.trim()) }));
  app.use(express.json({ limit: '100kb' }));

  const swaggerDocument = YAML.parse(fs.readFileSync(SWAGGER_PATH, 'utf8'));
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

  const uploadController = new UploadController(useCases);
  const clipController = new ClipController(useCases);

  app.get(`${API_PREFIX}/health`, (req, res) => res.json({ status: 'ok' }));
  app.use(`${API_PREFIX}/uploads`, buildUploadRoutes(uploadController));
  app.use(`${API_PREFIX}/clips`, buildClipRoutes(clipController));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };

import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';

import type { UseCases } from './container';
import { ClipController } from './interfaces/http/controllers/ClipController';
import { UploadController } from './interfaces/http/controllers/UploadController';
import { errorHandler, notFoundHandler } from './interfaces/http/middlewares/errorHandler';
import { buildClipRoutes } from './interfaces/http/routes/clip.routes';
import { buildUploadRoutes } from './interfaces/http/routes/upload.routes';

const SWAGGER_PATH = path.join(__dirname, 'interfaces/docs/swagger.yaml');
const API_PREFIX = '/api/v1';

export interface CreateAppOptions {
  useCases: UseCases;
  corsOrigin?: string;
}

/** Configura Express: middlewares, Swagger UI, rutas y manejo de errores. */
export function createApp({ useCases, corsOrigin = '*' }: CreateAppOptions): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(cors({ origin: corsOrigin === '*' ? '*' : corsOrigin.split(',').map((o) => o.trim()) }));
  app.use(express.json({ limit: '100kb' }));

  const swaggerDocument = YAML.parse(fs.readFileSync(SWAGGER_PATH, 'utf8'));
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

  const uploadController = new UploadController(useCases.generateUploadSasUseCase);
  const clipController = new ClipController(useCases.processVideoClipsUseCase, useCases.getClipDownloadSasUseCase);

  app.get(`${API_PREFIX}/health`, (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use(`${API_PREFIX}/uploads`, buildUploadRoutes(uploadController));
  app.use(`${API_PREFIX}/clips`, buildClipRoutes(clipController));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

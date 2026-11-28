import { Router } from 'express';
import type { UploadController } from '../controllers/UploadController';

export function buildUploadRoutes(controller: UploadController): Router {
  const router = Router();
  router.post('/sas', controller.generateSas);
  return router;
}

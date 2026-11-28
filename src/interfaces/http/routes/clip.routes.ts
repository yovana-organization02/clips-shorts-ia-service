import { Router } from 'express';
import type { ClipController } from '../controllers/ClipController';

export function buildClipRoutes(controller: ClipController): Router {
  const router = Router();
  router.post('/process', controller.process);
  router.get('/download-sas', controller.downloadSas);
  return router;
}

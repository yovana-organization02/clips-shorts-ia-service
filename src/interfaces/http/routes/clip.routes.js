'use strict';

const { Router } = require('express');

function buildClipRoutes(clipController) {
  const router = Router();
  router.post('/process', clipController.process);
  router.get('/download-sas', clipController.downloadSas);
  return router;
}

module.exports = buildClipRoutes;

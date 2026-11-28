'use strict';

const { Router } = require('express');

function buildUploadRoutes(uploadController) {
  const router = Router();
  router.post('/sas', uploadController.generateSas);
  return router;
}

module.exports = buildUploadRoutes;

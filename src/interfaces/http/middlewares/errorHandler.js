'use strict';

const { DomainError } = require('../../../domain/errors/DomainError');

const STATUS_BY_KIND = Object.freeze({
  VALIDATION: 400,
  NOT_FOUND: 404,
  EXTERNAL_SERVICE: 502,
});

function notFoundHandler(req, res) {
  res.status(404).json({ code: 'ROUTE_NOT_FOUND', message: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof DomainError) {
    const status = STATUS_BY_KIND[err.kind] || 400;
    if (status >= 500) logError(err);
    return res.status(status).json({ code: err.code, message: err.message });
  }

  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ code: 'INVALID_JSON', message: 'El cuerpo de la petición no es JSON válido.' });
  }

  logError(err);
  return res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Error interno del servidor.' });
}

function logError(err) {
  if (process.env.NODE_ENV !== 'test') {
    console.error(err);
  }
}

module.exports = { errorHandler, notFoundHandler };

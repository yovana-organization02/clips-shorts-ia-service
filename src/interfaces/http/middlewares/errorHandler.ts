import type { NextFunction, Request, Response } from 'express';
import { DomainError, type DomainErrorKind } from '../../../domain/errors/DomainError';

const STATUS_BY_KIND: Record<DomainErrorKind, number> = {
  DOMAIN: 400,
  VALIDATION: 400,
  NOT_FOUND: 404,
  EXTERNAL_SERVICE: 502,
};

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ code: 'ROUTE_NOT_FOUND', message: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof DomainError) {
    const status = STATUS_BY_KIND[err.kind];
    if (status >= 500) console.error(err);
    res.status(status).json({ code: err.code, message: err.message });
    return;
  }

  if ((err as { type?: string })?.type === 'entity.parse.failed') {
    res.status(400).json({ code: 'INVALID_JSON', message: 'El cuerpo de la petición no es JSON válido.' });
    return;
  }

  console.error(err);
  res.status(500).json({ code: 'INTERNAL_ERROR', message: 'Error interno del servidor.' });
}

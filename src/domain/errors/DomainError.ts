/**
 * Errores del dominio. No conocen HTTP: la capa de interfaces
 * traduce `kind` a un código de estado.
 */
export type DomainErrorKind = 'DOMAIN' | 'VALIDATION' | 'NOT_FOUND' | 'EXTERNAL_SERVICE';

export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly kind: DomainErrorKind = 'DOMAIN',
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class ValidationError extends DomainError {
  constructor(code: string, message: string) {
    super(code, message, 'VALIDATION');
  }
}

export class NotFoundError extends DomainError {
  constructor(code: string, message: string) {
    super(code, message, 'NOT_FOUND');
  }
}

export class ExternalServiceError extends DomainError {
  constructor(code: string, message: string, cause?: unknown) {
    super(code, message, 'EXTERNAL_SERVICE', cause === undefined ? undefined : { cause });
  }
}

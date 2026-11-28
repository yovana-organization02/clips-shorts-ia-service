'use strict';

/**
 * Error base del dominio. No conoce HTTP: la capa de interfaces
 * traduce `kind` a un código de estado.
 */
class DomainError extends Error {
  constructor(code, message, kind = 'DOMAIN') {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.kind = kind;
  }
}

class ValidationError extends DomainError {
  constructor(code, message) {
    super(code, message, 'VALIDATION');
  }
}

class NotFoundError extends DomainError {
  constructor(code, message) {
    super(code, message, 'NOT_FOUND');
  }
}

class ExternalServiceError extends DomainError {
  constructor(code, message, cause) {
    super(code, message, 'EXTERNAL_SERVICE');
    if (cause) this.cause = cause;
  }
}

module.exports = {
  DomainError,
  ValidationError,
  NotFoundError,
  ExternalServiceError,
};

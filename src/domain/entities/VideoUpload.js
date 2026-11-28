'use strict';

const { ValidationError } = require('../errors/DomainError');

const ALLOWED_CONTENT_TYPES = Object.freeze(['video/mp4', 'video/quicktime', 'video/webm']);
const MAX_FILE_NAME_LENGTH = 100;

/**
 * Reglas de negocio para nombrar el blob del video original.
 */
class VideoUpload {
  constructor({ fileName, contentType, userId = null }) {
    if (!fileName || typeof fileName !== 'string') {
      throw new ValidationError('INVALID_FILE_NAME', 'fileName es obligatorio.');
    }
    if (!ALLOWED_CONTENT_TYPES.includes(contentType)) {
      throw new ValidationError(
        'INVALID_CONTENT_TYPE',
        `contentType debe ser uno de: ${ALLOWED_CONTENT_TYPES.join(', ')}.`,
      );
    }

    const safeName = VideoUpload.sanitizeFileName(fileName);
    if (!safeName) {
      throw new ValidationError('INVALID_FILE_NAME', 'fileName no contiene caracteres válidos.');
    }

    this.fileName = safeName;
    this.contentType = contentType;
    this.userId = userId ? VideoUpload.sanitizeSegment(String(userId)) : null;
    Object.freeze(this);
  }

  static sanitizeFileName(fileName) {
    const base = fileName.split(/[\\/]/).pop();
    return base
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-.]+/, '')
      .slice(-MAX_FILE_NAME_LENGTH);
  }

  static sanitizeSegment(value) {
    return value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  }

  /** Nombre del blob: `<userId|anonymous>/<timestamp>-<fileName>` */
  buildBlobName(timestampMs) {
    return `${this.userId || 'anonymous'}/${timestampMs}-${this.fileName}`;
  }
}

VideoUpload.ALLOWED_CONTENT_TYPES = ALLOWED_CONTENT_TYPES;

module.exports = VideoUpload;
